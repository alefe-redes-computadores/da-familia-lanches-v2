#!/usr/bin/env bash
# R13 isolated recovery: explicit initialization, startup-only diagnostics.
set +x
set -euo pipefail
umask 077
ROOT=/opt/dfl-private-backup-r4
IMAGE=postgres@sha256:1eff563f6c868b9b433566e9f3cf6e5c79fbd3b95bf70ec7277d376cdbfc50d7
MANIFEST=backups/dfl/manifests/20261204T021547Z-cabc02ec79a525d71483e143a2c661d92ea4e81d056caa326f9a2888bffb357b.dflbkp
die(){ echo "DFL_R13_RESTORE_BLOCKED stage=$*" >&2; exit 1; }
[[ $EUID == 0 ]] || die root
[[ "$(awk '/^MemAvailable:/{print $2}' /proc/meminfo)" -ge 1048576 ]] || die memory
[[ "$(df -Pk /dev/shm | awk 'NR==2{print $4}')" -ge 262144 ]] || die tmpfs
WORK="$(mktemp -d /dev/shm/dfl-r13-fix.XXXXXXXX)"
LAB="dfl-r13-fix-$(date +%s)-$$"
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
echo "[5/5] Verificando contagens e seguranca"
# Compare actual restored counts to COPY record counts from the authenticated dump.
# Raw COPY records never leave the pipe and are never logged.
docker exec -i -u postgres "$CID" pg_restore --data-only --file=- <"$WORK/sync.dump" | node -e '
const readline=require("readline"),a=require("assert/strict");
const names=["dfl_messaging_outbox","dfl_messaging_semantic_fence_v1","dfl_tracking_provider_attempts_v1"],counts=new Map();let active=null;
(async()=>{for await(const line of readline.createInterface({input:process.stdin,crlfDelay:Infinity})){
 if(active){if(line==="\\.")active=null;else counts.set(active,counts.get(active)+1);continue;}
 const m=line.match(/^COPY public\.([a-z0-9_]+) \(.+\) FROM stdin;$/);
 if(m){a(names.includes(m[1])&&!counts.has(m[1]));active=m[1];counts.set(active,0);}
 }
 a.equal(active,null);a.equal(counts.size,3);
 for(const n of names)console.log(n+"\t"+counts.get(n));
})().catch(()=>{console.error("DFL_R13_COPY_COUNT_BLOCKED");process.exitCode=1;});
' >"$WORK/dump-counts"
lab_sql -At -F $'\t' -c "SELECT 'dfl_messaging_outbox',count(*) FROM public.dfl_messaging_outbox UNION ALL SELECT 'dfl_messaging_semantic_fence_v1',count(*) FROM public.dfl_messaging_semantic_fence_v1 UNION ALL SELECT 'dfl_tracking_provider_attempts_v1',count(*) FROM public.dfl_tracking_provider_attempts_v1;" >"$WORK/lab-counts"
cmp -s "$WORK/dump-counts" "$WORK/lab-counts" || die row_count_mismatch
cat "$WORK/lab-counts"
echo DFL_R13_ROW_COUNTS_MATCH_OK
lab_sql <<'SQL'
DO $verify$
DECLARE n integer;
BEGIN
 SELECT count(*) INTO n FROM pg_class c JOIN pg_namespace s ON s.oid=c.relnamespace
 WHERE s.nspname='public' AND c.relname IN ('dfl_messaging_outbox','dfl_messaging_semantic_fence_v1','dfl_tracking_provider_attempts_v1')
 AND c.relrowsecurity AND NOT has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE')
 AND NOT has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE')
 AND has_table_privilege('service_role',c.oid,'SELECT');
 IF n<>3 THEN RAISE EXCEPTION 'Table security mismatch'; END IF;
 SELECT count(*) INTO n FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace
 WHERE s.nspname='public' AND p.proname IN ('dfl_bot_available_stages_v1','dfl_bot_begin_send_v1','dfl_bot_reserve_send_v1','dfl_bot_settle_send_v1','dfl_bot_settle_tracking_v1')
 AND NOT p.prosecdef AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
 AND NOT has_function_privilege('authenticated',p.oid,'EXECUTE') AND has_function_privilege('service_role',p.oid,'EXECUTE');
 IF n<>6 THEN RAISE EXCEPTION 'Function security mismatch'; END IF;
 RAISE NOTICE 'DFL_R13_RLS_AND_FUNCTION_SECURITY_OK';
END
$verify$;
SQL
docker rm -fv "$CID" >/dev/null
CID=""
echo DFL_R13_LAB_REMOVED_OK
echo DFL_R13_RESTORE_FINAL_OK
