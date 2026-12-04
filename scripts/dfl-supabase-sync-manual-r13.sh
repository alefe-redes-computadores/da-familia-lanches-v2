#!/usr/bin/env bash
# Manual scoped export. No durable database password or new grants.
set +x
set -euo pipefail
umask 077
ROOT=/opt/dfl-private-backup-r4
CONF=/etc/dfl-backup/credentials.env
CERT=/etc/dfl-backup/supabase-ca.crt
IMAGE=postgres@sha256:1eff563f6c868b9b433566e9f3cf6e5c79fbd3b95bf70ec7277d376cdbfc50d7
HOST=aws-1-us-west-2.pooler.supabase.com
USER=postgres.bwggczkzsqcdeayyysmx
BASE=https://raw.githubusercontent.com/alefe-redes-computadores/da-familia-lanches-v2
OLD=037f5b99404d75c23d35f1c15d4aad5f2654c5106efb408f15d33ea3ead349ad
NEW=186db756e581f102335f8a75ee28b76afefd36d2c9c00a50b2ccfbc33ee85998
die(){ echo "DFL_R13_MANUAL_BLOCKED $*" >&2; exit 1; }
hash(){ printf '%s  %s\n' "$1" "$2" | sha256sum -c -; }
[[ $EUID == 0 && -d "$ROOT" && ! -L "$ROOT" ]] || die environment
for f in "$CONF" "$CERT"; do
 [[ -f "$f" && ! -L "$f" && "$(stat -c %u:%a "$f")" == 0:600 ]] || die credential_permissions
done
[[ "$(openssl x509 -in "$CERT" -noout -fingerprint -sha256 | cut -d= -f2 | tr -d ':')" == 807025AD50D4ED219D2C9C7D299C004F824EB00CF7F65AFEF607D07B72E6CAFA ]] || die certificate
[[ "$(awk '/^MemAvailable:/{print $2}' /proc/meminfo)" -ge 786432 ]] || die memory
[[ "$(df -Pk /dev/shm | awk 'NR==2{print $4}')" -ge 262144 ]] || die tmpfs
WORK="$(mktemp -d /dev/shm/dfl-sync-r13.XXXXXXXX)"
STAGE="$(mktemp -d "$ROOT/.r13-stage.XXXXXXXX")"
trap 'rm -rf -- "$WORK" "$STAGE"' EXIT
trap 'exit 130' INT TERM
exec 9>/run/lock/dfl-private-backup-r4.lock
flock -n 9 || die backup_lock
curl -fsSL --proto '=https' --max-time 60 "$BASE/ea387157f5a712d040f64b196c4320ecd113ba98/scripts/dfl-retention-audit-r13.cjs" -o "$STAGE/audit.cjs"
hash "$NEW" "$STAGE/audit.cjs"
node --check "$STAGE/audit.cjs"
node "$STAGE/audit.cjs" --self-test
curl -fsSL --proto '=https' --max-time 60 "$BASE/4284f49282e8f89d9913330f143a8667196654ff/scripts/dfl-retention-automation-r11.sh" -o "$STAGE/base.sh"
hash 9bddc0c8c5691d2468523af470fbc1544719a5046bcbdbf8cc65afa29ce72f36 "$STAGE/base.sh"
node - "$STAGE" "$ROOT" "$OLD" "$NEW" <<'NODE'
const fs=require('fs'),a=require('assert/strict'),crypto=require('crypto');
const [stage,root,old,newHash]=process.argv.slice(2);
const s=fs.readFileSync(stage+'/base.sh','utf8'),p='["postgres","vault","redis"]';
a.equal(s.split(p).length,2);
const expected=s.replace(p,'["postgres","vault","redis","firestore"]');
const updated=expected.replace(old,newHash).replace('ed3f5147571dfa94b633c48b5590a312a7f0e323/scripts/dfl-retention-audit-r11.cjs','ea387157f5a712d040f64b196c4320ecd113ba98/scripts/dfl-retention-audit-r13.cjs');
const live=fs.readFileSync(root+'/retention-audit.sh','utf8'),actual=crypto.createHash('sha256').update(fs.readFileSync(root+'/retention-audit.cjs')).digest('hex');
a((live===expected&&actual===old)||(live===updated&&actual===newHash),'auditor anchor mismatch');
fs.writeFileSync(stage+'/wrapper.sh',updated,{mode:0o700,flag:'wx'});
NODE
bash -n "$STAGE/wrapper.sh"
echo "=== SENHA ADMINISTRATIVA ATUAL (NAO A NOVA) ==="
IFS= read -r -s -p "Senha PostgreSQL: " P </dev/tty
echo
[[ -n "$P" ]] || die empty_password
P="${P//\\/\\\\}"
P="${P//:/\\:}"
printf '%s:5432:postgres:%s:%s\n' "$HOST" "$USER" "$P" >"$WORK/pgpass"
unset P
client(){
 local entry="$1";shift
 docker run --rm --pull never --memory 256m --cpus 0.35 --read-only --cap-drop ALL --security-opt no-new-privileges \
  -e PGPASSFILE=/work/pgpass -e PGSSLMODE=verify-full -e PGSSLROOTCERT=/ca.crt \
  -e PGHOST="$HOST" -e PGPORT=5432 -e PGDATABASE=postgres -e PGUSER="$USER" \
  -e PGCONNECT_TIMEOUT=15 -e 'PGOPTIONS=-c default_transaction_read_only=on -c statement_timeout=120000' \
  -v "$WORK:/work" -v "$CERT:/ca.crt:ro" --entrypoint "$entry" "$IMAGE" "$@"
}
echo "=== EXPORTACAO RESTRITA ==="
client pg_dump -w -Fc --strict-names --lock-wait-timeout=5000 \
 --table=public.dfl_messaging_outbox \
 --table=public.dfl_messaging_semantic_fence_v1 \
 --table=public.dfl_tracking_provider_attempts_v1 \
 --file=/work/sync.dump
client psql -X -w -A -t -v ON_ERROR_STOP=1 -o /work/functions.json -c "
SELECT coalesce(json_agg(json_build_object('name',p.proname,'arguments',pg_get_function_identity_arguments(p.oid),'definition',pg_get_functiondef(p.oid),'owner',pg_get_userbyid(p.proowner),'acl',p.proacl::text) ORDER BY p.proname,p.oid),'[]'::json)
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN ('dfl_bot_available_stages_v1','dfl_bot_begin_send_v1','dfl_bot_reserve_send_v1','dfl_bot_settle_send_v1','dfl_bot_settle_tracking_v1');"
rm -- "$WORK/pgpass"
docker run --rm --pull never --network none --memory 128m --cpus 0.25 --read-only --cap-drop ALL --security-opt no-new-privileges -v "$WORK:/work" --entrypoint pg_restore "$IMAGE" -l /work/sync.dump > "$WORK/toc.txt"
node - "$WORK" <<'NODE'
const fs=require('fs'),a=require('assert/strict'),p=process.argv[2];
const toc=fs.readFileSync(p+'/toc.txt','utf8'),names=[...toc.matchAll(/^\d+;\s+\d+\s+\d+\s+TABLE DATA public ([a-z0-9_]+) /gm)].map(m=>m[1]).sort();
a.deepEqual(names,['dfl_messaging_outbox','dfl_messaging_semantic_fence_v1','dfl_tracking_provider_attempts_v1']);
const f=JSON.parse(fs.readFileSync(p+'/functions.json','utf8'));
a.equal(f.length,6);
a.deepEqual(f.map(x=>x.name).sort(),['dfl_bot_available_stages_v1','dfl_bot_begin_send_v1','dfl_bot_reserve_send_v1','dfl_bot_reserve_send_v1','dfl_bot_settle_send_v1','dfl_bot_settle_tracking_v1']);
a(f.every(x=>typeof x.definition==='string'&&x.definition.startsWith('CREATE OR REPLACE FUNCTION ')));
console.log('DFL_R13_SCOPE_OK tables=3 functions=6');
NODE
printf 'DFL_SYNC_BACKUP_V1\nproject=bwggczkzsqcdeayyysmx\nscope=site-entregas-sync\ncreated_utc=%s\nfunctions_snapshot=separate_read_only_query\n' "$(date -u +%FT%TZ)" >"$WORK/scope.txt"
tar -C "$WORK" -czf "$WORK/sync.tar.gz" sync.dump functions.json toc.txt scope.txt
[[ "$(stat -c %s "$WORK/sync.tar.gz")" -le 33554432 ]] || die archive_size
if ! cmp -s "$STAGE/audit.cjs" "$ROOT/retention-audit.cjs"; then
 ROLL="$(mktemp -d "$ROOT/rollback-r13.XXXXXXXX")"
 cp -p "$ROOT/retention-audit.cjs" "$ROOT/retention-audit.sh" "$ROLL/"
 chmod 600 "$STAGE/audit.cjs"
 if ! { mv -T "$STAGE/audit.cjs" "$ROOT/retention-audit.cjs" && mv -T "$STAGE/wrapper.sh" "$ROOT/retention-audit.sh" && node "$ROOT/retention-audit.cjs" --self-test; }; then
  cp -p "$ROLL/retention-audit.cjs" "$ROLL/retention-audit.sh" "$ROOT/"
  die auditor_rollback
 fi
fi
set -a
source "$CONF"
set +a
node - "$WORK/sync.tar.gz" <<'NODE'
const fs=require('fs'),a=require('assert/strict'),crypto=require('crypto');
const root='/opt/dfl-private-backup-r4/',core=require(root+'dfl-private-backup-r2.cjs'),env=require(root+'dfl-private-backup-envelope.cjs');
(async()=>{
 const key=env.keyFromEnv(),b=fs.readFileSync(process.argv[2]);
 try{
  a(b.length>0&&b.length<=33554432);
  const o=await core.upload(b,key,{...process.env,DFL_BACKUP_OBJECT_KIND:'data'});
  a(/^backups\/dfl\/\d{8}T\d{6}Z-[a-f0-9]{64}\.dflbkp$/.test(o.key));
  const r=await core.restore(o.key,key);try{a(r.equals(b));}finally{r.fill(0);}
  const m=Buffer.from(['# DFL_SUPABASE_SYNC_BACKUP_V1','# PROJECT bwggczkzsqcdeayyysmx',['data','sync.tar.gz',0,b.length,crypto.createHash('sha256').update(b).digest('hex'),o.key].join('\t'),'# COMPLETE',''].join('\n'));
  const mo=await core.upload(m,key,{...process.env,DFL_BACKUP_OBJECT_KIND:'manifest'});
  a(/^backups\/dfl\/manifests\/\d{8}T\d{6}Z-[a-f0-9]{64}\.dflbkp$/.test(mo.key));
  const mr=await core.restore(mo.key,key);try{a(mr.equals(m));}finally{mr.fill(0);}
  console.log('DFL_SUPABASE_SYNC_REMOTE_OK tables=3 functions=6 bytes='+b.length+' manifest='+mo.key);
 }finally{key.fill(0);b.fill(0);}
})().catch(()=>{console.error('DFL_R13_STORAGE_BLOCKED');process.exitCode=1;});
NODE
flock -u 9
systemctl start dfl-retention-audit.service
systemctl start dfl-backup-health.service
grep -qx DFL_HEALTH_OK /var/lib/dfl-backup-health/latest.tsv
echo DFL_R13_MANUAL_BACKUP_OK
