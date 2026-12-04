#!/usr/bin/env bash
# R14 installation: first verified run, then timer, retention and health. No production writes.
set +x
set -euo pipefail
umask 077
ROOT=/opt/dfl-private-backup-r4
TOKEN=/etc/dfl-backup/supabase-sync-export.token
UNIT=dfl-supabase-sync-backup
SERVICE=/etc/systemd/system/$UNIT.service
TIMER=/etc/systemd/system/$UNIT.timer
JOB="$ROOT/dfl-supabase-sync-daily-r14.sh"
SQL="$ROOT/dfl-sync-export-r14.sql"
HEALTH="$ROOT/health.sh"
RETENTION="$ROOT/retention-audit.sh"
HEALTH_PRE="$ROOT/health.sh.pre-r14"
RETENTION_PRE="$ROOT/retention-audit.sh.pre-r14"
BASE=https://raw.githubusercontent.com/alefe-redes-computadores/da-familia-lanches-v2
die(){ echo "DFL_R14_INSTALL_BLOCKED stage=$*" >&2; exit 1; }
hash(){ printf '%s  %s\n' "$1" "$2" | sha256sum -c -; }
[[ $EUID == 0 && -d "$ROOT" && ! -L "$ROOT" ]] || die environment
exec 8>/run/lock/dfl-r14-install.lock
flock -n 8 || die installation_lock
for f in "$SERVICE" "$TIMER" "$JOB" "$SQL" "$HEALTH_PRE" "$RETENTION_PRE"; do
 [[ ! -e "$f" && ! -L "$f" ]] || die existing_installation
done
for f in "$HEALTH" "$RETENTION"; do
 [[ -f "$f" && ! -L "$f" && "$(stat -c %u:%a "$f")" == 0:700 ]] || die monitor_permissions
done
[[ -f "$TOKEN" && ! -L "$TOKEN" && "$(stat -c %u:%a "$TOKEN")" == 0:600 ]] || die token_permissions
node - "$TOKEN" <<'NODE'
const fs=require('fs'),a=require('assert/strict');const t=fs.readFileSync(process.argv[2],'utf8');a(/^[a-f0-9]{64}\n?$/.test(t));
NODE
hash 186db756e581f102335f8a75ee28b76afefd36d2c9c00a50b2ccfbc33ee85998 "$ROOT/retention-audit.cjs"
STAGE="$(mktemp -d "$ROOT/.r14-install.XXXXXXXX")"
STARTED=0
MONITORS=0
SUCCESS=0
rollback(){
 local rc=$?
 trap - EXIT
 if [[ "$STARTED" == 1 && "$SUCCESS" == 0 ]]; then
  systemctl disable --now "$UNIT.timer" >/dev/null 2>&1 || true
  systemctl stop "$UNIT.service" >/dev/null 2>&1 || true
  if [[ "$MONITORS" == 1 ]]; then
   cp -p "$HEALTH_PRE" "$STAGE/restore-health" && mv -T "$STAGE/restore-health" "$HEALTH" || echo DFL_R14_HEALTH_RESTORE_REQUIRED >&2
   cp -p "$RETENTION_PRE" "$STAGE/restore-retention" && mv -T "$STAGE/restore-retention" "$RETENTION" || echo DFL_R14_RETENTION_RESTORE_REQUIRED >&2
  fi
  rm -f -- "$JOB" "$SQL" "$SERVICE" "$TIMER"
  systemctl daemon-reload || true
  # Preserve original monitor backups if restoration did not succeed.
  if [[ -f "$HEALTH_PRE" ]] && cmp -s "$HEALTH_PRE" "$HEALTH"; then rm -f -- "$HEALTH_PRE"; fi
  if [[ -f "$RETENTION_PRE" ]] && cmp -s "$RETENTION_PRE" "$RETENTION"; then rm -f -- "$RETENTION_PRE"; fi
  if [[ "$MONITORS" == 1 ]]; then systemctl start dfl-retention-audit.service dfl-backup-health.service || true; fi
  echo DFL_R14_INSTALL_ROLLED_BACK >&2
 fi
 rm -rf -- "$STAGE"
 exit "$rc"
}
trap rollback EXIT
trap 'exit 130' INT TERM
curl -fsSL --proto '=https' --max-time 60 "$BASE/a8cf867253258e45758fe707e5c9e3a38687e902/scripts/dfl-supabase-sync-daily-r14.sh" -o "$STAGE/job.sh"
curl -fsSL --proto '=https' --max-time 60 "$BASE/a8cf867253258e45758fe707e5c9e3a38687e902/scripts/dfl-sync-export-r14.sql" -o "$STAGE/export.sql"
hash 435ec3bc414b1426e2e4aa95d1c678a33bd4831fc25c1bc5f01dc4e2d75375c1 "$STAGE/job.sh"
hash 4e29eaf6a7a2827bede3f0eb1f1f2f24141658e9d818f99add01d6497e582837 "$STAGE/export.sql"
bash -n "$STAGE/job.sh"
curl -fsSL --proto '=https' --max-time 60 "$BASE/00747d2f9390dbe0d94bd772fed01dad61226191/scripts/dfl-backup-health-r4.sh" -o "$STAGE/health-r8.sh"
curl -fsSL --proto '=https' --max-time 60 "$BASE/4284f49282e8f89d9913330f143a8667196654ff/scripts/dfl-retention-automation-r11.sh" -o "$STAGE/retention-r11.sh"
hash 9bddc0c8c5691d2468523af470fbc1544719a5046bcbdbf8cc65afa29ce72f36 "$STAGE/retention-r11.sh"
node - "$STAGE" "$HEALTH" "$RETENTION" <<'NODE'
const fs=require('fs'),a=require('assert/strict'),crypto=require('crypto');
const [s,h,r]=process.argv.slice(2);
function once(text,old,replacement){
 a.equal(text.split(old).length,2,'anchor mismatch');
 return text.replace(old,()=>replacement);
}
const b=fs.readFileSync(s+'/health-r8.sh');
a.equal(crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),'256366f63d2f7aa46fd5cb89a8aea5d2e4101e27');
const anchor='  check_backup dfl-private-recovery DFL_WEEKLY_RECOVERY_OK 691200\n';
const r9='  check_backup dfl-redis-backup DFL_REDIS_BACKUP_OK 108000\n';
const r11='  check_backup dfl-retention-audit DFL_RETENTION_AUDIT_OK 691200\n';
const r12='  check_backup dfl-firestore-backup DFL_FIRESTORE_DAILY_OK 108000\n';
const r14='  check_backup dfl-supabase-sync-backup DFL_SUPABASE_SYNC_DAILY_OK 108000\n';
const old=once(b.toString('utf8'),anchor,anchor+r9+r11+r12);
a.equal(fs.readFileSync(h,'utf8'),old,'live health differs from certified R12/R13');
let next=once(old,r12,r12+r14);
next=once(next,'"/etc/dfl-cloudflared/token:600"; do','"/etc/dfl-cloudflared/token:600" "/etc/dfl-backup/supabase-sync-export.token:600"; do');
fs.writeFileSync(s+'/health.new',next,{mode:0o700,flag:'wx'});
let ret=fs.readFileSync(s+'/retention-r11.sh','utf8');
ret=once(ret,'["postgres","vault","redis"]','["postgres","vault","redis","firestore"]');
ret=once(ret,'037f5b99404d75c23d35f1c15d4aad5f2654c5106efb408f15d33ea3ead349ad','186db756e581f102335f8a75ee28b76afefd36d2c9c00a50b2ccfbc33ee85998');
ret=once(ret,'ed3f5147571dfa94b633c48b5590a312a7f0e323/scripts/dfl-retention-audit-r11.cjs','ea387157f5a712d040f64b196c4320ecd113ba98/scripts/dfl-retention-audit-r13.cjs');
a.equal(fs.readFileSync(r,'utf8'),ret,'live retention differs from certified R13');
fs.writeFileSync(s+'/retention.new',once(ret,'["postgres","vault","redis","firestore"]','["postgres","vault","redis","firestore","supabase_sync"]'),{mode:0o700,flag:'wx'});
fs.writeFileSync(s+'/health.orig',old,{mode:0o700,flag:'wx'});
fs.writeFileSync(s+'/retention.orig',ret,{mode:0o700,flag:'wx'});
console.log('DFL_R14_MONITOR_ANCHORS_OK');
NODE
bash -n "$STAGE/health.new"
bash -n "$STAGE/retention.new"
cat > "$STAGE/$UNIT.service" <<'UNIT_FILE'
[Unit]
Description=DFL Supabase sync encrypted backup with isolated restore verification
Wants=network-online.target
After=network-online.target docker.service
Requires=docker.service
[Service]
Type=oneshot
User=root
ExecStart=/opt/dfl-private-backup-r4/dfl-supabase-sync-daily-r14.sh run
UMask=0077
Nice=15
CPUQuota=50%
MemoryMax=512M
TimeoutStartSec=20min
TimeoutStopSec=45s
NoNewPrivileges=true
UNIT_FILE
cat > "$STAGE/$UNIT.timer" <<'UNIT_FILE'
[Unit]
Description=DFL Supabase sync backup every day at 12:30 BRT
[Timer]
OnCalendar=*-*-* 12:30:00 America/Sao_Paulo
AccuracySec=1min
Persistent=false
Unit=dfl-supabase-sync-backup.service
[Install]
WantedBy=timers.target
UNIT_FILE
systemd-analyze calendar '*-*-* 12:30:00 America/Sao_Paulo' >/dev/null
STARTED=1
install -m 700 "$STAGE/job.sh" "$JOB"
install -m 600 "$STAGE/export.sql" "$SQL"
install -m 644 "$STAGE/$UNIT.service" "$SERVICE"
install -m 644 "$STAGE/$UNIT.timer" "$TIMER"
systemd-analyze verify "$SERVICE" "$TIMER"
systemctl daemon-reload
echo "[R14] Primeiro backup automatico real"
if ! systemctl start "$UNIT.service"; then
 journalctl -u "$UNIT.service" -n 45 --no-pager -o cat || true
 die first_backup
fi
[[ "$(systemctl show "$UNIT.service" -p Result --value)" == success ]] || die first_backup_result
journalctl -u "$UNIT.service" --grep='^DFL_SUPABASE_SYNC_DAILY_OK ' -n 1 --no-pager -o cat | grep '^DFL_SUPABASE_SYNC_DAILY_OK '
echo "[R14] Habilitando agendamento e monitoramento"
cmp "$STAGE/health.orig" "$HEALTH"
cmp "$STAGE/retention.orig" "$RETENTION"
install -m 700 "$HEALTH" "$HEALTH_PRE"
install -m 700 "$RETENTION" "$RETENTION_PRE"
MONITORS=1
mv -T "$STAGE/health.new" "$HEALTH"
mv -T "$STAGE/retention.new" "$RETENTION"
systemctl enable --now "$UNIT.timer"
[[ "$(systemctl is-enabled "$UNIT.timer")" == enabled && "$(systemctl is-active "$UNIT.timer")" == active ]] || die timer
systemctl start dfl-retention-audit.service
[[ "$(systemctl show dfl-retention-audit.service -p Result --value)" == success ]] || die retention
systemctl start dfl-backup-health.service
grep -qx DFL_HEALTH_OK /var/lib/dfl-backup-health/latest.tsv
grep -q $'^dfl-supabase-sync-backup.timer\tOK\t' /var/lib/dfl-backup-health/latest.tsv
grep -q $'^dfl-supabase-sync-backup.service\tOK\t' /var/lib/dfl-backup-health/latest.tsv
grep -q $'^/etc/dfl-backup/supabase-sync-export.token\tOK\t' /var/lib/dfl-backup-health/latest.tsv
SUCCESS=1
echo "[R14] Evidencias"
journalctl -u "$UNIT.service" -n 35 --no-pager -o cat
journalctl -u dfl-retention-audit.service --grep='^DFL_RETENTION_AUDIT_OK ' -n 1 --no-pager -o cat
cat /var/lib/dfl-backup-health/latest.tsv
systemctl list-timers "$UNIT.timer" --all --no-pager
echo DFL_R14_AUTOMATION_FINAL_OK
