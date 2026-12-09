#!/usr/bin/env python3
"""Read-only DFL VPS collector. No sends, restarts, database writes, or raw log export."""
import argparse
import datetime as dt
import hashlib
import hmac
import json
import os
import re
import subprocess
import time
import urllib.error
import urllib.request

RECEIPT = "https://dafamilialanches.com.br/api/internal/live-health/receipt"
SESSION = "http://127.0.0.1:8081/instance/connectionState/dfl-clientes"
BACKUPS = {
    "dfl-private-backup.service": 27 * 3600,
    "dfl-redis-backup.service": 27 * 3600,
    "dfl-firestore-backup.service": 27 * 3600,
    "dfl-credentials-backup.service": 27 * 3600,
    "dfl-supabase-sync-backup.service": 27 * 3600,
}
WORKERS = ("dfl-messaging-bridge.service", "dfl-messaging-worker.service",
           "dfl-integration-worker.service")
PROPS = ("LoadState", "ActiveState", "Result", "ExecMainStatus",
         "ExecMainExitTimestamp")

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

# Ignore ambient proxies: do not forward loopback credentials to a proxy.
OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())

def request(url, headers, data=None):
    req = urllib.request.Request(url, headers=headers, data=data,
                                 method="POST" if data is not None else "GET")
    try:
        with OPENER.open(req, timeout=5) as response:
            raw = response.read(4097)
            if len(raw) > 4096:
                return None, None
            return response.status, json.loads(raw)
    except urllib.error.HTTPError as exc:
        return exc.code, None
    except (OSError, ValueError, TypeError):
        return None, None

def systemd(unit):
    try:
        p = subprocess.run(["systemctl", "show", "--no-pager", unit,
                            *["--property=" + x for x in PROPS]],
                           capture_output=True, text=True, timeout=3, check=True,
                           env={**os.environ, "TZ": "UTC", "LC_ALL": "C",
                                "SYSTEMD_COLORS": "0", "SYSTEMD_PAGER": "cat"})
        fields = dict(line.split("=", 1) for line in p.stdout.splitlines()
                      if "=" in line)
        return fields if fields.get("LoadState") == "loaded" else None
    except (OSError, subprocess.SubprocessError, ValueError):
        return None

def unit_state(fields, max_age, now):
    if not fields:
        return "unknown"
    if fields.get("ActiveState") in ("activating", "deactivating", "reloading"):
        return "busy"
    if fields.get("ActiveState") == "failed" or fields.get("Result") not in ("success", None, ""):
        return "failed"
    if fields.get("Result") != "success" or fields.get("ExecMainStatus") != "0":
        return "unknown"
    try:
        stamp = dt.datetime.strptime(fields["ExecMainExitTimestamp"],
                                     "%a %Y-%m-%d %H:%M:%S UTC").replace(tzinfo=dt.timezone.utc)
        age = now - stamp.timestamp()
        return "ok" if 0 <= age <= max_age else "unknown"
    except (ValueError, KeyError):
        return "unknown"

def group_state(units, now, lookup):
    results = [unit_state(lookup(unit), age, now) for unit, age in units.items()]
    if "failed" in results:
        return "degraded"
    if "busy" in results:
        return None  # preserve prior observation, do not certify a running routine
    return "ok" if all(x == "ok" for x in results) else "unknown"

def session_state(key, transport=request):
    if not key:
        return "unknown"
    status, body = transport(SESSION, {"apikey": key, "accept": "application/json"})
    if status in (401, 403, 404):
        return "unknown"  # auth/configuration not evidence of a disconnected session
    if status is None or status in (408, 429, 500, 502, 503, 504):
        return "unknown"  # failed probe alone cannot prove channel unavailability
    if status != 200 or not isinstance(body, dict):
        return "unknown"
    instance = body.get("instance")
    if not isinstance(instance, dict) or instance.get("instanceName") != "dfl-clientes":
        return "unknown"
    return {"open": "ok", "close": "unavailable", "connecting": "transient"}.get(
        instance.get("state"), "unknown")

def observe(key, lookup=systemd, transport=request, clock=time.time):
    now = clock()
    results = {"server": "ok", "whatsapp": session_state(key, transport),
               "backups": group_state(BACKUPS, now, lookup),
               "workers": group_state({u: 20*60 for u in WORKERS}, now, lookup)}
    # Orders, synchronization, DB data plane have no verified source here.
    # Do not overwrite evidence from a future coordinated source with guesses.
    return [{"scope": scope, "at": int(clock()*1000), "outcome": outcome,
             "definitive": scope == "backups" and outcome == "degraded"}
            for scope, outcome in results.items() if outcome is not None]

def payload(observations, clock=time.time):
    return json.dumps({"contract": "dfl.live-health.observations", "version": 1,
                       "issuedAt": int(clock()*1000), "observations": observations},
                      separators=(",", ":"), ensure_ascii=True).encode("ascii")

def publish(observations, secret, transport=request, clock=time.time):
    raw = payload(observations, clock)
    sig = hmac.new(bytes.fromhex(secret), b"DFL-LIVE-HEALTH-V1\n"+raw, hashlib.sha256).hexdigest()
    status, body = transport(RECEIPT, {"content-type": "application/json",
        "x-dfl-health-signature": "v1="+sig}, raw)
    if not (status == 200 and isinstance(body, dict) and body.get("ok") is True
            and body.get("result") in ("applied", "duplicate", "ignored")
            and isinstance(body.get("recheckWhatsApp"), bool)):
        return None
    return body["recheckWhatsApp"]

def run(do_publish=False, key="", secret="", lookup=systemd, transport=request,
        clock=time.time, sleep=time.sleep):
    if do_publish and not re.fullmatch(r"[a-fA-F0-9]{64}", secret):
        print("DFL_LIVE_HEALTH_CONFIG_REQUIRED")
        return 1
    observations = observe(key, lookup, transport, clock)
    def emit(rows):
        # Fixed vocabulary only; no keys, endpoints, payloads or provider bodies in logs.
        print("DFL_LIVE_HEALTH_SAMPLE " + " ".join(x["scope"]+"="+x["outcome"] for x in rows))
        return publish(rows, secret, transport, clock) if do_publish else False
    recheck = emit(observations)
    if recheck is None:
        print("DFL_LIVE_HEALTH_RECEIPT_FAILED")
        return 1
    if do_publish:
        # The shared authority alone decides whether a transition needs confirmation.
        # Stable incidents and normal states do not cause extra probes.
        for _ in range(2):
            if not recheck:
                break
            sleep(45)
            outcome = session_state(key, transport)
            row = {"scope": "whatsapp", "at": int(clock()*1000),
                   "outcome": outcome, "definitive": False}
            recheck = emit([row])
            if recheck is None:
                print("DFL_LIVE_HEALTH_RECEIPT_FAILED")
                return 1
    print("DFL_LIVE_HEALTH_RECEIPT_OK" if do_publish else "DFL_LIVE_HEALTH_DRY_RUN_OK")
    return 0

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--publish", action="store_true")
    args = parser.parse_args()
    try:
        raise SystemExit(run(args.publish, os.environ.get("DFL_LIVE_HEALTH_EVOLUTION_KEY", ""),
                             os.environ.get("DFL_LIVE_HEALTH_PUBLISH_SECRET", "")))
    except Exception:
        print("DFL_LIVE_HEALTH_COLLECTOR_FAILED")
        raise SystemExit(1)
