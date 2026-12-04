#!/usr/bin/env bash
# DFL R9: daily verified RDB recovery; no production container changes.
set +x
set -Eeuo pipefail
umask 077
ROOT=/opt/dfl-private-backup-r4
CONF=/etc/dfl-backup/credentials.env
CLI="$ROOT/dfl-private-backup-r2.cjs"
INDEX=/etc/dfl-backup/volume-manifests
REDIS=dfl-evolution-redis
SERVICE=/etc/systemd/system/dfl-redis-backup.service
TIMER=/etc/systemd/system/dfl-redis-backup.timer
HEALTH="$ROOT/health.sh"
die(){ printf 'DFL_R9_BLOCKED: %s\n' "$*" >&2; exit 1; }
[[ $EUID == 0 ]] || die "root required"
blob_hash(){ node -e 'const b=require("fs").readFileSync(process.argv[1]);console.log(require("crypto").createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex"))' "$1"; }
private_dir(){ [[ -d "$1" && ! -L "$1" && "$(stat -c %u:%a "$1")" == 0:700 ]]; }
private_file(){ [[ -f "$1" && ! -L "$1" && "$(stat -c %u:%a "$1")" == 0:600 ]]; }
manifest_key(){ [[ "$1" =~ ^backups/dfl/manifests/[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}\.dflbkp$ ]]; }
data_key(){ [[ "$1" =~ ^backups/dfl/[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}\.dflbkp$ ]]; }

if [[ "${1:-}" == install ]]; then
  exec 8>/run/lock/dfl-redis-install.lock
  flock -n 8 || die "installation already running"
  [[ -d "$ROOT" && ! -L "$ROOT" && -f "$CLI" && ! -L "$CLI" ]] || die "backup tool unavailable"
  private_file "$CONF" || die "credential permissions"
  [[ -f "$HEALTH" && ! -L "$HEALTH" && "$(blob_hash "$HEALTH")" == 256366f63d2f7aa46fd5cb89a8aea5d2e4101e27 ]] || die "R8 health script differs; preserved"
  for f in "$ROOT/redis-backup.sh" "$ROOT/health.sh.pre-r9" "$SERVICE" "$TIMER"; do
    [[ ! -e "$f" && ! -L "$f" ]] || die "existing installation preserved: $f"
  done
  STAGE="$(mktemp -d "$ROOT/.r9-stage.XXXXXXXX")"
  INSTALLED=0
  SUCCESS=0
  rollback_install(){
    local rc=$?
    trap - EXIT
    if [[ "$INSTALLED" == 1 && "$SUCCESS" == 0 ]]; then
      systemctl disable --now dfl-redis-backup.timer >/dev/null 2>&1 || true
      if [[ -f "$ROOT/health.sh.pre-r9" ]]; then
        cp -p "$ROOT/health.sh.pre-r9" "$STAGE/health.rollback" && mv -T "$STAGE/health.rollback" "$HEALTH" || true
      fi
      rm -f -- "$ROOT/redis-backup.sh" "$ROOT/health.sh.pre-r9" "$SERVICE" "$TIMER"
      systemctl daemon-reload || true
      echo "DFL_R9_INSTALL_ROLLED_BACK (remote backups retained)" >&2
    fi
    rm -rf -- "$STAGE"
    exit "$rc"
  }
  trap rollback_install EXIT
  trap 'exit 130' INT TERM
  install -m 700 "$0" "$STAGE/redis-backup.sh"
  bash -n "$STAGE/redis-backup.sh"
  node - "$HEALTH" "$STAGE/health.sh" <<'NODE'
const fs=require("fs");
const [src,dst]=process.argv.slice(2);
const old=fs.readFileSync(src,"utf8");
const anchor="  check_backup dfl-private-recovery DFL_WEEKLY_RECOVERY_OK 691200\n";
if(old.split(anchor).length!==2)throw Error("R8_ANCHOR");
fs.writeFileSync(dst,old.replace(anchor,anchor+"  check_backup dfl-redis-backup DFL_REDIS_BACKUP_OK 108000\n"),{mode:0o700,flag:"wx"});
NODE
  bash -n "$STAGE/health.sh"
  cat >"$STAGE/dfl-redis-backup.service" <<'UNIT'
[Unit]
Description=DFL encrypted Redis RDB backup and isolated restore
After=docker.service network-online.target
Wants=network-online.target
[Service]
Type=oneshot
User=root
ExecStart=/opt/dfl-private-backup-r4/redis-backup.sh run
UMask=0077
Nice=15
CPUQuota=30%
MemoryMax=512M
TimeoutStartSec=12min
NoNewPrivileges=true
UNIT
  cat >"$STAGE/dfl-redis-backup.timer" <<'UNIT'
[Unit]
Description=DFL daily Redis recovery backup
[Timer]
OnCalendar=*-*-* 11:00:00 America/Sao_Paulo
Persistent=true
AccuracySec=1min
Unit=dfl-redis-backup.service
[Install]
WantedBy=timers.target
UNIT
  INSTALLED=1
  install -m 700 "$STAGE/redis-backup.sh" "$ROOT/redis-backup.sh"
  install -m 644 "$STAGE/dfl-redis-backup.service" "$SERVICE"
  install -m 644 "$STAGE/dfl-redis-backup.timer" "$TIMER"
  systemd-analyze verify "$SERVICE" "$TIMER"
  systemctl daemon-reload
  systemctl start dfl-redis-backup.service
  [[ "$(systemctl show dfl-redis-backup.service -p Result --value)" == success ]] || die "initial recovery failed"
  systemctl enable --now dfl-redis-backup.timer
  [[ "$(systemctl is-enabled dfl-redis-backup.timer)" == enabled && "$(systemctl is-active dfl-redis-backup.timer)" == active ]] || die "timer inactive"
  install -m 700 "$HEALTH" "$ROOT/health.sh.pre-r9"
  mv -T "$STAGE/health.sh" "$HEALTH"
  SUCCESS=1
  # An unrelated R8 check can fail: preserve the now-certified Redis automation.
  if ! systemctl start dfl-backup-health.service; then
    echo "DFL_R9_MONITOR_REVIEW_REQUIRED" >&2
    exit 1
  fi
  grep -qx DFL_HEALTH_OK /var/lib/dfl-backup-health/latest.tsv || die "health review required"
  grep -q 
  echo "DFL_R9_AUTOMATION_OK"
  exit 0
fi

[[ "${1:-}" == run ]] || die "use install or run"
private_file "$CONF" || die "credential permissions"
[[ -f "$CLI" && ! -L "$CLI" ]] || die "backup tool unavailable"
MEM="$(awk '/^MemAvailable:/{print $2}' /proc/meminfo)"
[[ "$MEM" =~ ^[0-9]+$ && "$MEM" -ge 1048576 ]] || die "available memory below 1 GiB"
SHM="$(df -Pk /dev/shm | awk 'NR==2{print $4}')"
[[ "$SHM" =~ ^[0-9]+$ && "$SHM" -ge 524288 ]] || die "tmpfs capacity below 512 MiB"
exec 9>/run/lock/dfl-private-backup-r4.lock
flock -w 300 9 || die "another DFL backup is running"
WORK="$(mktemp -d /dev/shm/dfl-redis-r9.XXXXXXXX)"
LAB="dfl-redis-r9-$(openssl rand -hex 8)"
cleanup(){
  local rc=$?
  trap - EXIT
  if [[ -f "$WORK/lab.cid" ]]; then
    local cid
    cid="$(cat "$WORK/lab.cid")"
    if [[ "$cid" =~ ^[a-f0-9]{64}$ && "$(docker inspect --format '{{index .Config.Labels "dfl.backup.run"}}' "$cid" 2>/dev/null || true)" == "$LAB" ]]; then
      docker rm -fv "$cid" >/dev/null 2>&1 || { echo DFL_R9_LAB_CLEANUP_FAILED >&2; rc=1; }
    fi
  fi
  rm -rf -- "$WORK"
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
trap 'echo "DFL_R9_FAILED line=$LINENO" >&2' ERR
cd "$WORK"
DIR="$(docker volume inspect --format '{{.Mountpoint}}' dfl_evolution_redis)"
[[ "$DIR" == /var/lib/docker/volumes/dfl_evolution_redis/_data && -d "$DIR" && ! -L "$DIR" ]] || die "unexpected Redis volume"
[[ "$(docker inspect --format '{{.State.Running}}' "$REDIS")" == true ]] || die "production Redis unavailable"
REDIS_DIR="$(docker exec "$REDIS" redis-cli --raw CONFIG GET dir | sed -n '2p' | tr -d '\r')"
DBFILE="$(docker exec "$REDIS" redis-cli --raw CONFIG GET dbfilename | sed -n '2p' | tr -d '\r')"
[[ "$REDIS_DIR" == /data && "$DBFILE" =~ ^[a-zA-Z0-9_-]+\.rdb$ ]] || die "unsupported Redis persistence path"
SRC="$DIR/$DBFILE"
[[ -f "$SRC" && ! -L "$SRC" ]] || die "RDB snapshot missing"
exec 7<"$SRC"
SIZE="$(stat -Lc %s /proc/$$/fd/7)"
STAMP="$(stat -Lc %Y /proc/$$/fd/7)"
AGE=$(( $(date +%s) - STAMP ))
[[ "$SIZE" -gt 0 && "$SIZE" -le 67108864 && "$AGE" -ge 0 && "$AGE" -le 86400 ]] || die "RDB size or age out of bounds"
cat <&7 > snapshot.rdb
exec 7<&-
[[ "$(stat -c %s snapshot.rdb)" == "$SIZE" ]] || die "snapshot size changed"
INSTANCE_DIR="$(docker volume inspect --format '{{.Mountpoint}}' dfl_evolution_instances)"
[[ "$INSTANCE_DIR" == /var/lib/docker/volumes/dfl_evolution_instances/_data && -d "$INSTANCE_DIR" && ! -L "$INSTANCE_DIR" ]] || die "unexpected instance volume"
DIRS="$(find "$INSTANCE_DIR" -xdev -mindepth 1 -type d -printf '.' | wc -c)"
FILES="$(find "$INSTANCE_DIR" -xdev -mindepth 1 ! -type d -printf '.' | wc -c)"
INSTANCE_STATUS=NO_FILES
[[ "$FILES" == 0 ]] || INSTANCE_STATUS=BACKUP_PENDING
echo "DFL_R9_SNAPSHOT bytes=$SIZE age_seconds=$AGE instances=$INSTANCE_STATUS"

set -a
source "$CONF"
set +a
unset DFL_BACKUP_OBJECT_KIND
RESULT="$(node "$CLI" upload snapshot.rdb)"
OBJECT="$(awk '$1=="DFL_PRIVATE_BACKUP_VERIFIED"{print $2}' <<<"$RESULT")"
data_key "$OBJECT" || die "invalid backup object"
node "$CLI" restore "$OBJECT" recovered.rdb
cmp snapshot.rdb recovered.rdb
HASH="$(sha256sum recovered.rdb | cut -d ' ' -f 1)"
IMAGE="$(docker inspect --format '{{.Image}}' "$REDIS")"
[[ "$IMAGE" =~ ^sha256:[a-f0-9]{64}$ ]] || die "invalid Redis image"
docker run -d --name "$LAB" --cidfile "$WORK/lab.cid" \
  --label "dfl.backup.run=$LAB" --pull=never --network none \
  --user 0:0 --read-only --cap-drop ALL --security-opt no-new-privileges \
  --memory 256m --memory-swap 256m --cpus 0.25 --pids-limit 64 --log-driver none \
  --tmpfs /tmp:rw,nosuid,noexec,size=16m \
  --tmpfs /data:rw,nosuid,noexec,size=16m \
  --mount "type=bind,source=$WORK/recovered.rdb,target=/snapshot/dump.rdb,readonly" \
  --entrypoint redis-server "$IMAGE" \
  --dir /snapshot --dbfilename dump.rdb --port 0 --unixsocket /tmp/dfl.sock \
  --unixsocketperm 700 --save "" --appendonly no --daemonize no >/dev/null
READY=0
for I in $(seq 1 30); do
  if [[ "$(docker exec "$LAB" redis-cli -s /tmp/dfl.sock ping 2>/dev/null || true)" == PONG ]]; then READY=1; break; fi
  sleep 2
done
if [[ "$READY" != 1 ]]; then
  docker inspect --format 'lab={{.State.Status}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}}' "$LAB" || true
  die "isolated Redis failed to start"
fi
[[ "$(docker inspect --format '{{.HostConfig.NetworkMode}}' "$LAB")" == none ]] || die "lab not isolated"
docker exec "$LAB" redis-check-rdb /snapshot/dump.rdb >"$WORK/rdb-check.log" 2>&1
docker exec "$LAB" redis-cli -s /tmp/dfl.sock --raw INFO persistence | tr -d '\r' | grep -x 'loading:0' >/dev/null
KEYS="$(docker exec "$LAB" redis-cli -s /tmp/dfl.sock --raw INFO keyspace | tr -d '\r' | awk -F 'keys=' '/^db[0-9]+:/{split($2,a,",");n+=a[1]} END{print n+0}')"
[[ "$KEYS" =~ ^[0-9]+$ ]] || die "invalid key count"
docker rm -fv "$LAB" >/dev/null
rm -f "$WORK/lab.cid"
# Confirm Instances was not populated during the run.
AFTER="$(find "$INSTANCE_DIR" -xdev -mindepth 1 ! -type d -printf '.' | wc -c)"
if [[ "$AFTER" != 0 || "$FILES" != 0 ]]; then INSTANCE_STATUS=BACKUP_PENDING; fi
printf '# DFL_REDIS_BACKUP_R9\nredis_rdb\t%s\t%s\t%s\t%s\ninstances\t%s\t%s\t%s\n# COMPLETE\n' \
  "$STAMP" "$SIZE" "$HASH" "$OBJECT" "$INSTANCE_STATUS" "$DIRS" "$AFTER" >manifest.tsv
RESULT="$(DFL_BACKUP_OBJECT_KIND=manifest node "$CLI" upload manifest.tsv)"
MANIFEST="$(awk '$1=="DFL_PRIVATE_BACKUP_VERIFIED"{print $2}' <<<"$RESULT")"
manifest_key "$MANIFEST" || die "invalid manifest key"
node "$CLI" restore "$MANIFEST" recovered.tsv
cmp manifest.tsv recovered.tsv
if [[ ! -e "$INDEX" && ! -L "$INDEX" ]]; then install -d -m 700 "$INDEX"; fi
private_dir "$INDEX" || die "unsafe volume index"
ENTRY="$INDEX/redis-$(date -u +%Y%m%dT%H%M%SZ)-$(openssl rand -hex 4).txt"
( set -o noclobber; printf '%s\n' "$MANIFEST" >"$ENTRY" )
if [[ "$INSTANCE_STATUS" != NO_FILES ]]; then
  echo "DFL_REDIS_BACKUP_PARTIAL keys=$KEYS instances=$INSTANCE_STATUS manifest=$MANIFEST"
  die "new instance files require separate consistent backup"
fi
echo "DFL_REDIS_BACKUP_OK keys=$KEYS snapshot_age=$AGE instances=$INSTANCE_STATUS manifest=$MANIFEST"
^dfl-redis-backup.timer\tOK\t' /var/lib/dfl-backup-health/latest.tsv || die "Redis timer monitor not yet verified"
  grep -q 
  echo "DFL_R9_AUTOMATION_OK"
  exit 0
fi

[[ "${1:-}" == run ]] || die "use install or run"
private_file "$CONF" || die "credential permissions"
[[ -f "$CLI" && ! -L "$CLI" ]] || die "backup tool unavailable"
MEM="$(awk '/^MemAvailable:/{print $2}' /proc/meminfo)"
[[ "$MEM" =~ ^[0-9]+$ && "$MEM" -ge 1048576 ]] || die "available memory below 1 GiB"
SHM="$(df -Pk /dev/shm | awk 'NR==2{print $4}')"
[[ "$SHM" =~ ^[0-9]+$ && "$SHM" -ge 524288 ]] || die "tmpfs capacity below 512 MiB"
exec 9>/run/lock/dfl-private-backup-r4.lock
flock -w 300 9 || die "another DFL backup is running"
WORK="$(mktemp -d /dev/shm/dfl-redis-r9.XXXXXXXX)"
LAB="dfl-redis-r9-$(openssl rand -hex 8)"
cleanup(){
  local rc=$?
  trap - EXIT
  if [[ -f "$WORK/lab.cid" ]]; then
    local cid
    cid="$(cat "$WORK/lab.cid")"
    if [[ "$cid" =~ ^[a-f0-9]{64}$ && "$(docker inspect --format '{{index .Config.Labels "dfl.backup.run"}}' "$cid" 2>/dev/null || true)" == "$LAB" ]]; then
      docker rm -fv "$cid" >/dev/null 2>&1 || { echo DFL_R9_LAB_CLEANUP_FAILED >&2; rc=1; }
    fi
  fi
  rm -rf -- "$WORK"
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
trap 'echo "DFL_R9_FAILED line=$LINENO" >&2' ERR
cd "$WORK"
DIR="$(docker volume inspect --format '{{.Mountpoint}}' dfl_evolution_redis)"
[[ "$DIR" == /var/lib/docker/volumes/dfl_evolution_redis/_data && -d "$DIR" && ! -L "$DIR" ]] || die "unexpected Redis volume"
[[ "$(docker inspect --format '{{.State.Running}}' "$REDIS")" == true ]] || die "production Redis unavailable"
REDIS_DIR="$(docker exec "$REDIS" redis-cli --raw CONFIG GET dir | sed -n '2p' | tr -d '\r')"
DBFILE="$(docker exec "$REDIS" redis-cli --raw CONFIG GET dbfilename | sed -n '2p' | tr -d '\r')"
[[ "$REDIS_DIR" == /data && "$DBFILE" =~ ^[a-zA-Z0-9_-]+\.rdb$ ]] || die "unsupported Redis persistence path"
SRC="$DIR/$DBFILE"
[[ -f "$SRC" && ! -L "$SRC" ]] || die "RDB snapshot missing"
exec 7<"$SRC"
SIZE="$(stat -Lc %s /proc/$$/fd/7)"
STAMP="$(stat -Lc %Y /proc/$$/fd/7)"
AGE=$(( $(date +%s) - STAMP ))
[[ "$SIZE" -gt 0 && "$SIZE" -le 67108864 && "$AGE" -ge 0 && "$AGE" -le 86400 ]] || die "RDB size or age out of bounds"
cat <&7 > snapshot.rdb
exec 7<&-
[[ "$(stat -c %s snapshot.rdb)" == "$SIZE" ]] || die "snapshot size changed"
INSTANCE_DIR="$(docker volume inspect --format '{{.Mountpoint}}' dfl_evolution_instances)"
[[ "$INSTANCE_DIR" == /var/lib/docker/volumes/dfl_evolution_instances/_data && -d "$INSTANCE_DIR" && ! -L "$INSTANCE_DIR" ]] || die "unexpected instance volume"
DIRS="$(find "$INSTANCE_DIR" -xdev -mindepth 1 -type d -printf '.' | wc -c)"
FILES="$(find "$INSTANCE_DIR" -xdev -mindepth 1 ! -type d -printf '.' | wc -c)"
INSTANCE_STATUS=NO_FILES
[[ "$FILES" == 0 ]] || INSTANCE_STATUS=BACKUP_PENDING
echo "DFL_R9_SNAPSHOT bytes=$SIZE age_seconds=$AGE instances=$INSTANCE_STATUS"

set -a
source "$CONF"
set +a
unset DFL_BACKUP_OBJECT_KIND
RESULT="$(node "$CLI" upload snapshot.rdb)"
OBJECT="$(awk '$1=="DFL_PRIVATE_BACKUP_VERIFIED"{print $2}' <<<"$RESULT")"
data_key "$OBJECT" || die "invalid backup object"
node "$CLI" restore "$OBJECT" recovered.rdb
cmp snapshot.rdb recovered.rdb
HASH="$(sha256sum recovered.rdb | cut -d ' ' -f 1)"
IMAGE="$(docker inspect --format '{{.Image}}' "$REDIS")"
[[ "$IMAGE" =~ ^sha256:[a-f0-9]{64}$ ]] || die "invalid Redis image"
docker run -d --name "$LAB" --cidfile "$WORK/lab.cid" \
  --label "dfl.backup.run=$LAB" --pull=never --network none \
  --user 0:0 --read-only --cap-drop ALL --security-opt no-new-privileges \
  --memory 256m --memory-swap 256m --cpus 0.25 --pids-limit 64 --log-driver none \
  --tmpfs /tmp:rw,nosuid,noexec,size=16m \
  --tmpfs /data:rw,nosuid,noexec,size=16m \
  --mount "type=bind,source=$WORK/recovered.rdb,target=/snapshot/dump.rdb,readonly" \
  --entrypoint redis-server "$IMAGE" \
  --dir /snapshot --dbfilename dump.rdb --port 0 --unixsocket /tmp/dfl.sock \
  --unixsocketperm 700 --save "" --appendonly no --daemonize no >/dev/null
READY=0
for I in $(seq 1 30); do
  if [[ "$(docker exec "$LAB" redis-cli -s /tmp/dfl.sock ping 2>/dev/null || true)" == PONG ]]; then READY=1; break; fi
  sleep 2
done
if [[ "$READY" != 1 ]]; then
  docker inspect --format 'lab={{.State.Status}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}}' "$LAB" || true
  die "isolated Redis failed to start"
fi
[[ "$(docker inspect --format '{{.HostConfig.NetworkMode}}' "$LAB")" == none ]] || die "lab not isolated"
docker exec "$LAB" redis-check-rdb /snapshot/dump.rdb >"$WORK/rdb-check.log" 2>&1
docker exec "$LAB" redis-cli -s /tmp/dfl.sock --raw INFO persistence | tr -d '\r' | grep -x 'loading:0' >/dev/null
KEYS="$(docker exec "$LAB" redis-cli -s /tmp/dfl.sock --raw INFO keyspace | tr -d '\r' | awk -F 'keys=' '/^db[0-9]+:/{split($2,a,",");n+=a[1]} END{print n+0}')"
[[ "$KEYS" =~ ^[0-9]+$ ]] || die "invalid key count"
docker rm -fv "$LAB" >/dev/null
rm -f "$WORK/lab.cid"
# Confirm Instances was not populated during the run.
AFTER="$(find "$INSTANCE_DIR" -xdev -mindepth 1 ! -type d -printf '.' | wc -c)"
if [[ "$AFTER" != 0 || "$FILES" != 0 ]]; then INSTANCE_STATUS=BACKUP_PENDING; fi
printf '# DFL_REDIS_BACKUP_R9\nredis_rdb\t%s\t%s\t%s\t%s\ninstances\t%s\t%s\t%s\n# COMPLETE\n' \
  "$STAMP" "$SIZE" "$HASH" "$OBJECT" "$INSTANCE_STATUS" "$DIRS" "$AFTER" >manifest.tsv
RESULT="$(DFL_BACKUP_OBJECT_KIND=manifest node "$CLI" upload manifest.tsv)"
MANIFEST="$(awk '$1=="DFL_PRIVATE_BACKUP_VERIFIED"{print $2}' <<<"$RESULT")"
manifest_key "$MANIFEST" || die "invalid manifest key"
node "$CLI" restore "$MANIFEST" recovered.tsv
cmp manifest.tsv recovered.tsv
if [[ ! -e "$INDEX" && ! -L "$INDEX" ]]; then install -d -m 700 "$INDEX"; fi
private_dir "$INDEX" || die "unsafe volume index"
ENTRY="$INDEX/redis-$(date -u +%Y%m%dT%H%M%SZ)-$(openssl rand -hex 4).txt"
( set -o noclobber; printf '%s\n' "$MANIFEST" >"$ENTRY" )
if [[ "$INSTANCE_STATUS" != NO_FILES ]]; then
  echo "DFL_REDIS_BACKUP_PARTIAL keys=$KEYS instances=$INSTANCE_STATUS manifest=$MANIFEST"
  die "new instance files require separate consistent backup"
fi
echo "DFL_REDIS_BACKUP_OK keys=$KEYS snapshot_age=$AGE instances=$INSTANCE_STATUS manifest=$MANIFEST"
^dfl-redis-backup.service\tOK\t' /var/lib/dfl-backup-health/latest.tsv || die "Redis recovery monitor not yet verified"
  echo "DFL_R9_AUTOMATION_OK"
  exit 0
fi

[[ "${1:-}" == run ]] || die "use install or run"
private_file "$CONF" || die "credential permissions"
[[ -f "$CLI" && ! -L "$CLI" ]] || die "backup tool unavailable"
MEM="$(awk '/^MemAvailable:/{print $2}' /proc/meminfo)"
[[ "$MEM" =~ ^[0-9]+$ && "$MEM" -ge 1048576 ]] || die "available memory below 1 GiB"
SHM="$(df -Pk /dev/shm | awk 'NR==2{print $4}')"
[[ "$SHM" =~ ^[0-9]+$ && "$SHM" -ge 524288 ]] || die "tmpfs capacity below 512 MiB"
exec 9>/run/lock/dfl-private-backup-r4.lock
flock -w 300 9 || die "another DFL backup is running"
WORK="$(mktemp -d /dev/shm/dfl-redis-r9.XXXXXXXX)"
LAB="dfl-redis-r9-$(openssl rand -hex 8)"
cleanup(){
  local rc=$?
  trap - EXIT
  if [[ -f "$WORK/lab.cid" ]]; then
    local cid
    cid="$(cat "$WORK/lab.cid")"
    if [[ "$cid" =~ ^[a-f0-9]{64}$ && "$(docker inspect --format '{{index .Config.Labels "dfl.backup.run"}}' "$cid" 2>/dev/null || true)" == "$LAB" ]]; then
      docker rm -fv "$cid" >/dev/null 2>&1 || { echo DFL_R9_LAB_CLEANUP_FAILED >&2; rc=1; }
    fi
  fi
  rm -rf -- "$WORK"
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
trap 'echo "DFL_R9_FAILED line=$LINENO" >&2' ERR
cd "$WORK"
DIR="$(docker volume inspect --format '{{.Mountpoint}}' dfl_evolution_redis)"
[[ "$DIR" == /var/lib/docker/volumes/dfl_evolution_redis/_data && -d "$DIR" && ! -L "$DIR" ]] || die "unexpected Redis volume"
[[ "$(docker inspect --format '{{.State.Running}}' "$REDIS")" == true ]] || die "production Redis unavailable"
REDIS_DIR="$(docker exec "$REDIS" redis-cli --raw CONFIG GET dir | sed -n '2p' | tr -d '\r')"
DBFILE="$(docker exec "$REDIS" redis-cli --raw CONFIG GET dbfilename | sed -n '2p' | tr -d '\r')"
[[ "$REDIS_DIR" == /data && "$DBFILE" =~ ^[a-zA-Z0-9_-]+\.rdb$ ]] || die "unsupported Redis persistence path"
SRC="$DIR/$DBFILE"
[[ -f "$SRC" && ! -L "$SRC" ]] || die "RDB snapshot missing"
exec 7<"$SRC"
SIZE="$(stat -Lc %s /proc/$$/fd/7)"
STAMP="$(stat -Lc %Y /proc/$$/fd/7)"
AGE=$(( $(date +%s) - STAMP ))
[[ "$SIZE" -gt 0 && "$SIZE" -le 67108864 && "$AGE" -ge 0 && "$AGE" -le 86400 ]] || die "RDB size or age out of bounds"
cat <&7 > snapshot.rdb
exec 7<&-
[[ "$(stat -c %s snapshot.rdb)" == "$SIZE" ]] || die "snapshot size changed"
INSTANCE_DIR="$(docker volume inspect --format '{{.Mountpoint}}' dfl_evolution_instances)"
[[ "$INSTANCE_DIR" == /var/lib/docker/volumes/dfl_evolution_instances/_data && -d "$INSTANCE_DIR" && ! -L "$INSTANCE_DIR" ]] || die "unexpected instance volume"
DIRS="$(find "$INSTANCE_DIR" -xdev -mindepth 1 -type d -printf '.' | wc -c)"
FILES="$(find "$INSTANCE_DIR" -xdev -mindepth 1 ! -type d -printf '.' | wc -c)"
INSTANCE_STATUS=NO_FILES
[[ "$FILES" == 0 ]] || INSTANCE_STATUS=BACKUP_PENDING
echo "DFL_R9_SNAPSHOT bytes=$SIZE age_seconds=$AGE instances=$INSTANCE_STATUS"

set -a
source "$CONF"
set +a
unset DFL_BACKUP_OBJECT_KIND
RESULT="$(node "$CLI" upload snapshot.rdb)"
OBJECT="$(awk '$1=="DFL_PRIVATE_BACKUP_VERIFIED"{print $2}' <<<"$RESULT")"
data_key "$OBJECT" || die "invalid backup object"
node "$CLI" restore "$OBJECT" recovered.rdb
cmp snapshot.rdb recovered.rdb
HASH="$(sha256sum recovered.rdb | cut -d ' ' -f 1)"
IMAGE="$(docker inspect --format '{{.Image}}' "$REDIS")"
[[ "$IMAGE" =~ ^sha256:[a-f0-9]{64}$ ]] || die "invalid Redis image"
docker run -d --name "$LAB" --cidfile "$WORK/lab.cid" \
  --label "dfl.backup.run=$LAB" --pull=never --network none \
  --user 0:0 --read-only --cap-drop ALL --security-opt no-new-privileges \
  --memory 256m --memory-swap 256m --cpus 0.25 --pids-limit 64 --log-driver none \
  --tmpfs /tmp:rw,nosuid,noexec,size=16m \
  --tmpfs /data:rw,nosuid,noexec,size=16m \
  --mount "type=bind,source=$WORK/recovered.rdb,target=/snapshot/dump.rdb,readonly" \
  --entrypoint redis-server "$IMAGE" \
  --dir /snapshot --dbfilename dump.rdb --port 0 --unixsocket /tmp/dfl.sock \
  --unixsocketperm 700 --save "" --appendonly no --daemonize no >/dev/null
READY=0
for I in $(seq 1 30); do
  if [[ "$(docker exec "$LAB" redis-cli -s /tmp/dfl.sock ping 2>/dev/null || true)" == PONG ]]; then READY=1; break; fi
  sleep 2
done
if [[ "$READY" != 1 ]]; then
  docker inspect --format 'lab={{.State.Status}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}}' "$LAB" || true
  die "isolated Redis failed to start"
fi
[[ "$(docker inspect --format '{{.HostConfig.NetworkMode}}' "$LAB")" == none ]] || die "lab not isolated"
docker exec "$LAB" redis-check-rdb /snapshot/dump.rdb >"$WORK/rdb-check.log" 2>&1
docker exec "$LAB" redis-cli -s /tmp/dfl.sock --raw INFO persistence | tr -d '\r' | grep -x 'loading:0' >/dev/null
KEYS="$(docker exec "$LAB" redis-cli -s /tmp/dfl.sock --raw INFO keyspace | tr -d '\r' | awk -F 'keys=' '/^db[0-9]+:/{split($2,a,",");n+=a[1]} END{print n+0}')"
[[ "$KEYS" =~ ^[0-9]+$ ]] || die "invalid key count"
docker rm -fv "$LAB" >/dev/null
rm -f "$WORK/lab.cid"
# Confirm Instances was not populated during the run.
AFTER="$(find "$INSTANCE_DIR" -xdev -mindepth 1 ! -type d -printf '.' | wc -c)"
if [[ "$AFTER" != 0 || "$FILES" != 0 ]]; then INSTANCE_STATUS=BACKUP_PENDING; fi
printf '# DFL_REDIS_BACKUP_R9\nredis_rdb\t%s\t%s\t%s\t%s\ninstances\t%s\t%s\t%s\n# COMPLETE\n' \
  "$STAMP" "$SIZE" "$HASH" "$OBJECT" "$INSTANCE_STATUS" "$DIRS" "$AFTER" >manifest.tsv
RESULT="$(DFL_BACKUP_OBJECT_KIND=manifest node "$CLI" upload manifest.tsv)"
MANIFEST="$(awk '$1=="DFL_PRIVATE_BACKUP_VERIFIED"{print $2}' <<<"$RESULT")"
manifest_key "$MANIFEST" || die "invalid manifest key"
node "$CLI" restore "$MANIFEST" recovered.tsv
cmp manifest.tsv recovered.tsv
if [[ ! -e "$INDEX" && ! -L "$INDEX" ]]; then install -d -m 700 "$INDEX"; fi
private_dir "$INDEX" || die "unsafe volume index"
ENTRY="$INDEX/redis-$(date -u +%Y%m%dT%H%M%SZ)-$(openssl rand -hex 4).txt"
( set -o noclobber; printf '%s\n' "$MANIFEST" >"$ENTRY" )
if [[ "$INSTANCE_STATUS" != NO_FILES ]]; then
  echo "DFL_REDIS_BACKUP_PARTIAL keys=$KEYS instances=$INSTANCE_STATUS manifest=$MANIFEST"
  die "new instance files require separate consistent backup"
fi
echo "DFL_REDIS_BACKUP_OK keys=$KEYS snapshot_age=$AGE instances=$INSTANCE_STATUS manifest=$MANIFEST"
