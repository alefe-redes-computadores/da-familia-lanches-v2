'use strict';
// Firestore read-only preflight. No document fields, tokens or paths in output.
const fs=require('node:fs'),crypto=require('node:crypto'),a=require('node:assert/strict');
const PROJECT='da-familia-lanches',ROOT='projects/'+PROJECT+'/databases/(default)/documents';
const EMAIL='dfl-backup-360@'+PROJECT+'.iam.gserviceaccount.com';
const ALLOW=['datastore.entities.get','datastore.entities.list'];
const DENY=['datastore.entities.create','datastore.entities.update','datastore.entities.delete','datastore.databases.delete','datastore.databases.update','datastore.databases.bulkDelete','datastore.indexes.create','datastore.indexes.delete','resourcemanager.projects.setIamPolicy','iam.serviceAccounts.actAs','iam.serviceAccountKeys.create'];
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
async function readJson(r){
 if(!r.ok){if(r.body)await r.body.cancel();throw Error('HTTP_'+r.status);}
 if(!r.body)throw Error('EMPTY_BODY');
 const reader=r.body.getReader(),chunks=[];let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>2*1024*1024){await reader.cancel();throw Error('RESPONSE_LIMIT');}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
async function token(k,scope,transport=fetch){
 a.equal(k.type,'service_account');a.equal(k.project_id,PROJECT);a.equal(k.client_email,EMAIL);
 const now=Math.floor(Date.now()/1000),jwt=encode({alg:'RS256',typ:'JWT'})+'.'+encode({iss:EMAIL,scope,aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+1800});
 const signature=crypto.sign('RSA-SHA256',Buffer.from(jwt),k.private_key).toString('base64url');
 const r=await readJson(await transport('https://oauth2.googleapis.com/token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:jwt+'.'+signature})}));
 a.equal(typeof r.access_token,'string');return r.access_token;
}
async function preflight(k,transport=fetch){
 const t=await token(k,'https://www.googleapis.com/auth/cloud-platform.read-only',transport);
 const r=await readJson(await transport('https://cloudresourcemanager.googleapis.com/v3/projects/'+PROJECT+':testIamPermissions',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({permissions:[...ALLOW,...DENY]})}));
 const p=r.permissions||[];a(Array.isArray(p));
 if(!ALLOW.every(x=>p.includes(x)))throw Error('IAM_READ_NOT_CONFIRMED');
 if(DENY.some(x=>p.includes(x)))throw Error('IAM_EXCESS_PERMISSION');
 if(p.some(x=>!ALLOW.includes(x)))throw Error('IAM_UNEXPECTED_PERMISSION');
 console.log('DFL_FIRESTORE_PROJECT_IAM_PROBE_OK');
 // No mutations, no use of cloud-platform scope for document access.
 const ft=await token(k,'https://www.googleapis.com/auth/datastore',transport);
 const readTime=new Date(Date.now()-60000).toISOString();
 async function call(path,method,body){
  return readJson(await transport('https://firestore.googleapis.com/v1/'+path,{method,redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+ft,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}));
 }
 let next,requests=0;const cols=new Set();
 do{
  if(++requests>10)throw Error('COLLECTION_LIMIT');
  const q=await call(ROOT+':listCollectionIds','POST',{pageSize:100,readTime,...(next?{pageToken:next}:{})});
  for(const id of q.collectionIds||[]){a(typeof id==='string'&&id.length&&!id.includes('/')&&!cols.has(id));cols.add(id);}
  next=q.nextPageToken;
 }while(next);
 let sampled=0,missing=0;
 // Exactly one document per root collection; only test snapshot semantics,
 // never print document paths or values and never perform a second full scan.
 for(const id of cols){
  const q=await call(ROOT+'/'+encodeURIComponent(id)+'?'+new URLSearchParams({pageSize:'1',showMissing:'true',readTime}),'GET');
  a(Array.isArray(q.documents||[]));a((q.documents||[]).length<=1);
  for(const d of q.documents||[]){
   a(typeof d.name==='string'&&d.name.startsWith(ROOT+'/'+id+'/'));
   if(d.createTime&&d.updateTime)sampled++;else{a(!d.fields&&!d.createTime&&!d.updateTime);missing++;}
  }
 }
 console.log(JSON.stringify({collections:cols.size,document_samples:sampled,missing_parent_samples:missing,request_count:requests+cols.size,read_time:readTime}));
 console.log('DFL_FIRESTORE_SNAPSHOT_PREFLIGHT_OK');
}
async function selftest(){
 const {privateKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
 const k={type:'service_account',project_id:PROJECT,client_email:EMAIL,private_key:privateKey.export({format:'pem',type:'pkcs8'})};
 let excess=false,calls=0;
 const transport=async(url,o)=>{
  calls++;let b;
  if(url==='https://oauth2.googleapis.com/token')b={access_token:'fixture'};
  else if(url.includes(':testIamPermissions'))b={permissions:excess?[...ALLOW,DENY[0]]:ALLOW};
  else if(url.endsWith(':listCollectionIds')){a(JSON.parse(o.body).readTime);b={collectionIds:['orders','nested']};}
  else if(url.includes('/orders?')){a(url.includes('showMissing=true'));b={documents:[{name:ROOT+'/orders/a',createTime:'x',updateTime:'y',fields:{}}]};}
  else if(url.includes('/nested?'))b={documents:[{name:ROOT+'/nested/missing'}]};
  else throw Error('UNEXPECTED_URL');
  return new Response(JSON.stringify(b),{status:200});
 };
 await preflight(k,transport);a.equal(calls,6);
 excess=true;await a.rejects(()=>preflight(k,transport),/IAM_EXCESS_PERMISSION/);
 console.log('DFL_FIRESTORE_PREFLIGHT_SELFTEST_OK');
}
async function main(){
 if(process.argv[2]==='--self-test')return selftest();
 if(process.argv.length!==2)throw Error('USAGE');
 const p='/etc/dfl-backup/firestore-reader.json',st=fs.lstatSync(p);
 a(st.isFile()&&st.uid===0&&(st.mode&0o777)===0o600);
 const k=JSON.parse(fs.readFileSync(p,'utf8'));await preflight(k);
}
if(require.main===module)main().catch(e=>{const msg=String(e.message);console.error('DFL_FIRESTORE_PREFLIGHT_BLOCKED '+(/^(HTTP_[0-9]{3}|IAM_[A-Z_]+|COLLECTION_LIMIT|RESPONSE_LIMIT|EMPTY_BODY)$/.test(msg)?msg:'VALIDATION'));process.exitCode=1;});
