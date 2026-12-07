'use strict';
// Read-only IAM revocation proof for the existing R15 service account. Run only on the DFL VPS.
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const PROJECT='da-familia-lanches',EMAIL='dfl-backup-360@'+PROJECT+'.iam.gserviceaccount.com';
const KEY='/etc/dfl-backup/firestore-reader.json';
const KEEP=['datastore.entities.get','datastore.entities.list'];
const REVOKE=['firebaseauth.users.get','firebaseauth.configs.get','firebaseauth.configs.getHashConfig','firebaserules.releases.list','firebaserules.rulesets.get'];
const DENY=['datastore.entities.create','datastore.entities.update','datastore.entities.delete','datastore.indexes.create','datastore.indexes.delete','firebaseauth.users.create','firebaseauth.users.update','firebaseauth.users.delete','firebaseauth.configs.update','firebaserules.rulesets.create','firebaserules.releases.update','resourcemanager.projects.setIamPolicy','iam.serviceAccountKeys.create'];
function classify(grants){
 if(!Array.isArray(grants)||grants.some(x=>typeof x!=='string'))throw Error('IAM_RESPONSE');
 const rows=[...KEEP,...REVOKE,...DENY].map(permission=>({permission,expected:KEEP.includes(permission)?'GRANTED':'NOT_GRANTED',actual:grants.includes(permission)?'GRANTED':'NOT_GRANTED'}));
 return {ok:rows.every(x=>x.expected===x.actual),rows};
}
async function request(url,opts,transport=fetch){
 const r=await transport(url,{...opts,redirect:'error',signal:AbortSignal.timeout(25000)});
 if(!r.ok){await r.body?.cancel().catch(()=>{});throw Error('HTTP_'+r.status);}
 if(!r.body)throw Error('EMPTY_RESPONSE');
 const reader=r.body.getReader(),chunks=[];let bytes=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>65536){await reader.cancel();throw Error('BODY_LIMIT');}chunks.push(Buffer.from(value));}}
 finally{reader.releaseLock();}
 return JSON.parse(Buffer.concat(chunks,bytes).toString('utf8'));
}
async function probe(k,transport=fetch){
 assert.equal(k.type,'service_account');assert.equal(k.project_id,PROJECT);assert.equal(k.client_email,EMAIL);
 const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),now=Math.floor(Date.now()/1000);
 const jwt=enc({alg:'RS256',typ:'JWT'})+'.'+enc({iss:EMAIL,scope:'https://www.googleapis.com/auth/cloud-platform',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+300});
 const signature=crypto.sign('RSA-SHA256',Buffer.from(jwt),k.private_key).toString('base64url');
 const token=await request('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:jwt+'.'+signature})},transport);
 if(typeof token.access_token!=='string'||!token.access_token)throw Error('TOKEN_MISSING');
 const iam=await request('https://cloudresourcemanager.googleapis.com/v3/projects/'+PROJECT+':testIamPermissions',{method:'POST',headers:{Authorization:'Bearer '+token.access_token,'Content-Type':'application/json'},body:JSON.stringify({permissions:[...KEEP,...REVOKE,...DENY]})},transport);
 return classify(iam.permissions??[]);
}
async function main(){
 if(process.getuid?.()!==0)throw Error('ROOT_REQUIRED');
 const st=fs.lstatSync(KEY);
 if(!st.isFile()||st.uid!==0||(st.mode&0o777)!==0o600||st.size>65536)throw Error('KEY_FILE_PERMISSIONS');
 const data=await probe(JSON.parse(fs.readFileSync(KEY,'utf8')));
 console.log(JSON.stringify({checkedAt:new Date().toISOString(),...data},null,2));
 console.log(data.ok?'DFL_IAM_REVOCATION_PROOF_OK':'DFL_IAM_REVOCATION_PROOF_PENDING');
 if(!data.ok)process.exitCode=2;
}
if(require.main===module)main().catch(e=>{const m=String(e.message);console.error('DFL_IAM_REVOCATION_PROBE_BLOCKED',/^(HTTP_\d{3}|[A-Z0-9_]{1,50})$/.test(m)?m:'VALIDATION');process.exitCode=1;});
module.exports={classify,probe,KEEP,REVOKE,DENY};
