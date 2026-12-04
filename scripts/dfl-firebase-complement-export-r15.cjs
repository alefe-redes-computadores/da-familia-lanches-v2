'use strict';
// R15 one-time read-only Firebase export. No user data on stdout.
// Run only in private tmpfs; caller encrypts with independently held vault key.
const fs=require('node:fs'),a=require('node:assert/strict'),crypto=require('node:crypto'),zlib=require('node:zlib');
const P='da-familia-lanches',EMAIL='dfl-backup-360@'+P+'.iam.gserviceaccount.com';
const LIMIT=16*1024*1024, PAGE=4*1024*1024;
const ALLOW=['datastore.indexes.get','datastore.indexes.list','firebaserules.releases.list','firebaserules.rulesets.get','firebaseauth.users.get','firebaseauth.configs.get','firebaseauth.configs.getHashConfig'];
const DENY=['datastore.entities.create','datastore.entities.update','datastore.entities.delete','datastore.indexes.create','datastore.indexes.delete','firebaserules.rulesets.create','firebaserules.rulesets.delete','firebaserules.releases.create','firebaserules.releases.update','firebaserules.releases.delete','firebaseauth.users.create','firebaseauth.users.update','firebaseauth.users.delete','firebaseauth.configs.update','resourcemanager.projects.setIamPolicy','iam.serviceAccountKeys.create'];
const FIRE='https://firestore.googleapis.com/v1/projects/'+P+'/databases/(default)';
const RULES='https://firebaserules.googleapis.com/v1/';
const AUTH='https://identitytoolkit.googleapis.com/admin/v2/projects/'+P;
const ACC='https://identitytoolkit.googleapis.com/v1/projects/'+P+'/accounts:batchGet';
let stage='init',consumed=0;
function check(cond,label){if(!cond)throw Error(label);}
async function request(url,opts={},transport=fetch){
 const r=await transport(url,{...opts,redirect:'error',signal:AbortSignal.timeout(30000)});
 if(!r.ok){await r.body?.cancel().catch(()=>{});throw Error('HTTP_'+r.status);}
 check(r.body,'EMPTY');
 const reader=r.body.getReader(),chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;consumed+=value.length;check(size<=PAGE&&consumed<=LIMIT,'SIZE_LIMIT');chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
 return JSON.parse(Buffer.concat(chunks,size).toString('utf8'));
}
async function exportData(k,transport=fetch){
 consumed=0;stage='oauth';a.equal(k.type,'service_account');a.equal(k.project_id,P);a.equal(k.client_email,EMAIL);
 const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const now=Math.floor(Date.now()/1000);
 const jwt=enc({alg:'RS256',typ:'JWT'})+'.'+enc({iss:EMAIL,scope:'https://www.googleapis.com/auth/cloud-platform',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+1800});
 const sig=crypto.sign('RSA-SHA256',Buffer.from(jwt),k.private_key).toString('base64url');
 const t=await request('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:jwt+'.'+sig})},transport);
 check(typeof t.access_token==='string'&&t.access_token.length>0,'TOKEN');
 const headers={Authorization:'Bearer '+t.access_token};
 const get=url=>request(url,{headers},transport);
 stage='iam';
 const iam=await request('https://cloudresourcemanager.googleapis.com/v3/projects/'+P+':testIamPermissions',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({permissions:[...ALLOW,...DENY]})},transport);
 check(Array.isArray(iam.permissions),'IAM_RESPONSE');
 for(const p of ALLOW)if(!iam.permissions.includes(p))throw Error('IAM_MISSING_'+p);
 for(const p of DENY)if(iam.permissions.includes(p))throw Error('IAM_EXCESS_'+p);
 console.log('DFL_R15_IAM_READ_SCOPE_OK');
 async function list(base,field,opts={},nextKey='nextPageToken',requestKey='pageToken'){
  const result=[],seen=new Set();let next='';
  for(let n=0;n<100;n++){
   const url=new URL(base);for(const [k,v] of Object.entries(opts))url.searchParams.set(k,v);
   if(next)url.searchParams.set(requestKey,next);
   const j=await get(url.href);check(j[field]===undefined||Array.isArray(j[field]),'PAGE_SHAPE');
   result.push(...(j[field]||[]));
   next=j[nextKey]||'';if(!next)return result;
   check(typeof next==='string'&&!seen.has(next),'PAGE_TOKEN');seen.add(next);
  }
  throw Error('PAGE_LIMIT');
 }
 stage='firestore_database';const database=await get(FIRE);a.equal(database.name,'projects/'+P+'/databases/(default)');
 stage='firestore_indexes';const indexes=await list(FIRE+'/collectionGroups/-/indexes','indexes');
 check(indexes.every(x=>x.name?.startsWith('projects/'+P+'/databases/(default)/collectionGroups/')),'INDEX_SCOPE');
 stage='firestore_fields';const fields=await list(FIRE+'/collectionGroups/-/fields','fields',{filter:'indexConfig.usesAncestorConfig=false OR ttlConfig:*'});
 check(fields.every(x=>x.name?.startsWith('projects/'+P+'/databases/(default)/collectionGroups/')),'FIELD_SCOPE');
 stage='rules_releases';const releases=await list(RULES+'projects/'+P+'/releases','releases');
 const rulesets=[];const names=new Set();
 for(const r of releases){
  check(r.name?.startsWith('projects/'+P+'/releases/'),'RELEASE_SCOPE');
  check(typeof r.rulesetName==='string'&&r.rulesetName.startsWith('projects/'+P+'/rulesets/')&&/^[a-zA-Z0-9_-]+$/.test(r.rulesetName.split('/').at(-1)),'RULESET_SCOPE');
  names.add(r.rulesetName);
 }
 check(releases.some(r=>/^cloud\.firestore(?:\/\(default\))?$/.test(r.name.slice(('projects/'+P+'/releases/').length))),'FIRESTORE_RULES_MISSING');
 stage='rules_sources';
 for(const n of names){const r=await get(RULES+n);a.equal(r.name,n);check(Array.isArray(r.source?.files)&&r.source.files.length>0&&r.source.files.every(f=>typeof f.name==='string'&&typeof f.content==='string'),'RULESET_SOURCE');rulesets.push(r);}
 stage='auth_config';const config=await get(AUTH+'/config');a.equal(config.name,'projects/'+P+'/config');
 check(config.multiTenant?.allowTenants!==true,'TENANTS_OUT_OF_SCOPE');
 stage='auth_users';const users=await list(ACC,'users',{maxResults:'500'},'nextPageToken','nextPageToken');
 const ids=new Set();let hashCount=0,passwordProvider=0,missingHash=0,mfa=0;
 for(const u of users){
  check(typeof u.localId==='string'&&u.localId.length>0&&!ids.has(u.localId),'USER_UID');ids.add(u.localId);
  const ph=typeof u.passwordHash==='string'&&u.passwordHash.length>0&&u.passwordHash!=='REDACTED'&&Buffer.from(u.passwordHash,'base64').toString('utf8')!=='REDACTED';
  const pass=(u.providerUserInfo||[]).some(x=>x.providerId==='password');
  if(pass)passwordProvider++;
  if(ph){check(typeof u.salt==='string'&&u.salt.length>0,'HASH_SALT_MISSING');hashCount++;}
  if(pass&&!ph)missingHash++;
  if(Array.isArray(u.mfaInfo)&&u.mfaInfo.length)mfa++;
 }
 const h=config.signIn?.hashConfig||config.signIn?.email?.hashConfig;
 if(hashCount){
  check(h?.algorithm==='SCRYPT'&&typeof h.signerKey==='string'&&h.signerKey.length>0&&Number.isInteger(h.rounds)&&Number.isInteger(h.memoryCost),'HASH_CONFIG_INCOMPLETE');
 }
 // If a provider account lacks a password hash, preserve its UID/profile but do not certify password recovery.
 stage='auth_providers';const providers=await list(AUTH+'/defaultSupportedIdpConfigs','defaultSupportedIdpConfigs');
 const extra={};const providerErrors=[];
 // Optional enterprise provider metadata; unsupported on some standard Firebase projects.
 for(const kind of ['oauthIdpConfigs','inboundSamlConfigs']){
  try{extra[kind]=await list(AUTH+'/'+kind,kind);}catch(e){if(!/^HTTP_(400|403|404)$/.test(e.message))throw e;providerErrors.push(kind+':'+e.message);}
 }
 stage='metadata_comparison';
 const indexInfo=indexes.map(x=>({collection:x.name.split('/')[5],state:x.state,scope:x.queryScope,fields:x.fields}));
 const ruleRepo={firestore:'7bf30e5db4a67e4bd92114e3dc2615ba3d06bd98',storage:'d28f17cc0cd46417a1e343594d27bc8f0a04cec2'};
 const ruleMatches=[];
 for(const r of releases){
  const short=r.name.slice(('projects/'+P+'/releases/').length);
  const type=short.startsWith('cloud.firestore')?'firestore':short.startsWith('firebase.storage')||short.startsWith('cloud.storage')?'storage':null;
  if(!type)continue;
  const rs=rulesets.find(x=>x.name===r.rulesetName);
  const match=rs.source.files.some(f=>{const b=Buffer.from(f.content,'utf8');return crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')===ruleRepo[type];});
  ruleMatches.push({type,exact_git_blob_match:match});
 }
 const summary={users:users.length,password_provider:passwordProvider,password_hashes:hashCount,password_provider_without_hash:missingHash,users_with_mfa:mfa,hash_config_present:!!h?.signerKey,indexes:indexes.length,indexes_ready:indexes.filter(i=>i.state==='READY').length,field_overrides:fields.filter(x=>!x.name.endsWith('/__default__')&&x.indexConfig?.usesAncestorConfig===false).length,ttl:fields.filter(x=>x.ttlConfig).length,releases:releases.length,rulesets:rulesets.length,providers:providers.length,enterprise_provider_limits:providerErrors,rule_comparison:ruleMatches,index_definitions:indexInfo};
 return {format:'DFL_FIREBASE_COMPLEMENT_R15_V1',project:P,captured_at:new Date().toISOString(),summary,firestore:{database,indexes,fields},rules:{releases,rulesets},auth:{config,users,providers,...extra}};
}
async function main(){
 const p='/etc/dfl-backup/firestore-reader.json',st=fs.lstatSync(p);
 a(st.isFile()&&st.uid===0&&(st.mode&0o777)===0o600);
 const dest=process.argv[2];check(typeof dest==='string'&&dest.startsWith('/dev/shm/dfl-r15-'),'DEST');
 const data=await exportData(JSON.parse(fs.readFileSync(p,'utf8')));
 stage='pack';
 const raw=Buffer.from(JSON.stringify(data));check(raw.length<=LIMIT,'RAW_LIMIT');
 const gzip=zlib.gzipSync(raw,{level:9});check(gzip.length>0&&gzip.length<=3*1024*1024,'GZIP_LIMIT');
 check(zlib.gunzipSync(gzip).equals(raw),'ROUNDTRIP');
 fs.writeFileSync(dest,gzip,{mode:0o600,flag:'wx'});
 raw.fill(0);gzip.fill(0);
 console.log('DFL_R15_EXPORT_SUMMARY '+JSON.stringify(data.summary));
 console.log('DFL_R15_EXPORT_OK');
}
if(require.main===module)main().catch(e=>{const msg=String(e.message);console.error('DFL_R15_EXPORT_BLOCKED stage='+stage+' reason='+(/^(HTTP_\d{3}|IAM_(MISSING|EXCESS)_[a-zA-Z0-9_.]+|[A-Z0-9_]{1,80})$/.test(msg)?msg:'VALIDATION'));process.exitCode=1;});
module.exports={exportData};
