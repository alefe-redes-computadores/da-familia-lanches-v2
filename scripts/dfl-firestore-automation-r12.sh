#!/usr/bin/env bash
# DFL Spark daily logical backup. Bootstrap recovers existing R2 copy without Firestore reads.
set +x
set -euo pipefail
umask 077
ROOT=/opt/dfl-private-backup-r4
CONF=/etc/dfl-backup/credentials.env
STATE=/var/lib/dfl-firestore-backup
NAME=dfl-firestore-backup
SERVICE=/etc/systemd/system/$NAME.service
TIMER=/etc/systemd/system/$NAME.timer
BACKUP="$ROOT/firestore-backup-r12.cjs"
VERIFY="$ROOT/firestore-restore-verify-r12.cjs"
BOOT="$ROOT/firestore-bootstrap-r12"
HEALTH="$ROOT/health.sh"
AUDIT="$ROOT/retention-audit.sh"
BASE=https://raw.githubusercontent.com/alefe-redes-computadores/da-familia-lanches-v2
B_SHA=3ddb9bdc0490c65edf84ffa21edf4c88377a2a568297a079293ef244b9e6d9e0
V_SHA=8a6ef83c397ccb332e4c20512144d78f5a2237b4690dc600f86aa0fb015ac69f
M=backups/dfl/manifests/20261204T013731Z-bef838293b9589776cdbd4e4137c0b24583c26bf0c3363551a7f76f066690174.dflbkp
die(){ echo "DFL_R12_AUTOMATION_BLOCKED $*" >&2; exit 1; }
safe(){ [[ -f "$1" && ! -L "$1" && "$(stat -c %u:%a "$1")" == "0:$2" ]]; }
hash(){ printf '%s  %s\n' "$1" "$2" | sha256sum -c -; }
fetch_verified(){ curl -fsSL --proto '=https' --max-time 60 "$BASE/$1" -o "$2"; hash "$3" "$2"; }
[[ $EUID == 0 && -d "$ROOT" && ! -L "$ROOT" ]] || die environment
safe "$CONF" 600 || die config
safe /etc/dfl-backup/firestore-reader.json 600 || die firestore_credential
case "$1" in
run)
 safe "$BACKUP" 600 && safe "$VERIFY" 600 || die script_permissions
 hash "$B_SHA" "$BACKUP"; hash "$V_SHA" "$VERIFY"
 [[ -d "$STATE" && ! -L "$STATE" && "$(stat -c %u:%a "$STATE")" == 0:700 ]] || die state
 exec 9>/run/lock/dfl-private-backup-r4.lock
 flock -w 300 9 || die backup_lock
 set -a
 source "$CONF"
 set +a
 if [[ -e "$BOOT" || -L "$BOOT" ]]; then
  safe "$BOOT" 600 || die bootstrap_permissions
  [[ "$(cat "$BOOT")" == "$M" ]] || die bootstrap_manifest
  node --max-old-space-size=256 "$VERIFY" "$M"
  TZ=America/Los_Angeles date -d '2026-12-04T01:22:16.686Z' +%F >"$STATE/attempt-day.new"
  mv -T "$STATE/attempt-day.new" "$STATE/attempt-day"
  rm -- "$BOOT"
  echo "DFL_FIRESTORE_DAILY_OK source=existing_remote_restore firestore_reads=0"
  exit 0
 fi
 DAY="$(TZ=America/Los_Angeles date +%F)"
 if [[ -e "$STATE/attempt-day" || -L "$STATE/attempt-day" ]]; then
  safe "$STATE/attempt-day" 600 || die attempt_state
  LAST="$(cat "$STATE/attempt-day")"
  [[ "$LAST" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ && "$LAST" < "$DAY" ]] || die daily_attempt_already_used
 fi
 MEM="$(awk '/^MemAvailable:/{print $2}' /proc/meminfo)"
 [[ "$MEM" -ge 1048576 ]] || die memory
 SHM="$(df -Pk /dev/shm | awk 'NR==2{print $4}')"
 [[ "$SHM" -ge 524288 ]] || die tmpfs
 WORK="$(mktemp -d /dev/shm/dfl-firestore-backup.XXXXXXXX)"
 trap 'rm -rf -- "$WORK"' EXIT
 trap 'exit 130' INT TERM
 printf '%s\n' "$DAY" > "$STATE/attempt-day.new"
 mv -T "$STATE/attempt-day.new" "$STATE/attempt-day"
 node --max-old-space-size=256 "$BACKUP" "$WORK"
 echo "DFL_FIRESTORE_DAILY_OK source=new_snapshot"
 exit 0;;
install) ;;
*) die usage;;
esac
exec 8>/run/lock/dfl-firestore-install.lock
flock -n 8 || die install_lock
for f in "$BACKUP" "$VERIFY" "$BOOT" "$ROOT/firestore-backup-r12.sh" "$ROOT/health.sh.pre-r12" "$ROOT/retention-audit.sh.pre-r12" "$SERVICE" "$TIMER"; do
 [[ ! -e "$f" && ! -L "$f" ]] || die existing_installation
done
safe "$HEALTH" 700 && safe "$AUDIT" 700 || die monitoring_permissions
hash 9bddc0c8c5691d2468523af470fbc1544719a5046bcbdbf8cc65afa29ce72f36 "$AUDIT"
STAGE="$(mktemp -d "$ROOT/.r12-auto.XXXXXXXX")"
STARTED=0
SUCCESS=0
cleanup(){
 rc=$?
 trap - EXIT
 if [[ "$STARTED" == 1 && "$SUCCESS" == 0 ]]; then
  systemctl disable --now "$NAME.timer" >/dev/null 2>&1 || true
  systemctl stop "$NAME.service" >/dev/null 2>&1 || true
  for f in health.sh retention-audit.sh; do
   if [[ -f "$ROOT/$f.pre-r12" ]]; then
    cp -p "$ROOT/$f.pre-r12" "$STAGE/restore-$f" && mv -T "$STAGE/restore-$f" "$ROOT/$f" || true
   fi
  done
  rm -f -- "$BACKUP" "$VERIFY" "$BOOT" "$ROOT/firestore-backup-r12.sh" "$ROOT/health.sh.pre-r12" "$ROOT/retention-audit.sh.pre-r12" "$SERVICE" "$TIMER"
  systemctl daemon-reload || true
  echo DFL_R12_AUTOMATION_ROLLBACK >&2
 fi
 rm -rf -- "$STAGE"
 exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
fetch_verified ffabe02f650058213b53e0e754b113436a1b68cd/scripts/dfl-firestore-backup-r12.cjs "$STAGE/backup.cjs" "$B_SHA"
fetch_verified bd8f3a21beafc03656ed21bd1e7dd6269eccca27/scripts/dfl-firestore-restore-verify-r12.cjs "$STAGE/verify.cjs" "$V_SHA"
node --check "$STAGE/backup.cjs"
node --check "$STAGE/verify.cjs"
node "$STAGE/backup.cjs" --self-test
node "$STAGE/verify.cjs" --self-test
curl -fsSL --proto '=https' --max-time 60 "$BASE/00747d2f9390dbe0d94bd772fed01dad61226191/scripts/dfl-backup-health-r4.sh" -o "$STAGE/r8.sh"
node - "$STAGE/r8.sh" "$HEALTH" "$AUDIT" "$STAGE" <<'NODE'
const fs=require('fs'),a=require('assert/strict'),crypto=require('crypto');
const [base,health,audit,stage]=process.argv.slice(2),b=fs.readFileSync(base);
a.equal(crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),'256366f63d2f7aa46fd5cb89a8aea5d2e4101e27');
const anchor='  check_backup dfl-private-recovery DFL_WEEKLY_RECOVERY_OK 691200\n';
const r9='  check_backup dfl-redis-backup DFL_REDIS_BACKUP_OK 108000\n';
const r11='  check_backup dfl-retention-audit DFL_RETENTION_AUDIT_OK 691200\n';
const s=b.toString('utf8');a.equal(s.split(anchor).length,2);
const expected=s.replace(anchor,anchor+r9+r11);
a.equal(fs.readFileSync(health,'utf8'),expected);
fs.writeFileSync(stage+'/health.sh',expected.replace(r11,r11+'  check_backup dfl-firestore-backup DFL_FIRESTORE_DAILY_OK 108000\n'),{flag:'wx',mode:0o700});
const old=fs.readFileSync(audit,'utf8'),p='["postgres","vault","redis"]';
a.equal(old.split(p).length,2);
fs.writeFileSync(stage+'/audit.sh',old.replace(p,'["postgres","vault","redis","firestore"]'),{flag:'wx',mode:0o700});
NODE
bash -n "$STAGE/health.sh"
bash -n "$STAGE/audit.sh"
cat >"$STAGE/$NAME.service" <<'UNIT'
[Unit]
Description=DFL Spark Firestore daily encrypted backup
After=network-online.target
Wants=network-online.target
[Service]
Type=oneshot
User=root
ExecStart=/opt/dfl-private-backup-r4/firestore-backup-r12.sh run
StateDirectory=dfl-firestore-backup
StateDirectoryMode=0700
UMask=0077
Nice=15
CPUQuota=35%
MemoryMax=512M
TimeoutStartSec=55min
NoNewPrivileges=true
UNIT
cat >"$STAGE/$NAME.timer" <<'UNIT'
[Unit]
Description=DFL daily Firestore snapshot after Pacific quota reset
[Timer]
OnCalendar=*-*-* 06:30:00 America/Sao_Paulo
AccuracySec=1min
Persistent=false
Unit=dfl-firestore-backup.service
[Install]
WantedBy=timers.target
UNIT
systemd-analyze calendar '*-*-* 06:30:00 America/Sao_Paulo' >/dev/null
STARTED=1
install -m 600 "$STAGE/backup.cjs" "$BACKUP"
install -m 600 "$STAGE/verify.cjs" "$VERIFY"
install -m 700 "$0" "$ROOT/firestore-backup-r12.sh"
printf '%s\n' "$M" > "$BOOT"
install -m 644 "$STAGE/$NAME.service" "$SERVICE"
install -m 644 "$STAGE/$NAME.timer" "$TIMER"
systemd-analyze verify "$SERVICE" "$TIMER"
systemctl daemon-reload
systemctl start "$NAME.service"
[[ "$(systemctl show "$NAME.service" -p Result --value)" == success && ! -e "$BOOT" ]]
systemctl enable --now "$NAME.timer"
[[ "$(systemctl is-active "$NAME.timer")" == active && "$(systemctl is-enabled "$NAME.timer")" == enabled ]]
# Preserve previous monitor before publishing exact anchored changes.
install -m 700 "$HEALTH" "$ROOT/health.sh.pre-r12"
install -m 700 "$AUDIT" "$ROOT/retention-audit.sh.pre-r12"
mv -T "$STAGE/health.sh" "$HEALTH"
mv -T "$STAGE/audit.sh" "$AUDIT"
systemctl start dfl-retention-audit.service
SUCCESS=1
systemctl start dfl-backup-health.service
grep -qx DFL_HEALTH_OK /var/lib/dfl-backup-health/latest.tsv
grep -q $'^dfl-firestore-backup.timer\tOK\t' /var/lib/dfl-backup-health/latest.tsv
grep -q $'^dfl-firestore-backup.service\tOK\t' /var/lib/dfl-backup-health/latest.tsv
echo DFL_R12_AUTOMATION_OK
