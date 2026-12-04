'use strict';
// Independent R2-only verification. No Firebase credential or API access.
const a=require('node:assert/strict'),crypto=require('node:crypto');
const ROOT='/opt/dfl-private-backup-r4/';
const KEY=/^backups\/dfl\/manifests\/[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}\.dflbkp$/;
const DATA=/^backups\/dfl\/[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}\.dflbkp$/;
const DOCROOT='projects/da-familia-lanches/databases/(default)/documents/';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
async function verify(manifest,restore,now=Date.now()){
 a(KEY.test(manifest));const m=await restore(manifest);let lines;
 try{a(m.length<=262144);lines=m.toString('utf8').split('\n');}finally{m.fill(0);}
 a.equal(lines.pop(),'');a.equal(lines.shift(),'# DFL_FIRESTORE_BACKUP_V1');
 const rt=lines.shift();a(/^# READ_TIME \d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(rt));
 const readTime=rt.slice(12),age=now-Date.parse(readTime);a(age>=0&&age<=24*3600000);
 const counts=lines.shift();a(/^# COUNTS \d+ \d+ \d+ \d+$/.test(counts));
 const [documents,missing,collections,estimated_reads]=counts.slice(9).split(' ').map(Number);
 a([documents,missing,collections,estimated_reads].every(Number.isSafeInteger));a(documents+missing<=estimated_reads&&estimated_reads<=10000);
 a.equal(lines.pop(),'# COMPLETE');a(lines.length>0&&lines.length<=128);
 let bytes=0,header,footer,nd=0,nm=0;const paths=new Set(),keys=new Set(),cols=new Set(),parents=new Set();
 for(let i=0;i<lines.length;i++){
  const f=lines[i].split('\t');a(f.length===6&&f[0]==='data'&&f[1]==='firestore.ndjson'&&f[2]===String(i)&&/^[1-9][0-9]*$/.test(f[3])&&/^[a-f0-9]{64}$/.test(f[4])&&DATA.test(f[5])&&!keys.has(f[5]));
  const size=Number(f[3]);a(size<=8388608);bytes+=size;a(bytes<=134217728);keys.add(f[5]);
  const b=await restore(f[5]);
  try{
   a.equal(b.length,size);a.equal(sha(b),f[4]);const rows=b.toString('utf8').split('\n');a.equal(rows.pop(),'');
   for(const line of rows){const r=JSON.parse(line);a(!footer);
    if(!header){a(r.kind==='header'&&r.format==='DFL_FIRESTORE_REST_V1'&&r.root===DOCROOT.slice(0,-1)&&r.readTime===readTime);header=r;continue;}
    if(r.kind==='footer'){footer=r;continue;}
    const d=r.document,n=r.kind==='missing'?r.name:d?.name;a(typeof n==='string'&&n.startsWith(DOCROOT)&&!paths.has(n));
    const p=n.slice(DOCROOT.length).split('/');a(p.length>=2&&p.length%2===0&&p.every(x=>x&&x!=='.'&&x!=='..'&&!x.includes('\0')));
    paths.add(n);cols.add(p.slice(0,-1).join('/'));if(p.length>2)parents.add(DOCROOT+p.slice(0,-2).join('/'));
    if(r.kind==='missing'){a(!d);nm++;}else{a(r.kind==='document'&&typeof d.createTime==='string'&&typeof d.updateTime==='string'&&Number.isFinite(Date.parse(d.createTime))&&Number.isFinite(Date.parse(d.updateTime)));nd++;}
   }
  }finally{b.fill(0);}
 }
 a(header&&footer);a.equal(nd,documents);a.equal(nm,missing);a([...parents].every(x=>paths.has(x)));
 for(const [k,v] of Object.entries({documents,missing,collections,estimated_reads,readTime}))a.equal(footer[k],v);
 a(cols.size<=collections);return {documents,missing,collections,estimated_reads,readTime,bytes,blocks:lines.length};
}
async function selftest(){
 const t='2026-12-03T00:00:00.000Z',now=Date.parse(t)+1000;
 const k='backups/dfl/20261203T000000Z-'+'a'.repeat(64)+'.dflbkp',m='backups/dfl/manifests/20261203T000000Z-'+'b'.repeat(64)+'.dflbkp';
 const r={documents:1,missing:1,collections:2,estimated_reads:5,readTime:t};
 const rows=[{kind:'header',format:'DFL_FIRESTORE_REST_V1',root:DOCROOT.slice(0,-1),readTime:t},{kind:'missing',name:DOCROOT+'p/a'},{kind:'document',document:{name:DOCROOT+'p/a/c/b',createTime:t,updateTime:t,fields:{integer:{integerValue:'9223372036854775807'}}}},{kind:'footer',...r}];
 const b=Buffer.from(rows.map(x=>JSON.stringify(x)).join('\n')+'\n'),s=Buffer.from(['# DFL_FIRESTORE_BACKUP_V1','# READ_TIME '+t,'# COUNTS 1 1 2 5',['data','firestore.ndjson',0,b.length,sha(b),k].join('\t'),'# COMPLETE',''].join('\n'));
 const get=async x=>Buffer.from(x===m?s:b);
 a.equal((await verify(m,get,now)).documents,1);
 await a.rejects(()=>verify(m,get,now+25*3600000));
 await a.rejects(()=>verify(m,async x=>x===m?Buffer.from(s):Buffer.alloc(b.length),now));
 console.log('DFL_R12_RESTORE_SELFTEST_OK');
}

const fs=require('node:fs');
const MANIFEST='backups/dfl/manifests/20261204T013731Z-bef838293b9589776cdbd4e4137c0b24583c26bf0c3363551a7f76f066690174.dflbkp';
const EXPECTED={documents:3788,missing:30,collections:100,estimated_reads:7637,readTime:'2026-12-04T01:22:16.686Z',bytes:6103504};
const ENDPOINT='http://127.0.0.1:8080/v1/'+DOCROOT.slice(0,-1);
let stage='start';
function check(x,code){if(!x)throw Error(code);}
async function extract(dest){
 const core=require(ROOT+'dfl-private-backup-r2.cjs'),env=require(ROOT+'dfl-private-backup-envelope.cjs'),key=env.keyFromEnv();
 const fd=fs.openSync(dest,'wx',0o600);
 try{
  const info=await verify(MANIFEST,async k=>{const b=await core.restore(k,key);if(k!==MANIFEST){let off=0;while(off<b.length){const n=fs.writeSync(fd,b,off,b.length-off);check(n>0,'WRITE');off+=n;}}return b;},Date.parse('2026-12-04T01:37:31Z'));
  for(const [k,v] of Object.entries(EXPECTED))a.equal(info[k],v);
  console.log('DFL_R15_REMOTE_SNAPSHOT_OK documents='+info.documents+' missing='+info.missing+' bytes='+info.bytes);
 }finally{key.fill(0);fs.closeSync(fd);}
}
function canonicalValue(v){
 check(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===1,'VALUE_SHAPE');
 const [k,x]=Object.entries(v)[0];
 switch(k){
 case 'integerValue':{check(typeof x==='string'||Number.isSafeInteger(x),'INTEGER');const n=BigInt(x);check(n>=-9223372036854775808n&&n<=9223372036854775807n,'INTEGER_RANGE');return [k,n.toString()];}
 case 'doubleValue':check(typeof x==='number'||['NaN','Infinity','-Infinity'].includes(x),'DOUBLE');return [k,typeof x==='number'&&Object.is(x,-0)?'-0':String(x)];
 case 'timestampValue':{check(typeof x==='string','TIME');const m=x.match(/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/);check(m&&Number.isFinite(Date.parse(x)),'TIME_FORMAT');return [k,m[1]+'.'+(m[2]||'').padEnd(9,'0')+'Z'];}
 case 'bytesValue':check(typeof x==='string','BYTES');return [k,Buffer.from(x,'base64').toString('base64')];
 case 'nullValue':check(x===null||x==='NULL_VALUE','NULL');return [k,null];
 case 'booleanValue':check(typeof x==='boolean','BOOL');return [k,x];
 case 'stringValue':case 'referenceValue':check(typeof x==='string','STRING');return [k,x];
 case 'geoPointValue':check(x&&typeof (x.latitude??0)==='number'&&typeof(x.longitude??0)==='number','GEO');return [k,[x.latitude??0,x.longitude??0]];
 case 'arrayValue':check(x&&typeof x==='object'&&Array.isArray(x.values??[]),'ARRAY');return [k,(x.values??[]).map(canonicalValue)];
 case 'mapValue':check(x&&typeof x==='object','MAP');return [k,canonicalFields(x.fields??{})];
 default:throw Error('UNSUPPORTED_FIELD_TYPE');
 }
}
function canonicalFields(fields){check(fields&&typeof fields==='object'&&!Array.isArray(fields),'FIELDS');return Object.keys(fields).sort().map(k=>[k,canonicalValue(fields[k])]);}
function load(file){
 const st=fs.lstatSync(file);check(st.isFile()&&st.size===EXPECTED.bytes,'SNAPSHOT_SIZE');
 const rows=fs.readFileSync(file,'utf8').split('\n');a.equal(rows.pop(),'');
 const h=JSON.parse(rows.shift()),f=JSON.parse(rows.pop());
 a.equal(h.kind,'header');a.equal(h.readTime,EXPECTED.readTime);a.equal(h.root,DOCROOT.slice(0,-1));a.equal(f.kind,'footer');
 const docs=[],missing=[],seen=new Set();
 for(const line of rows){const r=JSON.parse(line);const n=r.kind==='missing'?r.name:r.document?.name;check(typeof n==='string'&&n.startsWith(DOCROOT)&&!seen.has(n),'DOC_PATH');seen.add(n);
  if(r.kind==='missing')missing.push(n);
  else{a.equal(r.kind,'document');const fields=r.document.fields??{};canonicalFields(fields);docs.push({name:n,fields});}
 }
 a.equal(docs.length,EXPECTED.documents);a.equal(missing.length,EXPECTED.missing);
 return {docs,missing};
}
async function call(suffix,body,transport=fetch){
 const r=await transport(ENDPOINT+suffix,{method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),headers:{'Content-Type':'application/json',Authorization:'Bearer owner'},body:JSON.stringify(body)});
 if(!r.ok){await r.body?.cancel();throw Error('EMULATOR_HTTP_'+r.status);}
 const text=await r.text();check(Buffer.byteLength(text)<=20*1024*1024,'RESPONSE_LIMIT');
 try{return JSON.parse(text);}catch{throw Error('EMULATOR_JSON');}
}
function batches(items,n=50){const result=[];let b=[],size=0;for(const item of items){const bytes=Buffer.byteLength(JSON.stringify(item));check(bytes<=2*1024*1024,'ITEM_SIZE');if(b.length>=n||size+bytes>4*1024*1024){result.push(b);b=[];size=0;}b.push(item);size+=bytes;}if(b.length)result.push(b);return result;}
async function reconstruct(snapshot,transport=fetch){
 stage='write';
 let writes=0;
 for(const group of batches(snapshot.docs)){
  const r=await call(':commit',{writes:group.map(update=>({update,currentDocument:{exists:false}}))},transport);
  check(Array.isArray(r.writeResults)&&r.writeResults.length===group.length,'WRITE_COUNT');writes+=group.length;
 }
 console.log('DFL_R15_EMULATOR_IMPORT_OK documents='+writes);
 stage='readback';
 const expected=new Map(snapshot.docs.map(d=>[d.name,JSON.stringify(canonicalFields(d.fields))]));
 const absent=new Set(snapshot.missing),seen=new Set();
 let docs=0,missing=0;
 const h1=crypto.createHash('sha256'),h2=crypto.createHash('sha256');
 const names=[...expected.keys(),...absent].sort();
 for(const group of batches(names)){
  const r=await call(':batchGet',{documents:group},transport);
  check(Array.isArray(r)&&r.length===group.length,'READ_COUNT');
  const actual=new Map();
  for(const item of r){
   const n=item.found?.name??item.missing;
   check(group.includes(n)&&!seen.has(n)&&!actual.has(n),'READ_PATH');seen.add(n);
   if(expected.has(n)){check(!!item.found&&!item.missing,'FOUND_REQUIRED');const fields=JSON.stringify(canonicalFields(item.found.fields??{}));check(fields===expected.get(n),'FIELD_MISMATCH');actual.set(n,fields);docs++;}
   else{check(absent.has(n)&&item.missing===n&&!item.found,'MISSING_PARENT_CHANGED');actual.set(n,null);missing++;}
  }
  for(const n of group){check(actual.has(n),'MISSING_RESPONSE');h1.update(JSON.stringify([n,expected.get(n)??null])+'\n');h2.update(JSON.stringify([n,actual.get(n)])+'\n');}
 }
 const sha=h1.digest('hex');a.equal(h2.digest('hex'),sha);a.equal(docs,snapshot.docs.length);a.equal(missing,snapshot.missing.length);
 console.log('DFL_R15_EMULATOR_EXACT_FIELDS_OK documents='+docs+' missing_parents='+missing+' canonical_sha256='+sha);
 return {docs,missing,sha};
}
async function testR15(){
 await selftest();
 const root=DOCROOT,doc={name:root+'p/a/c/b',fields:{int:{integerValue:'9223372036854775807'},t:{timestampValue:'2026-12-04T00:00:00.100Z'},map:{mapValue:{fields:{a:{arrayValue:{values:[]}}}}},ref:{referenceValue:root+'p/a'},bytes:{bytesValue:'aGk='},n:{nullValue:null},d:{doubleValue:'NaN'}}};
 const fixture={docs:[doc],missing:[root+'p/a']};let corrupted=false;
 const transport=async(url,o)=>{
  a(url.startsWith('http://127.0.0.1:8080/'));const body=JSON.parse(o.body);
  if(url.endsWith(':commit')){a.equal(body.writes[0].currentDocument.exists,false);return new Response(JSON.stringify({writeResults:[{}]}));}
  a(url.endsWith(':batchGet'));const found=JSON.parse(JSON.stringify(doc));found.fields.t.timestampValue='2026-12-04T00:00:00.100000000Z';if(corrupted)found.fields.int.integerValue='9223372036854775806';
  return new Response(JSON.stringify([{found},{missing:root+'p/a'}]));
 };
 const result=await reconstruct(fixture,transport);a.equal(result.docs,1);a.equal(result.missing,1);
 corrupted=true;await a.rejects(()=>reconstruct(fixture,transport),/FIELD_MISMATCH/);
 a.notDeepEqual(canonicalValue({integerValue:'1'}),canonicalValue({doubleValue:1}));
 console.log('DFL_R15_RECOVERY_SELFTEST_OK');
}
async function mainR15(){
 const mode=process.argv[2],file=process.argv[3];
 if(mode==='--self-test')return testR15();
 check(process.argv.length===4&&typeof file==='string'&&/^\/dev\/shm\/dfl-r15-restore\.[A-Za-z0-9]+\/snapshot\.ndjson$/.test(file),'USAGE');
 if(mode==='extract'){stage='extract';return extract(file);}
 if(mode==='restore'){
  stage='isolation';const nets=fs.readdirSync('/sys/class/net');
  // Caller independently verifies Docker network=none and enters its net namespace.
  check(!process.env.DFL_PRIVATE_BACKUP_KEY&&!process.env.GOOGLE_APPLICATION_CREDENTIALS,'CREDENTIAL_ENV');
  stage='snapshot';return reconstruct(load(file));
 }
 throw Error('USAGE');
}
mainR15().catch(e=>{const msg=String(e.message);console.error('DFL_R15_RECOVERY_BLOCKED stage='+stage+' reason='+(/^[A-Z0-9_]{1,80}$/.test(msg)?msg:'VALIDATION'));process.exitCode=1;});
