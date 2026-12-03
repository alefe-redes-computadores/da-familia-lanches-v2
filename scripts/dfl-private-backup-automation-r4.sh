#!/usr/bin/env bash
# DFL backup R4. Local operator installer; no production application deploy.
set +x
set -euo pipefail
shopt -s inherit_errexit
umask 077
ROOT=/opt/dfl-private-backup-r4
CONF=/etc/dfl-backup/credentials.env
INDEX=/etc/dfl-backup/manifests
SERVICE=/etc/systemd/system/dfl-private-backup.service
TIMER=/etc/systemd/system/dfl-private-backup.timer
PG=dfl-evolution-postgres
BASE=https://raw.githubusercontent.com/alefe-redes-computadores/da-familia-lanches-v2/6904da5c8d522f71ac92842ff97e52ccf53a5395/scripts
LEGACY=backups/dfl/20261203T201619Z-698c85f3494d2850c8e3406e6f74adf595d6d4624918044df0d8598d88779471.dflbkp
die(){ echo "DFL_BACKUP_BLOCKED: $*" >&2; exit 1; }
guard(){
  local mem shm
  mem="$(awk '/^MemAvailable:/{print $2}' /proc/meminfo)"
  shm="$(df -Pk /dev/shm | awk 'NR==2{print $4}')"
  [[ "$mem" -ge "$1" && "$shm" -ge 98304 ]] || die "recursos insuficientes"
}
preflight(){
  [[ $EUID -eq 0 && -d /opt/dfl/integration-worker ]] || die "host DFL invalido"
  [[ -f "$CONF" && ! -L "$CONF" && "$(stat -c %a:%u "$CONF")" == 600:0 ]] || die "credenciais sem protecao"
  for x in node curl openssl tar dd sha256sum docker flock systemctl systemd-analyze; do
    command -v "$x" >/dev/null || die "ferramenta ausente: $x"
  done
  node -e 'if(+process.versions.node.split(".")[0]<20)process.exit(1)'
}
load_conf(){
  set -a
  source "$CONF"
  set +a
  unset DFL_BACKUP_OBJECT_KIND
}
sha(){ sha256sum "$1" | cut -d ' ' -f 1; }
object_from(){ awk '$1=="DFL_PRIVATE_BACKUP_VERIFIED"{print $2}'; }
valid_data(){ [[ "$1" =~ ^backups/dfl/[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}\.dflbkp$ ]]; }
valid_manifest(){ [[ "$1" =~ ^backups/dfl/manifests/[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}\.dflbkp$ ]]; }
install_mode(){
  preflight
  for p in "$ROOT" "$SERVICE" "$TIMER"; do
    [[ ! -e "$p" && ! -L "$p" ]] || die "instalacao existente preservada: $p"
  done
  guard 1048576
  systemd-analyze calendar '*-*-* 08:00:00 America/Sao_Paulo' >/dev/null
  stage=""
  work=""
  trap '[[ -z "$stage" ]] || rm -rf -- "$stage"; [[ -z "$work" ]] || rm -rf -- "$work"' EXIT
  stage="$(mktemp -d /opt/.dfl-private-backup-r4.XXXXXXXX)"
  work="$(mktemp -d /dev/shm/dfl-catalog.XXXXXXXX)"
  for f in dfl-private-backup-envelope.cjs dfl-private-backup-r2.cjs; do
    curl -fsS --proto '=https' --max-time 60 "$BASE/$f" -o "$stage/$f"
  done
  # Verify exact Git object identities before extending the manifest namespace.
  node - "$stage" <<'NODE'
const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const dir=process.argv[2];
for(const [name,expected] of Object.entries({
  'dfl-private-backup-envelope.cjs':'214e1aeb1099e50387acd035b63ae6a114cabb88',
  'dfl-private-backup-r2.cjs':'194a2079b0fc5ed172d1e0096d44e9caf7478d3c'
})){
  const b=fs.readFileSync(path.join(dir,name));
  const got=crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
  if(got!==expected)throw Error('PINNED_BLOB_MISMATCH');
}
const file=path.join(dir,'dfl-private-backup-r2.cjs');
let s=fs.readFileSync(file,'utf8');
const keyLine=/^const KEY=.*;$/gm;
if((s.match(keyLine)||[]).length!==1||s.split('key=PREFIX+stamp+').length!==2)throw Error('PATCH_ANCHOR_MISMATCH');
s=s.replace(keyLine,()=>String.raw`const KEY=/^backups\/dfl\/(?:manifests\/)?[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}\.dflbkp$/;`)
   .replace('key=PREFIX+stamp+', 'key=(env.DFL_BACKUP_OBJECT_KIND==="manifest"?PREFIX+"manifests/":PREFIX)+stamp+');
fs.writeFileSync(file,s,{mode:0o600});
NODE
  node --check "$stage/dfl-private-backup-r2.cjs"
  node - "$stage" <<'NODE'
const assert=require('node:assert/strict'),path=require('node:path');
const {upload,restore}=require(path.join(process.argv[2],'dfl-private-backup-r2.cjs'));
const env={DFL_PRIVATE_R2_ENDPOINT:'https://'+'a'.repeat(32)+'.r2.cloudflarestorage.com',DFL_PRIVATE_R2_ACCESS_KEY_ID:'b'.repeat(32),DFL_PRIVATE_R2_SECRET_ACCESS_KEY:'c'.repeat(64),DFL_PRIVATE_R2_BUCKET:'dfl-backup'};
const key=Buffer.alloc(32,42),plain=Buffer.from('DFL synthetic catalog test'),store=new Map();
const transport=async(url,opt)=>{
  if(opt.method==='PUT'){
    assert.equal(opt.headers['if-none-match'],'*');
    const encrypted=Buffer.from(opt.body);
    assert(!encrypted.includes(plain));store.set(url,encrypted);
    return new Response(null,{status:200});
  }
  assert.equal(opt.method,'GET');assert(store.has(url));
  return new Response(store.get(url),{status:200});
};
(async()=>{
  for(const kind of ['data','manifest']){
    const e={...env,DFL_BACKUP_OBJECT_KIND:kind};
    const result=await upload(plain,key,e,transport);
    assert.equal(result.key.startsWith('backups/dfl/manifests/'),kind==='manifest');
    assert.deepEqual(await restore(result.key,key,e,transport),plain);
  }
  assert.equal(store.size,2);
  console.log('DFL_MANIFEST_NAMESPACE_MOCK_OK');
})().catch(e=>{console.error(e.message);process.exitCode=1});
NODE
  install -m 700 "$0" "$stage/backup.sh"
  bash -n "$stage/backup.sh"
  # Real migration of only the existing small encrypted manifest. No new DB dump.
  load_conf
  node "$stage/dfl-private-backup-r2.cjs" restore "$LEGACY" "$work/manifest.tsv"
  grep -qx '# DFL_BACKUP_CHUNKED_V1' "$work/manifest.tsv"
  grep -qx '# COMPLETE 2' "$work/manifest.tsv"
  local result object
  if [[ -f "$INDEX/catalog-r4-initial.txt" && ! -L "$INDEX/catalog-r4-initial.txt" ]]; then
    object="$(cat "$INDEX/catalog-r4-initial.txt")"
  else
    result="$(DFL_BACKUP_OBJECT_KIND=manifest node "$stage/dfl-private-backup-r2.cjs" upload "$work/manifest.tsv")"
    object="$(printf '%s\n' "$result" | object_from)"
  fi
  valid_manifest "$object" || die "catalogo invalido"
  node "$stage/dfl-private-backup-r2.cjs" restore "$object" "$work/restored.tsv"
  cmp "$work/manifest.tsv" "$work/restored.tsv"
  echo "DFL_REMOTE_MANIFEST_OK $object"
  install -d -m 700 "$INDEX"
  if [[ ! -e "$INDEX/catalog-r4-initial.txt" && ! -L "$INDEX/catalog-r4-initial.txt" ]]; then
    (set -o noclobber; printf '%s\n' "$object" > "$INDEX/catalog-r4-initial.txt")
  fi
  cat > "$stage/dfl-private-backup.service" <<'UNIT'
[Unit]
Description=DFL private encrypted backup R4
After=docker.service network-online.target
Wants=network-online.target
Requires=docker.service

[Service]
Type=oneshot
User=root
ExecStart=/opt/dfl-private-backup-r4/backup.sh run
UMask=0077
Nice=15
IOSchedulingClass=idle
CPUQuota=35%
MemoryMax=512M
MemorySwapMax=0
TimeoutStartSec=2h
NoNewPrivileges=true
UNIT
  cat > "$stage/dfl-private-backup.timer" <<'UNIT'
[Unit]
Description=DFL daily private backup at 08:00 Brasilia

[Timer]
OnCalendar=*-*-* 08:00:00 America/Sao_Paulo
AccuracySec=1min
Persistent=true
Unit=dfl-private-backup.service

[Install]
WantedBy=timers.target
UNIT
  # Publish only new local files. Roll back local units on verification failure.
  mv -T "$stage" "$ROOT"
  if ! (set -o noclobber; cat "$ROOT/dfl-private-backup.service" > "$SERVICE"; cat "$ROOT/dfl-private-backup.timer" > "$TIMER"); then
    die "falha ao instalar units; inspecione arquivos locais"
  fi
  chmod 644 "$SERVICE" "$TIMER"
  if ! systemd-analyze verify "$SERVICE" "$TIMER" || ! systemctl daemon-reload; then
    rm -f -- "$SERVICE" "$TIMER"
    rm -rf -- "$ROOT"
    systemctl daemon-reload || true
    die "units rejeitadas; catalogo remoto preservado"
  fi
  rm -rf -- "$work"
  trap - EXIT
  echo "DFL_BACKUP_AUTOMATION_INSTALLED"
  echo "Timer ainda desativado; aguarda teste do servico."
}
run_mode(){
  preflight
  exec 9>/run/lock/dfl-private-backup-r4.lock
  flock -n 9 || die "backup ja em execucao"
  guard 1048576
  load_conf
  WORK="$(mktemp -d /dev/shm/dfl-backup-auto.XXXXXXXX)"
  trap 'rm -rf -- "$WORK"' EXIT
  trap 'exit 130' INT TERM
  cd "$WORK"
  CLI="$ROOT/dfl-private-backup-r2.cjs"
  MANIFEST="$WORK/manifest.tsv"
  RUN="$(date -u +%Y%m%dT%H%M%SZ)-$(openssl rand -hex 4)"
  docker exec "$PG" sh -c '
    exec psql -X -At -v ON_ERROR_STOP=1 -U "${POSTGRES_USER:-postgres}" -d postgres \
    -c "SELECT datname FROM pg_database WHERE NOT datistemplate AND datallowconn ORDER BY datname"
  ' > databases.txt
  cmp databases.txt <(printf 'evolution\npostgres\n') || die "inventario de bancos mudou; revisar escopo"
  printf '# DFL_BACKUP_CHUNKED_V1\n# RUN %s\n' "$RUN" > "$MANIFEST"
  upload_stream(){
    local stream="$1" index=0 part="$WORK/part.bin" size hash object result
    while true; do
      guard 786432
      dd bs=1M count=16 iflag=fullblock status=none of="$part"
      size="$(stat -c %s "$part")"
      [[ "$size" -gt 0 ]] || { rm -f "$part"; break; }
      hash="$(sha "$part")"
      result="$(node "$CLI" upload "$part" </dev/null)"
      object="$(printf '%s\n' "$result" | object_from)"
      valid_data "$object" || die "objeto invalido"
      printf 'data\t%s\t%s\t%s\t%s\t%s\n' "$stream" "$index" "$size" "$hash" "$object" >> "$MANIFEST"
      echo "BLOCO_VERIFICADO $stream $index $size" >&2
      rm -f "$part"
      index=$((index+1))
    done
    [[ "$index" -gt 0 ]]
  }
  restore_stream(){
    local stream="$1" kind name index size hash object expected=0 part="$WORK/restore.bin"
    while IFS=$'\t' read -r kind name index size hash object; do
      [[ "$kind" == data && "$name" == "$stream" ]] || continue
      guard 786432
      [[ "$index" == "$expected" ]]
      valid_data "$object"
      node "$CLI" restore "$object" "$part" </dev/null >&2
      [[ "$(stat -c %s "$part")" == "$size" && "$(sha "$part")" == "$hash" ]]
      cat "$part"
      rm -f "$part"
      expected=$((expected+1))
    done < "$MANIFEST"
    [[ "$expected" -gt 0 ]]
  }
  echo "DFL_DAILY_BACKUP_START $RUN"
  mkdir -p snapshot/systemd snapshot/docker
  tar -czf snapshot/dfl-config.tar.gz -C /opt dfl
  for unit in dfl-integration-worker dfl-integration-workers dfl-messaging-bridge dfl-messaging-worker; do
    for type in service timer; do
      systemctl cat "$unit.$type" > "snapshot/systemd/$unit.$type.txt"
    done
  done
  for c in dfl-evolution-v2 dfl-evolution-postgres dfl-evolution-redis; do
    docker inspect "$c" > "snapshot/docker/$c.json"
  done
  date -u +'%Y-%m-%dT%H:%M:%SZ' > snapshot/created-at.txt
  tar -czf - snapshot | upload_stream config.tar.gz
  restore_stream config.tar.gz | tar -tzf - >/dev/null
  rm -rf snapshot
  docker exec "$PG" sh -c '
    exec nice -n 10 pg_dumpall -U "${POSTGRES_USER:-postgres}" --globals-only
  ' | upload_stream globals.sql
  restore_stream globals.sql >/dev/null
  for db in evolution postgres; do
    docker exec "$PG" sh -c '
      exec nice -n 10 pg_dump -U "${POSTGRES_USER:-postgres}" -d "$1" --format=custom --compress=6
    ' sh "$db" | upload_stream "db-$db.dump"
    restore_stream "db-$db.dump" | docker exec -i "$PG" nice -n 10 pg_restore --file=/dev/null
    echo "BANCO_VALIDADO $db"
  done
  printf '# COMPLETE 2\n' >> "$MANIFEST"
  guard 786432
  RESULT="$(DFL_BACKUP_OBJECT_KIND=manifest node "$CLI" upload "$MANIFEST")"
  OBJECT="$(printf '%s\n' "$RESULT" | object_from)"
  valid_manifest "$OBJECT" || die "manifesto invalido"
  node "$CLI" restore "$OBJECT" "$WORK/final.tsv"
  cmp "$MANIFEST" "$WORK/final.tsv"
  install -d -m 700 "$INDEX"
  (set -o noclobber; printf '%s\n' "$OBJECT" > "$INDEX/$RUN.txt")
  BLOCKS="$(awk -F '\t' '$1=="data"{n++} END{print n+0}' "$MANIFEST")"
  BYTES="$(awk -F '\t' '$1=="data"{n+=$4} END{printf "%.0f",n}' "$MANIFEST")"
  echo "DFL_DAILY_BACKUP_OK blocks=$BLOCKS bytes=$BYTES manifest=$OBJECT"
}
case "${1:-}" in
  install) install_mode;;
  run) run_mode;;
  *) die "uso: backup.sh install|run";;
esac
