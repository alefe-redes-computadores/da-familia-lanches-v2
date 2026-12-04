'use strict';
// R11 inventory only: never PUT, DELETE, modify lifecycle or print keys/credentials.
const crypto=require('node:crypto'),assert=require('node:assert/strict');
const DAY=86400000, PREFIX='backups/dfl/';
const DATA=/^backups\/dfl\/[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}\.dflbkp$/;
const MANIFEST=/^backups\/dfl\/manifests\/[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}\.dflbkp$/;
const HASH=/^[a-f0-9]{64}$/;
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const mac=(k,x)=>crypto.createHmac('sha256',k).update(x).digest();
const enc=s=>encodeURIComponent(s).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const decode=s=>s.replace(/&(amp|quot|apos|lt|gt);/g,(_,x)=>({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>'})[x]);
function field(xml,name){const a=[...xml.matchAll(new RegExp('<'+name+'>([^<]*)</'+name+'>','g'))];if(a.length!==1)throw Error('XML_FIELD');return decode(a[0][1]);}
function signedList(c,cursor,now=new Date()){
 const q=(cursor?'continuation-token='+enc(cursor)+'&':'')+'list-type=2&max-keys=1000&prefix='+enc(PREFIX);
 const u=new URL(c.endpoint+'/dfl-backup?'+q),t=now.toISOString().replace(/[:-]|\.\d{3}/g,''),day=t.slice(0,8),scope=day+'/auto/s3/aws4_request';
 const fields={host:u.host,'x-amz-content-sha256':sha(''),'x-amz-date':t},names=Object.keys(fields).sort(),signed=names.join(';');
 const canonical=['GET',u.pathname,q,names.map(n=>n+':'+fields[n]+'\n').join(''),signed,sha('')].join('\n');
 const key=mac(mac(mac(mac('AWS4'+c.secret,day),'auto'),'s3'),'aws4_request');
 return {url:u.href,headers:{...fields,authorization:'AWS4-HMAC-SHA256 Credential='+c.access+'/'+scope+', SignedHeaders='+signed+', Signature='+mac(key,['AWS4-HMAC-SHA256',t,scope,sha(canonical)].join('\n')).toString('hex')}};
}
function parseList(xml){
 if(!/<ListBucketResult(?:\s|>)/.test(xml)||!/<\/ListBucketResult>/.test(xml))throw Error('XML_ROOT');
 const trunc=field(xml,'IsTruncated');
 if(!['true','false'].includes(trunc))throw Error('XML_TRUNC');
 const rows=[...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)].map(m=>{
   const key=field(m[1],'Key'),size=Number(field(m[1],'Size')),modified=Date.parse(field(m[1],'LastModified'));
   if(!key.startsWith(PREFIX)||!Number.isSafeInteger(size)||size<0||!Number.isFinite(modified))throw Error('XML_OBJECT');
   return {key,size,modified};
 });
 if(Number(field(xml,'KeyCount'))!==rows.length)throw Error('XML_COUNT');
 const cursor=trunc==='true'?field(xml,'NextContinuationToken'):null;
 if(trunc==='true'&&(!cursor||cursor.length>4096))throw Error('XML_CURSOR');
 return {rows,cursor};
}
async function body(r,max){
 if(!r.ok||!r.body){if(r.body)await r.body.cancel();throw Error('LIST_HTTP');}
 const rd=r.body.getReader(),chunks=[];let n=0;
 try{for(;;){const {done,value}=await rd.read();if(done)break;n+=value.length;if(n>max){await rd.cancel();throw Error('LIST_SIZE');}chunks.push(Buffer.from(value));}}finally{rd.releaseLock();}
 return Buffer.concat(chunks).toString('utf8');
}
async function inventory(c,transport=fetch){
 let cursor=null;const seen=new Set(),map=new Map();
 for(let i=0;i<20;i++){
   const req=signedList(c,cursor);
   const parsed=parseList(await body(await transport(req.url,{method:'GET',headers:req.headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)}),2*1024*1024));
   for(const row of parsed.rows){if(map.has(row.key))throw Error('LIST_DUPLICATE');map.set(row.key,row);}
   if(!parsed.cursor)return map;
   if(seen.has(parsed.cursor))throw Error('LIST_LOOP');
   seen.add(parsed.cursor);cursor=parsed.cursor;
 }
 throw Error('LIST_LIMIT');
}
function parseManifest(s){
 if(s.length>262144||!s.endsWith('\n'))throw Error('MANIFEST_LENGTH');
 const a=s.slice(0,-1).split('\n'),head=a.shift(),deps=[];
 function add(key,hash,size){if(!DATA.test(key)||!HASH.test(hash)||(size!==null&&(!Number.isSafeInteger(size)||size<1||size>67108864)))throw Error('MANIFEST_DEP');deps.push({key,hash,size});}
 let type;
 if(head==='# DFL_BACKUP_CHUNKED_V1'){
   type='postgres';
   if(!/^# RUN [0-9TZ-]+[a-f0-9]+$/.test(a.shift())||a.pop()!=='# COMPLETE 2')throw Error('MANIFEST_HEADER');
   const counters=new Map(['config.tar.gz','globals.sql','db-evolution.dump','db-postgres.dump'].map(x=>[x,0]));
   for(const line of a){const f=line.split('\t');if(f.length!==6||f[0]!=='data'||!counters.has(f[1])||String(counters.get(f[1]))!==f[2]||!/^[1-9][0-9]*$/.test(f[3])||Number(f[3])>16777216)throw Error('MANIFEST_BLOCK');counters.set(f[1],counters.get(f[1])+1);add(f[5],f[4],Number(f[3]));}
   if([...counters.values()].some(n=>n===0))throw Error('MANIFEST_STREAM');
 }else if(head==='# DFL_CREDENTIALS_VAULT_BACKUP_V1'){
   type='vault';
   if(a.length!==3||!/^# ENTRIES [1-9][0-9]*$/.test(a[0])||a[2]!=='# COMPLETE')throw Error('MANIFEST_VAULT');
   const f=a[1].split('\t');if(f.length!==3||f[0]!=='vault')throw Error('MANIFEST_VAULT');add(f[2],f[1],null);
 }else if(head==='# DFL_REDIS_BACKUP_R9'){
   type='redis';
   if(a.length!==3||a[2]!=='# COMPLETE')throw Error('MANIFEST_REDIS');
   const f=a[0].split('\t'),i=a[1].split('\t');
   if(f.length!==5||f[0]!=='redis_rdb'||!/^[1-9][0-9]*$/.test(f[1])||!/^[1-9][0-9]*$/.test(f[2])||i.length!==4||i[0]!=='instances'||i[1]!=='NO_FILES'||!/^[0-9]+$/.test(i[2])||i[3]!=='0')throw Error('MANIFEST_REDIS_PARTIAL');
   add(f[4],f[3],Number(f[2]));
 }else if(head==='# DFL_FIRESTORE_BACKUP_V1'){
   type='firestore';
   const rt=a.shift(),counts=a.shift();
   if(!/^# READ_TIME \d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(rt)||!Number.isFinite(Date.parse(rt.slice(12))))throw Error('MANIFEST_FIRESTORE_TIME');
   if(!/^# COUNTS \d+ \d+ \d+ \d+$/.test(counts)||a.pop()!=='# COMPLETE'||a.length<1||a.length>128)throw Error('MANIFEST_FIRESTORE_COUNTS');
   const n=counts.slice(9).split(' ').map(Number);
   if(n.some(x=>!Number.isSafeInteger(x)||x<0)||n[3]<1||n[3]>10000||n[0]+n[1]>n[3])throw Error('MANIFEST_FIRESTORE_COUNTS');
   for(let i=0;i<a.length;i++){const f=a[i].split('\t');if(f.length!==6||f[0]!=='data'||f[1]!=='firestore.ndjson'||f[2]!==String(i)||!/^[1-9][0-9]*$/.test(f[3])||Number(f[3])>8388608)throw Error('MANIFEST_FIRESTORE_BLOCK');add(f[5],f[4],Number(f[3]));}
 }else if(head==='# DFL_SUPABASE_SYNC_BACKUP_V1'){
   type='supabase_sync';
   if(a.shift()!=='# PROJECT bwggczkzsqcdeayyysmx'||a.pop()!=='# COMPLETE'||a.length!==1)throw Error('MANIFEST_SUPABASE_HEADER');
   const f=a[0].split('\t');
   if(f.length!==6||f[0]!=='data'||f[1]!=='sync.tar.gz'||f[2]!=='0'||!/^[1-9][0-9]*$/.test(f[3])||Number(f[3])>33554432)throw Error('MANIFEST_SUPABASE_BLOCK');
   add(f[5],f[4],Number(f[3]));
 }else throw Error('MANIFEST_UNKNOWN');
 if(new Set(deps.map(x=>x.key)).size!==deps.length)throw Error('MANIFEST_DUP');
 return {type,deps};
}
async function audit(map,read,now=Date.now()){
 const groups={postgres:[],vault:[],redis:[],firestore:[],supabase_sync:[]},referenced=new Set();let unknown=0,invalid=0,missing=0,old=0,bytes=0,protected30=0,oldBytes=0;
 for(const o of map.values()){
   bytes+=o.size;if(now-o.modified>=90*DAY){old++;oldBytes+=o.size;}if(now-o.modified<30*DAY)protected30++;
   if(!DATA.test(o.key)&&!MANIFEST.test(o.key))unknown++;
 }
 const manifests=[...map.values()].filter(x=>MANIFEST.test(x.key));
 if(manifests.length>500)throw Error('MANIFEST_LIMIT');
 for(const o of manifests){
   if(o.size>262144+36){invalid++;continue;}
   try{
     const m=parseManifest(await read(o.key));
     let ok=true;
     for(const d of m.deps){referenced.add(d.key);const b=map.get(d.key);if(!b||(d.size!==null&&b.size!==d.size+36)){missing++;ok=false;}}
     if(ok)groups[m.type].push({...o,deps:m.deps});
     else invalid++;
   }catch{invalid++;}
 }
 const keep=new Set(),counts={};
 for(const [type,rows] of Object.entries(groups)){
   rows.sort((a,b)=>b.modified-a.modified||b.key.localeCompare(a.key));
   counts[type]=rows.length;
   for(let n=0;n<rows.length;n++){
     const m=rows[n];
     if(n<3||now-m.modified<90*DAY){keep.add(m.key);for(const d of m.deps)keep.add(d.key);}
   }
 }
 // Age eligibility is informational only. No deletion allowlist is generated.
 const unlinked=[...map.values()].filter(o=>DATA.test(o.key)&&!referenced.has(o.key)).length;
 return {objects:map.size,bytes,manifests:manifests.length,complete_manifest_references:counts,invalid_manifests:invalid,missing_or_wrong_size_dependencies:missing,unknown_objects:unknown,unlinked_data_objects:unlinked,within_30_days:protected30,age_90_days_or_more:old,age_90_days_or_more_bytes:oldBytes,protected_by_proposed_policy:keep.size,deletion_authorized:0};
}
async function selftest(){
 const k=PREFIX+'20260101T000000Z-'+'a'.repeat(64)+'.dflbkp',m=PREFIX+'manifests/20260101T000000Z-'+'b'.repeat(64)+'.dflbkp';
 const s='# DFL_REDIS_BACKUP_R9\nredis_rdb\t1\t7\t'+'c'.repeat(64)+'\t'+k+'\ninstances\tNO_FILES\t1\t0\n# COMPLETE\n';
 assert.equal(parseManifest(s).type,'redis');
 const f='# DFL_FIRESTORE_BACKUP_V1\n# READ_TIME 2026-12-03T00:00:00.000Z\n# COUNTS 1 0 1 3\ndata\tfirestore.ndjson\t0\t7\t'+'c'.repeat(64)+'\t'+k+'\n# COMPLETE\n';
 assert.equal(parseManifest(f).type,'firestore');
 const sync='# DFL_SUPABASE_SYNC_BACKUP_V1\n# PROJECT bwggczkzsqcdeayyysmx\ndata\tsync.tar.gz\t0\t7\t'+'c'.repeat(64)+'\t'+k+'\n# COMPLETE\n';
 assert.equal(parseManifest(sync).type,'supabase_sync');
 assert.throws(()=>parseManifest(sync.replace('sync.tar.gz','all-finance.tar.gz')));
 assert.throws(()=>parseManifest(sync.replace('bwggczkzsqcdeayyysmx','other-project')));
 assert.throws(()=>parseManifest(f.replace('# COUNTS 1 0 1 3','# COUNTS 1 0 1 10001')));
 assert.throws(()=>parseManifest(f.replace('\t0\t7\t','\t1\t7\t')));
 assert.throws(()=>parseManifest(s.replace('NO_FILES','BACKUP_PENDING')));
 const xml='<ListBucketResult><IsTruncated>false</IsTruncated><KeyCount>1</KeyCount><Contents><Key>'+k+'</Key><LastModified>2026-01-01T00:00:00Z</LastModified><Size>43</Size></Contents></ListBucketResult>';
 assert.equal(parseList(xml).rows[0].size,43);assert.throws(()=>parseList(xml.replace('KeyCount>1','KeyCount>2')));
 const now=Date.parse('2026-12-03'),map=new Map([[k,{key:k,size:43,modified:0}],[m,{key:m,size:200,modified:0}]]);
 let r=await audit(map,async()=>s,now);
 assert.equal(r.complete_manifest_references.redis,1);assert.equal(r.protected_by_proposed_policy,2);assert.equal(r.deletion_authorized,0);
 map.delete(k);r=await audit(map,async()=>s,now);assert.equal(r.missing_or_wrong_size_dependencies,1);assert.equal(r.invalid_manifests,1);assert.equal(r.deletion_authorized,0);
 const req=signedList({endpoint:'https://'+'a'.repeat(32)+'.r2.cloudflarestorage.com',access:'b'.repeat(32),secret:'c'.repeat(64)},'a+/=',new Date('2026-12-03'));
 assert(req.url.includes('continuation-token=a%2B%2F%3D'));assert(req.headers.authorization.includes('SignedHeaders=host;x-amz-content-sha256;x-amz-date'));
 console.log('DFL_R11_SELFTEST_OK');
}
async function main(){
 if(process.argv[2]==='--self-test')return selftest();
 if(process.argv.length!==2)throw Error('USAGE');
 const base='/opt/dfl-private-backup-r4/',core=require(base+'dfl-private-backup-r2.cjs'),envelope=require(base+'dfl-private-backup-envelope.cjs');
 const secret=envelope.keyFromEnv();
 try{
   const map=await inventory(core.config());
   const report=await audit(map,async key=>{const b=await core.restore(key,secret);try{return b.toString('utf8');}finally{b.fill(0);}});
   console.log(JSON.stringify(report,null,2));
   console.log('DFL_R11_READ_ONLY_AUDIT_OK');
 }finally{secret.fill(0);}
}
if(require.main===module)main().catch(()=>{console.error('DFL_R11_AUDIT_BLOCKED');process.exitCode=1;});
