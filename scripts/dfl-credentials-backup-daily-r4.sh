#!/usr/bin/env bash
set +x
set -euo pipefail
umask 077
ROOT=/opt/dfl-private-backup-r4
VAULT=/etc/dfl-credentials
CONF=/etc/dfl-backup/credentials.env
CLI=$ROOT/dfl-private-backup-r2.cjs
SERVICE=/etc/systemd/system/dfl-credentials-backup.service
TIMER=/etc/systemd/system/dfl-credentials-backup.timer
die(){ echo "DFL_VAULT_BACKUP_BLOCKED: $*" >&2; exit 1; }
[[ $EUID -eq 0 && -f "$CLI" && ! -L "$CLI" && -f "$CONF" && ! -L "$CONF" && "$(stat -c %u:%a "$CONF")" == 0:600 && -d "$VAULT" && ! -L "$VAULT" && "$(stat -c %u:%a "$VAULT")" == 0:700 ]] || die "ambiente DFL invalido"
case "${1:-}" in
install)
  for f in "$ROOT/vault-backup.sh" "$SERVICE" "$TIMER"; do
    [[ ! -e "$f" && ! -L "$f" ]] || die "instalacao existente preservada: $f"
  done
  systemd-analyze calendar '*-*-* 09:00:00 America/Sao_Paulo' >/dev/null
  STAGE="$(mktemp -d)"
  trap 'rm -rf -- "$STAGE"' EXIT
  install -m 700 "$0" "$STAGE/vault-backup.sh"
  bash -n "$STAGE/vault-backup.sh"
  cat >"$STAGE/dfl-credentials-backup.service" <<'UNIT'
[Unit]
Description=DFL encrypted credential vault backup
After=network-online.target
Wants=network-online.target
[Service]
Type=oneshot
User=root
ExecStart=/opt/dfl-private-backup-r4/vault-backup.sh run
UMask=0077
Nice=15
IOSchedulingClass=idle
CPUQuota=25%
MemoryMax=256M
MemorySwapMax=0
TimeoutStartSec=30min
UNIT
  cat >"$STAGE/dfl-credentials-backup.timer" <<'UNIT'
[Unit]
Description=DFL daily encrypted credential vault backup 09:00 Brasilia
[Timer]
OnCalendar=*-*-* 09:00:00 America/Sao_Paulo
AccuracySec=1min
Persistent=true
Unit=dfl-credentials-backup.service
[Install]
WantedBy=timers.target
UNIT
  install -m 700 "$STAGE/vault-backup.sh" "$ROOT/vault-backup.sh"
  install -m 644 "$STAGE/dfl-credentials-backup.service" "$SERVICE"
  install -m 644 "$STAGE/dfl-credentials-backup.timer" "$TIMER"
  if ! systemd-analyze verify "$SERVICE" "$TIMER" || ! systemctl daemon-reload; then
    rm -f -- "$ROOT/vault-backup.sh" "$SERVICE" "$TIMER"
    systemctl daemon-reload || true
    die "units rejeitadas"
  fi
  echo DFL_VAULT_AUTOMATION_INSTALLED
  exit 0;;
run) ;;
*) die "uso: install|run";;
esac
exec 9>/run/lock/dfl-private-backup-r4.lock
flock -w 600 9 || die "backup em execucao"
exec 8>/run/lock/dfl-credentials.lock
flock -w 300 8 || die "cofre em uso"
[[ "$(awk '/^MemAvailable:/{print $2}' /proc/meminfo)" -ge 786432 ]] || die "memoria insuficiente"
WORK="$(mktemp -d /dev/shm/dfl-vault-auto.XXXXXXXX)"
trap 'rm -rf -- "$WORK"' EXIT
trap 'exit 130' INT TERM
cd "$WORK"
COUNT=0
TOTAL=0
for FILE in "$VAULT"/*.dflbkp; do
  [[ -f "$FILE" && ! -L "$FILE" && "$(stat -c '%u:%a' "$FILE")" == 0:600 ]] || die "arquivo sem protecao"
  NAME="${FILE##*/}"
  [[ "$NAME" =~ ^[a-z0-9][a-z0-9_-]{0,79}\.dflbkp$ ]] || die "nome invalido"
  SIZE="$(stat -c %s "$FILE")"
  TOTAL=$((TOTAL+SIZE))
  [[ "$SIZE" -gt 36 && "$TOTAL" -le 4194304 ]] || die "limite de 4 MiB do cofre excedido"
  cp -- "$FILE" "$WORK/"
  COUNT=$((COUNT+1))
done
for NAME in check integration-worker-snapshot evolution-snapshot cloudflare-r2-backup dfl-evolution-v2-environment dfl-evolution-postgres-environment dfl-evolution-redis-environment dfl-systemd-config; do
  [[ -f "$NAME.dflbkp" ]] || die "entrada obrigatoria ausente: $NAME"
done
[[ "$COUNT" -ge 8 ]]
tar -czf credentials-vault.tar.gz -- *.dflbkp
printf '# DFL_CREDENTIALS_VAULT_BACKUP_V1\n# ENTRIES %s\n' "$COUNT" >manifest.tsv
set -a
source "$CONF"
set +a
unset DFL_BACKUP_OBJECT_KIND
RESULT="$(node "$CLI" upload credentials-vault.tar.gz)"
OBJECT="$(printf '%s\n' "$RESULT" | awk '$1=="DFL_PRIVATE_BACKUP_VERIFIED"{print $2}')"
[[ "$OBJECT" =~ ^backups/dfl/[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}\.dflbkp$ ]] || die "objeto invalido"
node "$CLI" restore "$OBJECT" recovered.tar.gz
cmp credentials-vault.tar.gz recovered.tar.gz
tar -tzf recovered.tar.gz >/dev/null
HASH="$(sha256sum credentials-vault.tar.gz | cut -d ' ' -f 1)"
printf 'vault\t%s\t%s\n# COMPLETE\n' "$HASH" "$OBJECT" >>manifest.tsv
RESULT="$(DFL_BACKUP_OBJECT_KIND=manifest node "$CLI" upload manifest.tsv)"
MANIFEST="$(printf '%s\n' "$RESULT" | awk '$1=="DFL_PRIVATE_BACKUP_VERIFIED"{print $2}')"
[[ "$MANIFEST" =~ ^backups/dfl/manifests/[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}\.dflbkp$ ]] || die "manifesto invalido"
node "$CLI" restore "$MANIFEST" recovered.tsv
cmp manifest.tsv recovered.tsv
echo "DFL_VAULT_DAILY_BACKUP_OK entries=$COUNT manifest=$MANIFEST"
