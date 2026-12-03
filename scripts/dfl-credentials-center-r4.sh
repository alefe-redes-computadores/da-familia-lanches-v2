#!/usr/bin/env bash
set +x
set -euo pipefail
umask 077
VAULT=/etc/dfl-credentials
CLI=/opt/dfl-private-backup-r4/dfl-private-backup-envelope.cjs
[[ $EUID -eq 0 ]] || { echo "Use root."; exit 1; }
die(){ printf '%s\n' "$*" >&2; exit 1; }
[[ -f "$CLI" && ! -L "$CLI" ]] || die "Modulo de criptografia indisponivel."
MODE="$1"
if [[ "$MODE" == list ]]; then
  [[ -d "$VAULT" && ! -L "$VAULT" ]] || die "Cofre ainda nao inicializado."
  find "$VAULT" -maxdepth 1 -type f -name '*.dflbkp' ! -name 'check.dflbkp' -printf '%f\n' | sed 's/\.dflbkp$//' | sort
  exit 0
fi
case "$MODE" in init|put|get) ;; *) die "Uso: dfl-credentials init|list|put NOME|get NOME";; esac
exec 9>/run/lock/dfl-credentials.lock
flock -n 9 || die "Cofre em uso."
WORK="$(mktemp -d /dev/shm/dfl-credentials.XXXXXXXX)"
STAGE=""
trap 'rm -rf -- "$WORK"; if [[ -n "$STAGE" ]]; then rm -rf -- "$STAGE"; fi' EXIT
trap 'exit 130' INT TERM
read -r -s -p "Chave exclusiva do cofre (64 hex): " KEY </dev/tty
echo >&2
[[ "$KEY" =~ ^[a-fA-F0-9]{64}$ ]] || die "Formato de chave invalido."
crypt(){ DFL_PRIVATE_BACKUP_KEY="$KEY" node "$CLI" "$@" >/dev/null; }
printf 'DFL_CREDENTIALS_V1\n' > "$WORK/check"
if [[ "$MODE" == init ]]; then
  [[ ! -e "$VAULT" && ! -L "$VAULT" ]] || die "Cofre existente preservado."
  read -r -s -p "Repita a chave: " AGAIN </dev/tty
  echo >&2
  [[ "$KEY" == "$AGAIN" ]] || die "Chaves diferentes."
  unset AGAIN
  STAGE="$(mktemp -d /etc/.dfl-credentials.XXXXXXXX)"
  crypt encrypt "$WORK/check" "$STAGE/check.dflbkp"
  crypt decrypt "$STAGE/check.dflbkp" "$WORK/verified"
  cmp "$WORK/check" "$WORK/verified"
  for name in integration-worker evolution; do
    case "$name" in
      integration-worker) SRC=/opt/dfl/integration-worker/.env;;
      evolution) SRC=/opt/dfl/evolution-v2/.env;;
    esac
    [[ -f "$SRC" && ! -L "$SRC" && "$(stat -c '%u:%a' "$SRC")" == 0:600 ]] || die "Arquivo ativo ausente ou sem protecao: $name"
    cp -- "$SRC" "$WORK/source"
    crypt encrypt "$WORK/source" "$STAGE/$name-snapshot.dflbkp"
    crypt decrypt "$STAGE/$name-snapshot.dflbkp" "$WORK/verified-source"
    cmp "$WORK/source" "$WORK/verified-source"
    rm -f "$WORK/source" "$WORK/verified-source"
  done
  mv -T -- "$STAGE" "$VAULT"
  STAGE=""
  echo "DFL_CREDENTIALS_VAULT_OK"
  echo "Snapshots criptografados: integration-worker e evolution"
  exit 0
fi
[[ -d "$VAULT" && ! -L "$VAULT" && "$(stat -c '%u:%a' "$VAULT")" == 0:700 ]] || die "Cofre indisponivel ou sem protecao."
crypt decrypt "$VAULT/check.dflbkp" "$WORK/verified"
cmp "$WORK/check" "$WORK/verified" || die "Chave incorreta."
NAME="$2"
[[ "$NAME" =~ ^[a-z0-9][a-z0-9_-]{0,79}$ && "$NAME" != check ]] || die "Nome invalido."
TARGET="$VAULT/$NAME.dflbkp"
case "$MODE" in
  put)
    [[ ! -e "$TARGET" && ! -L "$TARGET" ]] || die "Entrada existente preservada. Use nome versionado."
    read -r -s -p "Cole o segredo (uma linha): " VALUE </dev/tty
    echo >&2
    [[ -n "$VALUE" ]] || die "Segredo vazio."
    printf '%s' "$VALUE" > "$WORK/source"
    unset VALUE
    crypt encrypt "$WORK/source" "$WORK/sealed"
    crypt decrypt "$WORK/sealed" "$WORK/verified-source"
    cmp "$WORK/source" "$WORK/verified-source"
    # Move ciphertext only, with exclusive publication on the destination filesystem.
    STAGE="$(mktemp -d "$VAULT/.stage.XXXXXXXX")"
    install -m 600 "$WORK/sealed" "$STAGE/entry"
    ln "$STAGE/entry" "$TARGET"
    echo "DFL_CREDENTIAL_SAVED $NAME"
    ;;
  get)
    [[ -f "$TARGET" && ! -L "$TARGET" ]] || die "Entrada nao encontrada."
    read -r -p "Exibir segredo na tela local? Digite SIM: " APPROVE </dev/tty
    [[ "$APPROVE" == SIM ]] || die "Consulta cancelada."
    crypt decrypt "$TARGET" "$WORK/recovered"
    cat "$WORK/recovered"
    echo
    ;;
esac
