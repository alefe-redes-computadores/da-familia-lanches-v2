#!/usr/bin/env bash
# DFL-only non-destructive health monitor. Never reads credentials or deletes objects.
set +x
set -euo pipefail
umask 077
ROOT=/opt/dfl-private-backup-r4
STATE=/var/lib/dfl-backup-health
SERVICE=/etc/systemd/system/dfl-backup-health.service
TIMER=/etc/systemd/system/dfl-backup-health.timer
die(){ echo "DFL_HEALTH_BLOCKED: $*" >&2; exit 1; }
case "${1:-}" in
install)
  [[ $EUID == 0 && -d "$ROOT" && -f "$ROOT/backup.sh" && -f "$ROOT/recovery.sh" && -f "$ROOT/vault-backup.sh" ]] || die "ambiente DFL invalido"
  for f in "$ROOT/health.sh" "$SERVICE" "$TIMER"; do
    [[ ! -e "$f" && ! -L "$f" ]] || die "instalacao existente preservada: $f"
  done
  STAGE="$(mktemp -d)"
  trap 'rm -rf -- "$STAGE"' EXIT
  install -m 700 "$0" "$STAGE/health.sh"
  bash -n "$STAGE/health.sh"
  cat > "$STAGE/dfl-backup-health.service" <<'UNIT'
[Unit]
Description=DFL backup and tunnel health monitor (read-only)
After=systemd-journald.service
[Service]
Type=oneshot
User=root
ExecStart=/opt/dfl-private-backup-r4/health.sh run
UMask=0077
StateDirectory=dfl-backup-health
StateDirectoryMode=0700
Nice=15
CPUQuota=20%
MemoryMax=128M
TimeoutStartSec=90
NoNewPrivileges=true
UNIT
  cat > "$STAGE/dfl-backup-health.timer" <<'UNIT'
[Unit]
Description=DFL hourly backup health checks
[Timer]
OnCalendar=hourly
AccuracySec=1min
Persistent=true
Unit=dfl-backup-health.service
[Install]
WantedBy=timers.target
UNIT
  install -m 700 "$STAGE/health.sh" "$ROOT/health.sh"
  install -m 644 "$STAGE/dfl-backup-health.service" "$SERVICE"
  install -m 644 "$STAGE/dfl-backup-health.timer" "$TIMER"
  if ! systemd-analyze verify "$SERVICE" "$TIMER" || ! systemctl daemon-reload; then
    rm -f -- "$ROOT/health.sh" "$SERVICE" "$TIMER"
    systemctl daemon-reload || true
    die "units invalidas"
  fi
  echo "DFL_HEALTH_INSTALLED"
  exit 0;;
run|report) ;;
*) die "uso: install|run|report";;
esac
[[ $EUID == 0 ]] || die "use root"
MODE="$1"
FAIL=0
report(){
  local name="$1" state="$2" detail="$3"
  printf '%s\t%s\t%s\n' "$name" "$state" "$detail"
  [[ "$state" == OK ]] || FAIL=1
}
last_success(){
  local unit="$1" marker="$2"
  journalctl -u "$unit" --grep="^$marker " -n 1 -o json --no-pager --quiet |
    node -e 'let s="";process.stdin.on("data",b=>s+=b);process.stdin.on("end",()=>{try{const j=JSON.parse(s.trim());const t=Number(j.__REALTIME_TIMESTAMP);if(!Number.isSafeInteger(t)||t<=0)throw Error();console.log(Math.floor(t/1e6))}catch{process.exitCode=1}})'
}
check_backup(){
  local name="$1" marker="$2" max="$3" when age now result state
  if [[ "$(systemctl is-enabled "$name.timer" 2>/dev/null)" != enabled || "$(systemctl is-active "$name.timer" 2>/dev/null)" != active ]]; then
    report "$name.timer" FAIL "timer_disabled_or_inactive"
  else report "$name.timer" OK enabled_active; fi
  if ! when="$(last_success "$name.service" "$marker")"; then
    report "$name.service" FAIL "success_marker_missing"
    return
  fi
  now="$(date +%s)"
  age=$((now-when))
  result="$(systemctl show "$name.service" -p Result --value 2>/dev/null || true)"
  state="$(systemctl show "$name.service" -p ActiveState --value 2>/dev/null || true)"
  if [[ "$age" -lt 0 || "$age" -gt "$max" || "$result" != success || "$state" == failed ]]; then
    report "$name.service" FAIL "age_seconds=$age result=$result state=$state"
  else report "$name.service" OK "age_seconds=$age result=$result state=$state"; fi
}
scan(){
  echo -e "check\tstatus\tdetail"
  check_backup dfl-private-backup DFL_DAILY_BACKUP_OK 108000
  check_backup dfl-credentials-backup DFL_VAULT_DAILY_BACKUP_OK 108000
  check_backup dfl-private-recovery DFL_WEEKLY_RECOVERY_OK 691200
  if [[ "$(systemctl is-enabled dfl-cloudflared.service 2>/dev/null)" == enabled && "$(systemctl is-active dfl-cloudflared.service 2>/dev/null)" == active ]]; then
    report dfl-cloudflared.service OK enabled_active
  else report dfl-cloudflared.service FAIL "tunnel_service_inactive"; fi
  for item in "/etc/dfl-backup/credentials.env:600" "/etc/dfl-credentials:700" "/etc/dfl-cloudflared/token:600"; do
    local path="${item%:*}" mode="${item##*:}"
    if [[ ! -L "$path" && "$(stat -c %u:%a "$path" 2>/dev/null || true)" == "0:$mode" ]]; then
      report "$path" OK "permissions=$mode"
    else report "$path" FAIL permission_mismatch; fi
  done
  local disk
  disk="$(df -Pk / | awk 'NR==2{print $4}')"
  if [[ "$disk" =~ ^[0-9]+$ && "$disk" -ge 2097152 ]]; then
    report root_disk OK "available_kib=$disk"
  else report root_disk FAIL "available_kib=$disk"; fi
  if [[ "$FAIL" == 0 ]]; then echo DFL_HEALTH_OK; else echo DFL_HEALTH_FAILED; fi
}
if [[ "$MODE" == report ]]; then
  scan
else
  [[ -d "$STATE" && ! -L "$STATE" && "$(stat -c %u:%a "$STATE")" == 0:700 ]] || die "diretorio de estado invalido"
  TMP="$(mktemp "$STATE/.health.XXXXXXXX")"
  trap 'rm -f -- "$TMP"' EXIT
  printf 'checked_utc=%s\n' "$(date -u +%FT%TZ)" > "$TMP"
  scan >> "$TMP"
  mv -T -- "$TMP" "$STATE/latest.tsv"
  cat "$STATE/latest.tsv"
fi
exit "$FAIL"
