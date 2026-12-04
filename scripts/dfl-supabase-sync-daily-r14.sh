#!/usr/bin/env bash
# R14: authenticated export -> R13 schema lab -> verified fresh pg_dump -> encrypted R2.
set +x
set -euo pipefail
umask 077
ROOT=/opt/dfl-private-backup-r4
IMAGE=postgres@sha256:1eff563f6c868b9b433566e9f3cf6e5c79fbd3b95bf70ec7277d376cdbfc50d7
MANIFEST=backups/dfl/manifests/20261204T021547Z-cabc02ec79a525d71483e143a2c661d92ea4e81d056caa326f9a2888bffb357b.dflbkp
die(){ echo "DFL_R14_BACKUP_BLOCKED stage=$*" >&2; exit 1; }
MODE="$1"
[[ "$MODE" == preflight || "$MODE" == run ]] || die mode
ASSETS="$(cd -- "$(dirname -- "$0")" && pwd)"
SQL="$ASSETS/dfl-sync-export-r14.sql"
TOKEN=/etc/dfl-backup/supabase-sync-export.token
EXPECTED_SCHEMA=1b92af05edfdbbf448376c5ea9567beafaf9dbafb8255f38c4ff4c102dbf6daa
printf '%s  %s\n' 4e29eaf6a7a2827bede3f0eb1f1f2f24141658e9d818f99add01d6497e582837 "$SQL" | sha256sum -c -
[[ -f "$SQL" && ! -L "$SQL" ]] || die sql_asset
[[ "$(stat -c %u:%a /etc/dfl-backup/credentials.env)" == 0:600 && ! -L /etc/dfl-backup/credentials.env ]] || die r2_credentials
[[ $EUID == 0 ]] || die root
[[ "$(awk '/^MemAvailable:/{print $2}' /proc/meminfo)" -ge 1048576 ]] || die memory
[[ "$(df -Pk /dev/shm | awk 'NR==2{print $4}')" -ge 262144 ]] || die tmpfs
WORK="$(mktemp -d /dev/shm/dfl-r14.XXXXXXXX)"
LAB="dfl-r14-$(date +%s)-$$"
CID=""
cleanup(){ rc=$?; trap - EXIT; if [[ -n "$CID" ]]; then docker rm -fv "$CID" >/dev/null 2>&1 || echo DFL_R13_LAB_CLEANUP_REQUIRED >&2; fi; rm -rf -- "$WORK"; exit "$rc"; }
trap cleanup EXIT
trap 'exit 130' INT TERM
exec 9>/run/lock/dfl-private-backup-r4.lock
flock -n 9 || die backup_lock
echo "[1/5] Recuperacao autenticada do R2"
(
set -a
source /etc/dfl-backup/credentials.env
set +a
node - "$MANIFEST" "$WORK" <<'NODE'
const fs=require('fs'),a=require('assert/strict'),crypto=require('crypto');
const root='/opt/dfl-private-backup-r4/',core=require(root+'dfl-private-backup-r2.cjs'),env=require(root+'dfl-private-backup-envelope.cjs');
(async()=>{
 const [m,work]=process.argv.slice(2),key=env.keyFromEnv();
 try{
  const b=await core.restore(m,key);let lines;
  try{lines=b.toString('utf8').split('\n');}finally{b.fill(0);}
  a.equal(lines.length,5);a.equal(lines[0],'# DFL_SUPABASE_SYNC_BACKUP_V1');a.equal(lines[1],'# PROJECT bwggczkzsqcdeayyysmx');a.equal(lines[3],'# COMPLETE');a.equal(lines[4],'');
  const f=lines[2].split('\t');a.equal(f.length,6);a.equal(f[0],'data');a.equal(f[1],'sync.tar.gz');a.equal(f[2],'0');a(/^[1-9][0-9]*$/.test(f[3]));a(Number(f[3])<=33554432);a(/^[a-f0-9]{64}$/.test(f[4]));a(/^backups\/dfl\/\d{8}T\d{6}Z-[a-f0-9]{64}\.dflbkp$/.test(f[5]));
  const data=await core.restore(f[5],key);
  try{a.equal(data.length,Number(f[3]));a.equal(crypto.createHash('sha256').update(data).digest('hex'),f[4]);fs.writeFileSync(work+'/sync.tar.gz',data,{mode:0o600,flag:'wx'});}finally{data.fill(0);}
  console.log('DFL_R13_ARCHIVE_INTEGRITY_OK');
 }finally{key.fill(0);}
})().catch(()=>{console.error('DFL_R13_ARCHIVE_BLOCKED');process.exitCode=1;});
NODE
)
printf '%s\n' functions.json scope.txt sync.dump toc.txt >"$WORK/expected"
tar -tzf "$WORK/sync.tar.gz" | LC_ALL=C sort >"$WORK/actual"
cmp "$WORK/expected" "$WORK/actual"
tar --no-same-owner --no-same-permissions -xzf "$WORK/sync.tar.gz" -C "$WORK"
if [[ "$MODE" == run ]]; then
  echo "[R14] Exportacao autenticada e teste de acesso"
  [[ -f "$TOKEN" && ! -L "$TOKEN" && "$(stat -c %u:%a "$TOKEN")" == 0:600 ]] || die token_permissions
  node --max-old-space-size=128 - "$TOKEN" "$WORK" "$EXPECTED_SCHEMA" <<'NODE'
const fs=require('fs'),a=require('assert/strict'),crypto=require('crypto');
const [tokenFile,work,schema]=process.argv.slice(2);
const names=['dfl_messaging_outbox','dfl_messaging_semantic_fence_v1','dfl_tracking_provider_attempts_v1'];
const url='https://bwggczkzsqcdeayyysmx.supabase.co/functions/v1/dfl-sync-backup-r14';
const max=8388608;
async function bounded(res){
 const len=Number(res.headers.get('content-length')||0);a(len<=max&&res.body);
 const reader=res.body.getReader();let size=0;const parts=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;a(size<=max);parts.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
 return Buffer.concat(parts,size);
}
async function request(token){return fetch(url,{method:'GET',headers:token?{authorization:'Bearer '+token,accept:'application/json'}:{accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(90000)});}
(async()=>{
 a.notEqual(process.env.NODE_TLS_REJECT_UNAUTHORIZED,'0');
 const token=fs.readFileSync(tokenFile,'utf8').trim();a(/^[a-f0-9]{64}$/.test(token));
 for(const bad of ['',crypto.randomBytes(32).toString('hex')]){
  const r=await request(bad);await r.body?.cancel().catch(()=>{});a.equal(r.status,401);
 }
 const res=await request(token);
 if(res.status!==200){console.error('DFL_R14_ENDPOINT_HTTP_STATUS='+res.status);await res.body?.cancel().catch(()=>{});throw Error();}
 a.match(res.headers.get('cache-control')||'',/no-store/);
 const raw=await bounded(res);
 try{
  const s=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
  a.equal(s.format,'DFL_SYNC_SNAPSHOT_R14');a.equal(s.project,'bwggczkzsqcdeayyysmx');
  a.equal(s.schema_sha256,schema);a.equal(s.schema.tables.length,3);a.equal(s.schema.functions.length,6);
  a.deepEqual(s.schema.tables.map(t=>t.name).sort(),names);
  a.deepEqual(Object.keys(s.data).sort(),names);
  a(Array.isArray(s.counts)&&s.counts.length===3&&s.counts.every(n=>Number.isSafeInteger(n)&&n>=0));
  a(Array.isArray(s.hashes)&&s.hashes.length===3&&s.hashes.every(h=>/^[a-f0-9]{64}$/.test(h)));
  for(let i=0;i<3;i++)a(Array.isArray(s.data[names[i]])&&s.data[names[i]].length===s.counts[i]);
  const age=Date.now()-Date.parse(s.captured_at);a(Number.isFinite(age)&&age>=-60000&&age<=600000);
  fs.writeFileSync(work+'/snapshot.json',raw,{mode:0o600,flag:'wx'});
  fs.writeFileSync(work+'/snapshot-meta.json',JSON.stringify({schema_sha256:s.schema_sha256,counts:s.counts,hashes:s.hashes}),{mode:0o600,flag:'wx'});
  console.log('DFL_R14_ENDPOINT_AUTH_OK counts='+s.counts.join(','));
 }finally{raw.fill(0);}
})().catch(()=>{console.error('DFL_R14_ENDPOINT_OR_SNAPSHOT_BLOCKED');process.exitCode=1;});
NODE
fi
echo "[2/5] Inicializacao explicita do laboratorio"
CID="$(docker run -d --name "$LAB" --network none --pull never \
 --user postgres --memory 512m --cpus 0.50 --read-only --cap-drop ALL \
 --security-opt no-new-privileges --log-driver local --log-opt max-size=1m --log-opt max-file=1 --log-opt compress=false \
 --tmpfs /var/lib/postgresql/data:rw,size=256m,mode=1777 \
 --tmpfs /tmp:rw,size=32m,mode=1777 \
 --entrypoint /bin/sh "$IMAGE" -ec '
 export LC_ALL=C
 initdb -D /var/lib/postgresql/data/lab --auth=trust --no-locale --encoding=UTF8 --no-sync
 exec postgres -D /var/lib/postgresql/data/lab \
  -c listen_addresses= -c unix_socket_directories=/tmp \
  -c shared_buffers=32MB -c max_connections=10 \
  -c fsync=off -c synchronous_commit=off \
  -c log_statement=none -c log_min_error_statement=panic \
  -c log_error_verbosity=terse
 ')"
[[ "$(docker inspect "$CID" --format '{{.HostConfig.NetworkMode}}')" == none ]] || die network
lab_sql(){ docker exec -i -u postgres "$CID" psql -X -w -h /tmp -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"; }
READY=0
for i in $(seq 1 120); do
 if [[ "$(docker inspect "$CID" --format '{{.State.Running}}')" != true ]]; then break; fi
 if [[ "$(lab_sql -Atc 'SELECT 1' 2>/dev/null || true)" == 1 ]]; then READY=1;break;fi
 sleep 2
done
if [[ "$READY" != 1 ]]; then
 docker inspect "$CID" --format 'state={{.State.Status}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}} error={{.State.Error}}' || true
 docker logs --tail 40 "$CID" 2>&1 || true
 die startup
fi
echo DFL_R13_LAB_READY_OK
lab_sql -c "CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;" >/dev/null
echo "[3/5] Restauracao das tabelas"
if ! docker exec -i -u postgres "$CID" pg_restore -w -h /tmp -U postgres -d postgres --exit-on-error --single-transaction --no-owner <"$WORK/sync.dump" >"$WORK/restore.log" 2>&1; then
 node - "$WORK/restore.log" <<'NODE'
const s=require('fs').readFileSync(process.argv[2],'utf8');
const cats=[['missing_role',/role .* does not exist/i],['missing_relation',/relation .* does not exist/i],['missing_function',/function .* does not exist/i],['missing_schema',/schema .* does not exist/i],['permission',/permission denied/i],['space',/no space left/i],['constraint',/constraint|duplicate key/i],['connection',/connection .* failed|server closed the connection/i]];
console.log('DFL_R13_RESTORE_ERROR_CLASS '+(cats.find(x=>x[1].test(s))?.[0]||'other'));
NODE
 die table_restore
fi
echo DFL_R13_TABLE_RESTORE_OK
echo "[4/5] Restauracao das funcoes"
node - "$WORK" <<'NODE'
const fs=require('fs'),a=require('assert/strict'),p=process.argv[2],f=JSON.parse(fs.readFileSync(p+'/functions.json','utf8'));
a.deepEqual(f.map(x=>x.name).sort(),['dfl_bot_available_stages_v1','dfl_bot_begin_send_v1','dfl_bot_reserve_send_v1','dfl_bot_reserve_send_v1','dfl_bot_settle_send_v1','dfl_bot_settle_tracking_v1']);
const sql=['BEGIN;'];
for(const x of f){
 a.equal(x.owner,'postgres');a.equal(x.acl,'{postgres=X/postgres,service_role=X/postgres}');a(x.definition.startsWith('CREATE OR REPLACE FUNCTION '));
 sql.push(x.definition+';','REVOKE ALL ON FUNCTION public.'+x.name+'('+x.arguments+') FROM PUBLIC;','GRANT EXECUTE ON FUNCTION public.'+x.name+'('+x.arguments+') TO service_role;');
}
sql.push('COMMIT;');fs.writeFileSync(p+'/functions.sql',sql.join('\n'),{mode:0o600,flag:'wx'});
NODE
if ! lab_sql <"$WORK/functions.sql" >"$WORK/functions.log" 2>&1; then die function_restore;fi
echo DFL_R13_FUNCTION_RESTORE_OK

echo "[R14] Certificando esquema base recuperado"
if ! lab_sql <"$SQL" >"$WORK/export-function.log" 2>&1; then die lab_export_function; fi
lab_sql -Atc "WITH s AS MATERIALIZED (SELECT public.dfl_sync_backup_export_r14()::jsonb j) SELECT j->>'schema_sha256' FROM s;" >"$WORK/baseline-hash"
BASELINE="$(cat "$WORK/baseline-hash")"
if [[ "$BASELINE" != "$EXPECTED_SCHEMA" ]]; then
 echo "DFL_R14_BASELINE_SCHEMA_MISMATCH lab=$BASELINE expected=$EXPECTED_SCHEMA"
 # Only schema descriptor hashes; never emit table data or function source.
 lab_sql -Atc "WITH s AS MATERIALIZED (SELECT public.dfl_sync_backup_export_r14()::jsonb j) SELECT 'table|'||(x->>'name')||'|'||encode(sha256(convert_to(x::text,'UTF8')),'hex') FROM s CROSS JOIN LATERAL jsonb_array_elements(j->'schema'->'tables') x UNION ALL SELECT 'function|'||(x->>'name')||'|'||encode(sha256(convert_to(x::text,'UTF8')),'hex') FROM s CROSS JOIN LATERAL jsonb_array_elements(j->'schema'->'functions') x;" || true
 die schema_mismatch
fi
echo "DFL_R14_BASELINE_SCHEMA_OK sha256=$BASELINE"
if [[ "$MODE" == preflight ]]; then
 node - "$TOKEN" <<'NODE'
const fs=require('fs'),a=require('assert/strict'),crypto=require('crypto'),p=process.argv[2];
try {
 const token=crypto.randomBytes(32).toString('hex')+'\n';
 fs.writeFileSync(p,token,{mode:0o600,flag:'wx'});
}catch(e){if(e.code!=='EEXIST')throw e;}
const st=fs.lstatSync(p);a(st.isFile()&&!st.isSymbolicLink()&&st.uid===0&&(st.mode&0o777)===0o600);
const token=fs.readFileSync(p,'utf8').trim();a(/^[a-f0-9]{64}$/.test(token));
console.log('DFL_R14_TOKEN_SHA256='+crypto.createHash('sha256').update(token,'utf8').digest('hex'));
NODE
 docker rm -fv "$CID" >/dev/null
 CID=""
 echo DFL_R14_PREFLIGHT_OK
 exit 0
fi
echo "[R14] Importando snapshot em laboratorio sem rede"
node --max-old-space-size=128 - "$WORK" <<'NODE'
const fs=require('fs'),p=process.argv[2];
// CSV quoting, not JSON.parse/stringify: preserve arbitrarily precise PostgreSQL JSON numbers.
const raw=fs.readFileSync(p+'/snapshot.json','utf8');
const head="BEGIN;\nCREATE TEMP TABLE dfl_r14_import(snapshot jsonb NOT NULL) ON COMMIT DROP;\nCOPY dfl_r14_import(snapshot) FROM STDIN WITH (FORMAT csv);\n";
const tail="\n\\.\n"+[
"TRUNCATE TABLE public.dfl_messaging_outbox, public.dfl_messaging_semantic_fence_v1, public.dfl_tracking_provider_attempts_v1;",
...['dfl_messaging_outbox','dfl_messaging_semantic_fence_v1','dfl_tracking_provider_attempts_v1'].map(n=>"INSERT INTO public."+n+" SELECT r.* FROM dfl_r14_import i CROSS JOIN LATERAL jsonb_populate_recordset(NULL::public."+n+",i.snapshot->'data'->'"+n+"') r;"),
"DO $check$ DECLARE expected jsonb; actual jsonb; BEGIN SELECT snapshot INTO STRICT expected FROM dfl_r14_import; actual := public.dfl_sync_backup_export_r14()::jsonb; IF actual->'data' IS DISTINCT FROM expected->'data' OR actual->'hashes' IS DISTINCT FROM expected->'hashes' OR actual->'counts' IS DISTINCT FROM expected->'counts' OR actual->>'schema_sha256' IS DISTINCT FROM expected->>'schema_sha256' THEN RAISE EXCEPTION 'snapshot mismatch'; END IF; END $check$;",
"COMMIT;",""
].join('\n');
fs.writeFileSync(p+'/import.sql',head+'"'+raw.replace(/"/g,'""')+'"'+tail,{mode:0o600,flag:'wx'});
NODE
if ! lab_sql <"$WORK/import.sql" >"$WORK/import.log" 2>&1; then die snapshot_import; fi
echo DFL_R14_EXACT_SNAPSHOT_MATCH_OK
rm -f -- "$WORK/import.sql" "$WORK/snapshot.json"
echo "[R14] Gerando dump PostgreSQL atualizado"
if ! docker exec -u postgres "$CID" pg_dump -w -h /tmp -U postgres -d postgres -Fc --strict-names \
 --table=public.dfl_messaging_outbox \
 --table=public.dfl_messaging_semantic_fence_v1 \
 --table=public.dfl_tracking_provider_attempts_v1 >"$WORK/fresh.dump" 2>"$WORK/dump.log"; then die new_dump; fi
docker exec -i -u postgres "$CID" pg_restore -l <"$WORK/fresh.dump" >"$WORK/fresh.toc"
node - "$WORK/fresh.toc" <<'NODE'
const fs=require('fs'),a=require('assert/strict');
const names=[...fs.readFileSync(process.argv[2],'utf8').matchAll(/^\d+;\s+\d+\s+\d+\s+TABLE DATA public ([a-z0-9_]+) /gm)].map(m=>m[1]).sort();
a.deepEqual(names,['dfl_messaging_outbox','dfl_messaging_semantic_fence_v1','dfl_tracking_provider_attempts_v1']);
NODE
echo "[R14] Restaurando novo dump em segundo banco isolado"
lab_sql -c 'CREATE DATABASE dfl_r14_verify TEMPLATE template0;' >/dev/null
verify_sql(){ docker exec -i -u postgres "$CID" psql -X -w -h /tmp -U postgres -d dfl_r14_verify -v ON_ERROR_STOP=1 "$@"; }
if ! docker exec -i -u postgres "$CID" pg_restore -w -h /tmp -U postgres -d dfl_r14_verify --exit-on-error --single-transaction --no-owner <"$WORK/fresh.dump" >"$WORK/verify-restore.log" 2>&1; then die second_restore; fi
if ! verify_sql <"$WORK/functions.sql" >"$WORK/verify-functions.log" 2>&1; then die second_functions; fi
if ! verify_sql <"$SQL" >"$WORK/verify-export-function.log" 2>&1; then die second_export_function; fi
verify_sql -Atc "WITH s AS MATERIALIZED (SELECT public.dfl_sync_backup_export_r14()::jsonb j) SELECT jsonb_build_object('schema_sha256',j->>'schema_sha256','counts',j->'counts','hashes',j->'hashes')::text FROM s;" >"$WORK/verified-meta.json"
node - "$WORK" <<'NODE'
const fs=require('fs'),a=require('assert/strict'),p=process.argv[2],m=JSON.parse(fs.readFileSync(p+'/snapshot-meta.json','utf8')),v=JSON.parse(fs.readFileSync(p+'/verified-meta.json','utf8'));
a.deepEqual(v,m);
fs.writeFileSync(p+'/scope.txt',['DFL_SYNC_BACKUP_V1','project=bwggczkzsqcdeayyysmx','scope=site-entregas-sync','source=r14-single-stable-snapshot','created_utc='+new Date().toISOString(),'schema_sha256='+m.schema_sha256,'counts='+m.counts.join(','),'hashes='+m.hashes.join(','),'restore=verified',''].join('\n'),{mode:0o600});
console.log('DFL_R14_NEW_DUMP_RESTORE_VERIFIED_OK counts='+m.counts.join(','));
NODE
docker rm -fv "$CID" >/dev/null
CID=""
mv -T "$WORK/fresh.dump" "$WORK/sync.dump"
mv -T "$WORK/fresh.toc" "$WORK/toc.txt"
tar -C "$WORK" -czf "$WORK/fresh.tar.gz" sync.dump functions.json toc.txt scope.txt
[[ "$(stat -c %s "$WORK/fresh.tar.gz")" -le 33554432 ]] || die archive_size
echo "[R14] Enviando backup criptografado ao R2"
(
set -a
source /etc/dfl-backup/credentials.env
set +a
node --max-old-space-size=128 - "$WORK" <<'NODE'
const fs=require('fs'),a=require('assert/strict'),crypto=require('crypto');
const root='/opt/dfl-private-backup-r4/',core=require(root+'dfl-private-backup-r2.cjs'),env=require(root+'dfl-private-backup-envelope.cjs'),w=process.argv[2];
(async()=>{
 const key=env.keyFromEnv(),b=fs.readFileSync(w+'/fresh.tar.gz');
 try{
  a(b.length>0&&b.length<=33554432);
  const o=await core.upload(b,key,{...process.env,DFL_BACKUP_OBJECT_KIND:'data'});
  a(/^backups\/dfl\/\d{8}T\d{6}Z-[a-f0-9]{64}\.dflbkp$/.test(o.key));
  const r=await core.restore(o.key,key);try{a(r.equals(b));}finally{r.fill(0);}
  const m=Buffer.from(['# DFL_SUPABASE_SYNC_BACKUP_V1','# PROJECT bwggczkzsqcdeayyysmx',['data','sync.tar.gz',0,b.length,crypto.createHash('sha256').update(b).digest('hex'),o.key].join('\t'),'# COMPLETE',''].join('\n'));
  const mo=await core.upload(m,key,{...process.env,DFL_BACKUP_OBJECT_KIND:'manifest'});
  a(/^backups\/dfl\/manifests\/\d{8}T\d{6}Z-[a-f0-9]{64}\.dflbkp$/.test(mo.key));
  const mr=await core.restore(mo.key,key);try{a(mr.equals(m));}finally{mr.fill(0);}
  const meta=JSON.parse(fs.readFileSync(w+'/verified-meta.json','utf8'));
  console.log('DFL_SUPABASE_SYNC_DAILY_OK tables=3 functions=6 records='+meta.counts.reduce((a,b)=>a+b,0)+' bytes='+b.length+' manifest='+mo.key);
 }finally{key.fill(0);b.fill(0);}
})().catch(()=>{console.error('DFL_R14_R2_BLOCKED');process.exitCode=1;});
NODE
)
