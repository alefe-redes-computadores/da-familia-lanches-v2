#!/usr/bin/env bash
# R11: weekly read-only retention review. No deletion implementation.
set +x
set -euo pipefail
umask 077
ROOT=/opt/dfl-private-backup-r4
CONF=/etc/dfl-backup/credentials.env
AUDIT="$ROOT/retention-audit.cjs"
HEALTH="$ROOT/health.sh"
SERVICE=/etc/systemd/system/dfl-retention-audit.service
TIMER=/etc/systemd/system/dfl-retention-audit.timer
AUDIT_SHA=037f5b99404d75c23d35f1c15d4aad5f2654c5106efb408f15d33ea3ead349ad
die(){ echo "DFL_R11_BLOCKED: $*" >&2; exit 1; }
test "$EUID" = 0 || die "root required"
[[ -d "$ROOT" && ! -L "$ROOT" && -f "$CONF" && ! -L "$CONF" && "$(stat -c %u:%a "$CONF")" == 0:600 ]] || die "invalid environment"
case "${1:-}" in
run)
  [[ -f "$AUDIT" && ! -L "$AUDIT" && "$(stat -c %u:%a "$AUDIT")" == 0:600 ]] || die "auditor permissions"
  printf '%s  %s\n' "$AUDIT_SHA" "$AUDIT" | sha256sum -c - >/dev/null
  exec 9>/run/lock/dfl-private-backup-r4.lock
  flock -w 300 9 || die "backup running"
  WORK="$(mktemp -d /dev/shm/dfl-retention.XXXXXXXX)"
  trap 'rm -rf -- "$WORK"' EXIT
  trap 'exit 130' INT TERM
  set -a
  source "$CONF"
  set +a
  node "$AUDIT" >"$WORK/report"
  cat "$WORK/report"
  node - "$WORK/report" <<'NODE'
const fs=require("fs"),a=require("assert/strict");
const text=fs.readFileSync(process.argv[2],"utf8");
const suffix="\nDFL_R11_READ_ONLY_AUDIT_OK\n";
a(text.endsWith(suffix));
const r=JSON.parse(text.slice(0,-suffix.length));
for(const k of ["objects","bytes","manifests","invalid_manifests","missing_or_wrong_size_dependencies","unknown_objects","unlinked_data_objects","age_90_days_or_more","deletion_authorized"])a(Number.isSafeInteger(r[k])&&r[k]>=0);
a(r.deletion_authorized===0);
for(const k of ["postgres","vault","redis"])a(Number.isSafeInteger(r.complete_manifest_references?.[k])&&r.complete_manifest_references[k]>=1);
if(r.invalid_manifests||r.missing_or_wrong_size_dependencies||r.unknown_objects){console.log("DFL_RETENTION_REVIEW_REQUIRED reason=inventory");process.exit(1);}
if(r.age_90_days_or_more){console.log("DFL_RETENTION_REVIEW_REQUIRED reason=age objects="+r.age_90_days_or_more);process.exit(1);}
console.log("DFL_RETENTION_AUDIT_OK objects="+r.objects+" manifests="+r.manifests+" bytes="+r.bytes+" deletion_authorized=0");
NODE
  exit 0;;
install)
  ;;
*) die "use install or run";;
esac
exec 8>/run/lock/dfl-retention-install.lock
flock -n 8 || die "installation already running"
for f in "$AUDIT" "$ROOT/retention-audit.sh" "$ROOT/health.sh.pre-r11" "$SERVICE" "$TIMER"; do
  [[ ! -e "$f" && ! -L "$f" ]] || die "existing installation preserved: $f"
done
[[ -f "$HEALTH" && ! -L "$HEALTH" && "$(stat -c %u:%a "$HEALTH")" == 0:700 ]] || die "health permissions"
STAGE="$(mktemp -d "$ROOT/.r11-stage.XXXXXXXX")"
STARTED=0
SUCCESS=0
rollback(){
  rc=$?
  trap - EXIT
  if [[ "$STARTED" == 1 && "$SUCCESS" == 0 ]]; then
    systemctl disable --now dfl-retention-audit.timer >/dev/null 2>&1 || true
    if [[ -f "$ROOT/health.sh.pre-r11" ]]; then
      cp -p "$ROOT/health.sh.pre-r11" "$STAGE/restore-health" && mv -T "$STAGE/restore-health" "$HEALTH" || true
    fi
    rm -f -- "$AUDIT" "$ROOT/retention-audit.sh" "$ROOT/health.sh.pre-r11" "$SERVICE" "$TIMER"
    systemctl daemon-reload || true
    echo DFL_R11_INSTALL_ROLLED_BACK >&2
  fi
  rm -rf -- "$STAGE"
  exit "$rc"
}
trap rollback EXIT
trap 'exit 130' INT TERM
curl -fsSL --proto '=https' --max-time 60 \
  https://raw.githubusercontent.com/alefe-redes-computadores/da-familia-lanches-v2/ed3f5147571dfa94b633c48b5590a312a7f0e323/scripts/dfl-retention-audit-r11.cjs -o "$STAGE/audit.cjs"
printf '%s  %s\n' "$AUDIT_SHA" "$STAGE/audit.cjs" | sha256sum -c -
node --check "$STAGE/audit.cjs"
node "$STAGE/audit.cjs" --self-test
curl -fsSL --proto '=https' --max-time 60 \
  https://raw.githubusercontent.com/alefe-redes-computadores/da-familia-lanches-v2/00747d2f9390dbe0d94bd772fed01dad61226191/scripts/dfl-backup-health-r4.sh -o "$STAGE/r8.sh"
node - "$STAGE/r8.sh" "$HEALTH" "$STAGE/health.sh" <<'NODE'
const fs=require("fs"),crypto=require("crypto"),a=require("assert/strict");
const [src,live,dest]=process.argv.slice(2),b=fs.readFileSync(src);
a.equal(crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex"),"256366f63d2f7aa46fd5cb89a8aea5d2e4101e27");
const anchor="  check_backup dfl-private-recovery DFL_WEEKLY_RECOVERY_OK 691200\n";
const old=b.toString("utf8");
a.equal(old.split(anchor).length,2);
const r9="  check_backup dfl-redis-backup DFL_REDIS_BACKUP_OK 108000\n";
const expected=old.replace(anchor,anchor+r9);
a.equal(fs.readFileSync(live,"utf8"),expected,"R9 health differs; preserve it");
fs.writeFileSync(dest,expected.replace(r9,r9+"  check_backup dfl-retention-audit DFL_RETENTION_AUDIT_OK 691200\n"),{mode:0o700,flag:"wx"});
NODE
bash -n "$STAGE/health.sh"
cat >"$STAGE/dfl-retention-audit.service" <<'UNIT'
[Unit]
Description=DFL private backup retention inventory (read-only)
After=network-online.target
Wants=network-online.target
[Service]
Type=oneshot
User=root
ExecStart=/opt/dfl-private-backup-r4/retention-audit.sh run
UMask=0077
Nice=15
CPUQuota=20%
MemoryMax=256M
TimeoutStartSec=45min
NoNewPrivileges=true
UNIT
cat >"$STAGE/dfl-retention-audit.timer" <<'UNIT'
[Unit]
Description=DFL weekly retention inventory
[Timer]
OnCalendar=Sun *-*-* 12:00:00 America/Sao_Paulo
AccuracySec=1min
Persistent=true
Unit=dfl-retention-audit.service
[Install]
WantedBy=timers.target
UNIT
systemd-analyze calendar 'Sun *-*-* 12:00:00 America/Sao_Paulo' >/dev/null
STARTED=1
install -m 600 "$STAGE/audit.cjs" "$AUDIT"
install -m 700 "$0" "$ROOT/retention-audit.sh"
install -m 644 "$STAGE/dfl-retention-audit.service" "$SERVICE"
install -m 644 "$STAGE/dfl-retention-audit.timer" "$TIMER"
systemd-analyze verify "$SERVICE" "$TIMER"
systemctl daemon-reload
systemctl start dfl-retention-audit.service
[[ "$(systemctl show dfl-retention-audit.service -p Result --value)" == success ]]
systemctl enable --now dfl-retention-audit.timer
[[ "$(systemctl is-enabled dfl-retention-audit.timer)" == enabled && "$(systemctl is-active dfl-retention-audit.timer)" == active ]]
install -m 700 "$HEALTH" "$ROOT/health.sh.pre-r11"
mv -T "$STAGE/health.sh" "$HEALTH"
SUCCESS=1
systemctl start dfl-backup-health.service
grep -qx DFL_HEALTH_OK /var/lib/dfl-backup-health/latest.tsv
grep -q $'^dfl-retention-audit.timer\tOK\t' /var/lib/dfl-backup-health/latest.tsv
grep -q $'^dfl-retention-audit.service\tOK\t' /var/lib/dfl-backup-health/latest.tsv
echo DFL_R11_AUTOMATION_OK
