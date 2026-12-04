'use strict';
// DFL Spark: historical REST snapshot, bounded reads, authenticated encryption.
// No Firestore writes; only remote encrypted backup objects are written.
const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path'),assert=require('node:assert/strict');
const ROOT='projects/da-familia-lanches/databases/(default)/documents',EMAIL='dfl-backup-360@da-familia-lanches.iam.gserviceaccount.com';
const LIMIT=10000,CHUNK=8*1024*1024,TOTAL=128*1024*1024,sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const dataKey=/^backups\/dfl\/[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}\.dflbkp$/,manifestKey=/^backups\/dfl\/manifests\/[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}\.dflbkp$/;
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const escapePath=s=>s.split('/').map(encodeURIComponent).join('/');
async function json(r,max=20*1024*1024){
 if(!r.ok||!r.body){if(r.body)await r.body.cancel();throw Error('HTTP_'+r.status);}
 const rd=r.body.getReader(),parts=[];let n=0;
 try{for(;;){const {done,value}=await rd.read();if(done)break;n+=value.length;if(n>max){await rd.cancel();throw Error('RESPONSE_LIMIT');}parts.push(Buffer.from(value));}}finally{rd.releaseLock();}
 return JSON.parse(Buffer.concat(parts,n).toString('utf8'));
}
async function auth(k){
 assert.equal(k.type,'service_account');assert.equal(k.project_id,'da-familia-lanches');assert.equal(k.client_email,EMAIL);
 const now=Math.floor(Date.now()/1000),jwt=enc({alg:'RS256',typ:'JWT'})+'.'+enc({iss:EMAIL,scope:'https://www.googleapis.com/auth/datastore',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+2700});
 const sig=crypto.sign('RSA-SHA256',Buffer.from(jwt),k.private_key).toString('base64url');
 const r=await json(await fetch('https://oauth2.googleapis.com/token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:jwt+'.'+sig})}),65536);
 assert(typeof r.access_token==='string'&&r.access_token.length);return r.access_token;
}
function id(s){return typeof s==='string'&&s.length>0&&s!=='.'&&s!=='..'&&!s.includes('/')&&!s.includes('\0');}
function docName(s){return typeof s==='string'&&s.startsWith(ROOT+'/')&&s.slice(ROOT.length+1).split('/').length%2===0&&s.slice(ROOT.length+1).split('/').every(id);}
function record(d){
 assert(docName(d.name));
 if(!d.createTime&&!d.updateTime&&!d.fields)return {kind:'missing',name:d.name};
 assert(typeof d.createTime==='string'&&typeof d.updateTime==='string'&&Number.isFinite(Date.parse(d.createTime))&&Number.isFinite(Date.parse(d.updateTime)));
 assert(!d.fields||(typeof d.fields==='object'&&!Array.isArray(d.fields)));
 return {kind:'document',document:d};
}
async function scan(call,emit,{limit=LIMIT,readTime=new Date(Date.now()-60000).toISOString(),progress=()=>{}}={}){
 let cost=0,requests=0,documents=0,missing=0,collections=0;const start=Date.now(),names=new Set(),colNames=new Set();
 async function request(url,method,body,reserve){
  if(cost+reserve>limit)throw Error('READ_BUDGET');
  if(Date.now()-start>40*60000)throw Error('SNAPSHOT_TIME_LIMIT');
  cost+=reserve;requests++;
  return call(url,method,body);
 }
 async function list(parent){
  const tokens=new Set(),ids=new Set();let token;
  do{
   const r=await request(escapePath(parent)+':listCollectionIds','POST',{pageSize:100,readTime,...(token?{pageToken:token}:{})},1);
   const batch=r.collectionIds??[];assert(Array.isArray(batch)&&batch.length<=100);
   for(const c of batch){assert(id(c)&&!ids.has(c));ids.add(c);}
   token=r.nextPageToken;
   if(token){assert(typeof token==='string'&&!tokens.has(token));tokens.add(token);}
  }while(token);
  return [...ids];
 }
 const roots=await list(ROOT),queue=roots.map(c=>[ROOT,c]);
 emit({kind:'header',format:'DFL_FIRESTORE_REST_V1',root:ROOT,readTime});
 for(let cursor=0;cursor<queue.length;cursor++){
  const [parent,c]=queue[cursor],prefix=parent+'/'+c+'/';assert(!colNames.has(prefix));colNames.add(prefix);collections++;
  let token;const tokens=new Set();
  do{
   const size=Math.min(10,limit-cost);if(size<1)throw Error('READ_BUDGET');
   const q=new URLSearchParams({pageSize:String(size),showMissing:'true',readTime,...(token?{pageToken:token}:{})});
   const r=await request(escapePath(parent)+'/'+encodeURIComponent(c)+'?'+q,'GET',null,size);
   const batch=r.documents??[];assert(Array.isArray(batch)&&batch.length<=size);
   // Conservative estimate: at least one read per page, including missing parents.
   cost-=size-Math.max(1,batch.length);
   for(const d of batch){
    assert(typeof d.name==='string'&&d.name.startsWith(prefix)&&id(d.name.slice(prefix.length))&&!names.has(d.name));
    const row=record(d);names.add(d.name);emit(row);
    if(row.kind==='document')documents++;else missing++;
    for(const child of await list(d.name))queue.push([d.name,child]);
    if((documents+missing)%250===0)progress({documents,missing,estimated_reads:cost,requests});
   }
   token=r.nextPageToken;if(token){assert(typeof token==='string'&&!tokens.has(token));tokens.add(token);}
  }while(token);
 }
 const result={root_collections:roots.length,collections,documents,missing,estimated_reads:cost,requests,readTime};
 emit({kind:'footer',...result});return result;
}
function writer(dir){
 let total=0,fd=null,bytes=0;const parts=[];
 function close(){if(fd!==null){fs.closeSync(fd);fd=null;bytes=0;}}
 function emit(row){
  const b=Buffer.from(JSON.stringify(row)+'\n');
  if(b.length>CHUNK||total+b.length>TOTAL)throw Error('BACKUP_SIZE_LIMIT');
  if(fd===null||bytes+b.length>CHUNK){close();const file=path.join(dir,'part-'+parts.length+'.ndjson');parts.push(file);fd=fs.openSync(file,'wx',0o600);}
  fs.writeFileSync(fd,b);bytes+=b.length;total+=b.length;
 }
 return {emit,close,parts,total:()=>total};
}
function verifier(){
 let header,footer,docs=0,missing=0;const seen=new Set();
 return {
  part(b){
   const lines=b.toString('utf8').split('\n');assert.equal(lines.pop(),'');
   for(const line of lines){const r=JSON.parse(line);assert(!footer);
    if(!header){assert(r.kind==='header'&&r.root===ROOT&&r.format==='DFL_FIRESTORE_REST_V1');header=r;continue;}
    if(r.kind==='footer'){footer=r;continue;}
    const n=r.kind==='missing'?r.name:r.document?.name;assert(docName(n)&&!seen.has(n));seen.add(n);
    if(r.kind==='missing')missing++;else{assert.equal(record(r.document).kind,'document');docs++;}
   }
  },
  finish(expected){assert(header&&footer);assert.equal(header.readTime,expected.readTime);assert.equal(docs,expected.documents);assert.equal(missing,expected.missing);for(const k of Object.keys(expected))assert.deepEqual(footer[k],expected[k]);}
 };
}
async function selftest(){
 const t='2026-12-03T00:00:00.000Z',a=ROOT+'/orders/a',b=ROOT+'/orders/b',nested=b+'/children/c';
 const rows=[],calls=[];
 const d=(name,fields)=>({name,createTime:t,updateTime:t,fields});
 const call=async(u,m,p)=>{
  calls.push(u);
  if(m==='POST'){assert.equal(p.readTime,t);return {collectionIds:u===ROOT+':listCollectionIds'?['orders']:u===b+':listCollectionIds'?['children']:[]};}
  const q=new URLSearchParams(u.split('?')[1]);assert.equal(q.get('readTime'),t);assert.equal(q.get('showMissing'),'true');
  if(u.startsWith(ROOT+'/orders?'))return q.has('pageToken')?{documents:[{name:b}]}:{documents:[d(a,{large:{integerValue:'9223372036854775807'},bytes:{bytesValue:'AAE='}})],nextPageToken:'p'};
  if(u.startsWith(b+'/children?'))return {documents:[d(nested,{ref:{referenceValue:a}})]};
  throw Error('unexpected request');
 };
 const r=await scan(call,x=>rows.push(x),{readTime:t});assert.equal(r.documents,2);assert.equal(r.missing,1);assert.equal(r.collections,2);
 const v=verifier();v.part(Buffer.from(rows.map(x=>JSON.stringify(x)).join('\n')+'\n'));v.finish(r);
 await assert.rejects(()=>scan(call,()=>{},{limit:1,readTime:t}),/READ_BUDGET/);
 const bad=verifier();assert.throws(()=>{bad.part(Buffer.from(rows.slice(0,-1).map(x=>JSON.stringify(x)).join('\n')+'\n'));bad.finish(r);});
 console.log('DFL_FIRESTORE_BACKUP_SELFTEST_OK');
}
async function main(){
 if(process.argv[2]==='--self-test')return selftest();
 assert.equal(process.argv.length,3);const dir=process.argv[2];assert(dir.startsWith('/dev/shm/dfl-firestore-backup.'));
 const cred='/etc/dfl-backup/firestore-reader.json',st=fs.lstatSync(cred);assert(st.isFile()&&st.uid===0&&(st.mode&0o777)===0o600);
 const core=require('/opt/dfl-private-backup-r4/dfl-private-backup-r2.cjs'),envelope=require('/opt/dfl-private-backup-r4/dfl-private-backup-envelope.cjs');
 core.config();const key=envelope.keyFromEnv();const w=writer(dir);
 try{
  const token=await auth(JSON.parse(fs.readFileSync(cred,'utf8')));
  const call=async(u,method,body)=>json(await fetch('https://firestore.googleapis.com/v1/'+u,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(15000),...(body?{body:JSON.stringify(body)}:{})}));
  const r=await scan(call,w.emit,{progress:p=>console.log('DFL_FIRESTORE_PROGRESS '+JSON.stringify(p))});w.close();
  const manifest=['# DFL_FIRESTORE_BACKUP_V1','# READ_TIME '+r.readTime,'# COUNTS '+r.documents+' '+r.missing+' '+r.collections+' '+r.estimated_reads];
  const v=verifier();
  for(let i=0;i<w.parts.length;i++){
   const b=fs.readFileSync(w.parts[i]);
   try{
    const o=await core.upload(b,key,{...process.env,DFL_BACKUP_OBJECT_KIND:'data'});assert(dataKey.test(o.key));
    const recovered=await core.restore(o.key,key);
    try{assert(recovered.equals(b));v.part(recovered);}finally{recovered.fill(0);}
    manifest.push(['data','firestore.ndjson',i,b.length,sha(b),o.key].join('\t'));
   }finally{b.fill(0);}
  }
  v.finish(r);manifest.push('# COMPLETE');
  const b=Buffer.from(manifest.join('\n')+'\n');
  const o=await core.upload(b,key,{...process.env,DFL_BACKUP_OBJECT_KIND:'manifest'});assert(manifestKey.test(o.key));
  const recovered=await core.restore(o.key,key);try{assert(recovered.equals(b));}finally{recovered.fill(0);b.fill(0);}
  console.log(JSON.stringify({...r,bytes:w.total(),blocks:w.parts.length,manifest:o.key}));
  console.log('DFL_FIRESTORE_LOGICAL_BACKUP_OK manifest='+o.key);
 }finally{w.close();key.fill(0);}
}
if(require.main===module)main().catch(e=>{const m=String(e.message);console.error('DFL_FIRESTORE_BACKUP_BLOCKED '+(/^(HTTP_[0-9]{3}|READ_BUDGET|SNAPSHOT_TIME_LIMIT|RESPONSE_LIMIT|BACKUP_SIZE_LIMIT)$/.test(m)?m:'VALIDATION_OR_STORAGE'));process.exitCode=1;});
