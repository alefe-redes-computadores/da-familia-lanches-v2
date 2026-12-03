#!/usr/bin/env bash
set +x
set -euo pipefail
shopt -s inherit_errexit
umask 077
ROOT=/opt/dfl-private-backup-r4
CONF=/etc/dfl-backup/credentials.env
INDEX=/etc/dfl-backup/manifests
CLI=$ROOT/dfl-private-backup-r2.cjs
PG=dfl-evolution-postgres
SERVICE=/etc/systemd/system/dfl-private-recovery.service
TIMER=/etc/systemd/system/dfl-private-recovery.timer
die(){ echo "DFL_RECOVERY_BLOCKED: $*" >&2; exit 1; }
[[ $EUID -eq 0 && -d "$ROOT" && -f "$CLI" && -f "$CONF" && ! -L "$CONF" && "$(stat -c %u:%a "$CONF")" == 0:600 ]] || die "ambiente DFL invalido"
case "$1" in
install)
  for f in "$ROOT/recovery.sh" "$SERVICE" "$TIMER"; do
    [[ ! -e "$f" && ! -L "$f" ]] || die "instalacao existente preservada"
  done
  systemd-analyze calendar 'Sun *-*-* 10:00:00 America/Sao_Paulo' >/dev/null
  stage="$(mktemp -d)"
  trap 'rm -rf -- "$stage"' EXIT
  install -m 700 "$0" "$stage/recovery.sh"
  bash -n "$stage/recovery.sh"
  cat >"$stage/dfl-private-recovery.service" <<'UNIT'
[Unit]
Description=DFL weekly isolated PostgreSQL recovery R4
After=docker.service network-online.target
Wants=network-online.target
Requires=docker.service
[Service]
Type=oneshot
User=root
ExecStart=/opt/dfl-private-backup-r4/recovery.sh run
UMask=0077
Nice=15
IOSchedulingClass=idle
CPUQuota=35%
MemoryMax=512M
MemorySwapMax=0
TimeoutStartSec=2h
UNIT
  cat >"$stage/dfl-private-recovery.timer" <<'UNIT'
[Unit]
Description=DFL weekly recovery Sunday 10:00 Brasilia
[Timer]
OnCalendar=Sun *-*-* 10:00:00 America/Sao_Paulo
AccuracySec=1min
Persistent=true
Unit=dfl-private-recovery.service
[Install]
WantedBy=timers.target
UNIT
  install -m 700 "$stage/recovery.sh" "$ROOT/recovery.sh"
  install -m 644 "$stage/dfl-private-recovery.service" "$SERVICE"
  install -m 644 "$stage/dfl-private-recovery.timer" "$TIMER"
  if ! systemd-analyze verify "$SERVICE" "$TIMER" || ! systemctl daemon-reload; then
    rm -f -- "$SERVICE" "$TIMER" "$ROOT/recovery.sh"
    systemctl daemon-reload || true
    die "units invalidas; instalacao revertida"
  fi
  echo DFL_WEEKLY_RECOVERY_INSTALLED
  echo "Timer desativado ate homologacao."
  exit 0;;
run) ;;
*) die "uso: install|run";;
esac
exec 9>/run/lock/dfl-private-backup-r4.lock
flock -w 300 9 || die "backup em execucao"
mem(){ awk '/^MemAvailable:/{print $2}' /proc/meminfo; }
[[ "$(mem)" -ge 1310720 && "$(df -Pk /dev/shm | awk 'NR==2{print $4}')" -ge 65536 ]] || die "memoria insuficiente"
DOCKER_ROOT="$(docker info --format '{{.DockerRootDir}}')"
DB_BYTES="$(docker exec "$PG" sh -c '
  exec psql -X -At -v ON_ERROR_STOP=1 -U "${POSTGRES_USER:-postgres}" -d postgres -c "SELECT COALESCE(sum(pg_database_size(datname)),0)::bigint FROM pg_database WHERE NOT datistemplate"
')"
[[ "$DB_BYTES" =~ ^[0-9]+$ && "$DB_BYTES" -gt 0 ]] || die "tamanho de banco invalido"
[[ "$(df -Pk "$DOCKER_ROOT" | awk 'NR==2{print $4}')" -ge $(( DB_BYTES * 3 / 1024 + 2097152 )) ]] || die "disco insuficiente"
LATEST="$(find "$INDEX" -maxdepth 1 -type f -printf '%f\n' | grep -E '^[0-9]{8}T[0-9]{6}Z-[a-f0-9]{8}\.txt$' | sort | tail -n 1)"
[[ -n "$LATEST" ]] || die "sem backup diario"
[[ "$(stat -c %u:%a "$INDEX/$LATEST")" == 0:600 ]] || die "indice sem protecao"
AGE=$(( $(date +%s) - $(stat -c %Y "$INDEX/$LATEST") ))
[[ "$AGE" -ge 0 && "$AGE" -le 172800 ]] || die "backup diario desatualizado"
MANIFEST="$(cat "$INDEX/$LATEST")"
[[ "$MANIFEST" =~ ^backups/dfl/manifests/[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}\.dflbkp$ ]] || die "manifesto invalido"
WORK="$(mktemp -d /dev/shm/dfl-recovery-weekly.XXXXXXXX)"
LAB="dfl-recovery-weekly-$(openssl rand -hex 8)"
WATCH=""
CREATED=0
cleanup(){
  if [[ -n "$WATCH" ]]; then kill "$WATCH" 2>/dev/null || true; wait "$WATCH" 2>/dev/null || true; fi
  if [[ "$CREATED" == 1 ]]; then docker rm -fv "$LAB" >/dev/null 2>&1 || true; fi
  rm -rf -- "$WORK"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
set -a
source "$CONF"
set +a
unset DFL_BACKUP_OBJECT_KIND
node "$CLI" restore "$MANIFEST" "$WORK/manifest.tsv"
awk -F '\t' '
  NR==1 {if($0!="# DFL_BACKUP_CHUNKED_V1")exit 1;next}
  NR==2 {if($0!~/^# RUN [0-9TZ-]+[a-f0-9]+$/)exit 1;next}
  $0=="# COMPLETE 2" {if(done++)exit 1;next}
  {if(done || NF!=6 || $1!="data" || $2!~/^(config\.tar\.gz|globals\.sql|db-evolution\.dump|db-postgres\.dump)$/ || $3!~/^[0-9]+$/ || $3+0!=n[$2]++ || $4!~/^[0-9]+$/ || $4<1 || $4>16777216 || length($5)!=64 || $5!~/^[a-f0-9]+$/)exit 1}
  END {if(done!=1 || n["config.tar.gz"]<1 || n["globals.sql"]<1 || n["db-evolution.dump"]<1 || n["db-postgres.dump"]<1)exit 1}
' "$WORK/manifest.tsv" || die "estrutura do manifesto invalida"
restore_stream(){
  local stream="$1" kind name index size hash object expected=0 part="$WORK/part.bin"
  while IFS=$'\t' read -r kind name index size hash object; do
    [[ "$kind" == data && "$name" == "$stream" ]] || continue
    [[ ! -f "$WORK/resource-abort" && "$index" == "$expected" && "$object" =~ ^backups/dfl/[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}\.dflbkp$ ]] || return 1
    node "$CLI" restore "$object" "$part" </dev/null >&2
    [[ "$(stat -c %s "$part")" == "$size" && "$(sha256sum "$part" | cut -d ' ' -f 1)" == "$hash" ]]
    cat "$part"
    rm -f "$part"
    expected=$((expected+1))
  done < "$WORK/manifest.tsv"
  [[ "$expected" -gt 0 ]]
}
echo "DFL_WEEKLY_RECOVERY_START $MANIFEST"
restore_stream config.tar.gz | tar -tzf - >/dev/null
restore_stream globals.sql >/dev/null
[[ "$(mem)" -ge 1310720 ]] || die "memoria insuficiente antes do laboratorio"
IMAGE="$(docker inspect --format '{{.Image}}' "$PG")"
docker run -d --rm --pull=never --name "$LAB" --network none --cpus 0.25 --cpu-shares 128 --memory 512m --memory-swap 512m --pids-limit 128 --shm-size 64m --log-driver none -e POSTGRES_HOST_AUTH_METHOD=trust "$IMAGE" -c shared_buffers=32MB -c work_mem=2MB -c maintenance_work_mem=32MB -c max_connections=10 -c max_parallel_workers=0 -c max_parallel_maintenance_workers=0 >/dev/null
CREATED=1
(
  while true; do
    if [[ "$(mem)" -lt 786432 || "$(df -Pk "$DOCKER_ROOT" | awk 'NR==2{print $4}')" -lt 2097152 ]]; then
      touch "$WORK/resource-abort"
      docker rm -fv "$LAB" >/dev/null 2>&1 || true
      echo "DFL_RECOVERY_RESOURCE_ABORT" >&2
      exit 0
    fi
    sleep 3
  done
) &
WATCH=$!
READY=0
for i in $(seq 1 120); do
  [[ ! -f "$WORK/resource-abort" ]]
  if docker exec "$LAB" psql -h 127.0.0.1 -U postgres -d postgres -Atc 'SELECT 1' >/dev/null 2>&1; then READY=1; break; fi
  sleep 2
done
[[ "$READY" == 1 && "$(docker inspect --format '{{.HostConfig.NetworkMode}}' "$LAB")" == none ]] || die "laboratorio indisponivel"
for db in evolution postgres; do
  target="recovery_$db"
  docker exec "$LAB" createdb -U postgres -T template0 "$target"
  # Do not emit database error details or row contents to persistent journal.
  restore_stream "db-$db.dump" | docker exec -i "$LAB" pg_restore -U postgres --exit-on-error --no-owner --no-privileges -d "$target" >"$WORK/restore.log" 2>&1
  tables="$(docker exec "$LAB" psql -X -At -v ON_ERROR_STOP=1 -U postgres -d "$target" -c "SELECT count(*) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema')")"
  [[ "$tables" =~ ^[0-9]+$ ]]
  if [[ "$db" == evolution ]]; then [[ "$tables" -gt 0 ]]; fi
  echo "DFL_DATABASE_RESTORED $db tables=$tables"
done
kill "$WATCH" 2>/dev/null || true
wait "$WATCH" 2>/dev/null || true
WATCH=""
[[ ! -f "$WORK/resource-abort" ]]
docker rm -fv "$LAB" >/dev/null
CREATED=0
echo "DFL_WEEKLY_RECOVERY_OK manifest=$MANIFEST"
