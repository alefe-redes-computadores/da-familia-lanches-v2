'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {dmarc,spf,fallback}=require('./dfl-public-domain-evidence.cjs');
const {classify,probe,KEEP,REVOKE,DENY}=require('./dfl-firebase-iam-revocation-proof.cjs');
const q=records=>({state:'ANSWER',records});
assert.equal(dmarc(q([])).state,'ABSENT');
assert.equal(dmarc({state:'UNKNOWN',records:[]}).state,'UNKNOWN');
assert.deepEqual(dmarc(q(['v=DMARC1; p=none; rua=mailto:test@example.invalid'])),{state:'PRESENT',policy:'none',aggregateReporting:true});
assert.equal(dmarc(q(['v=DMARC1; p=none; p=reject'])).state,'INVALID_POLICY');
assert.equal(dmarc(q(['v=DMARC1; p=none','v=DMARC1; p=reject'])).state,'MULTIPLE_POLICY_RECORDS');
assert.equal(spf(q(['v=spf1 -all','other'])).state,'ONE_RECORD');
assert.equal(spf(q(['v=spf1 -all','v=spf1 ~all'])).state,'MULTIPLE_RECORDS');
const plain=fallback({status:200,headers:{},body:'<meta name="robots" content="noindex,nofollow"><article data-product>'},{status:404,headers:{},body:''});
assert.equal(plain.products,1);assert.equal(plain.noindexMeta,true);assert.equal(plain.securityHeaders.csp,false);assert.equal(plain.robotsTxt.textFile,false);
assert.equal(classify(KEEP).ok,true);
for(const p of [...REVOKE,...DENY])assert.equal(classify([...KEEP,p]).ok,false);
assert.equal(classify(KEEP.slice(1)).ok,false);
(async()=>{
 const private_key=crypto.generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs8',format:'pem'});
 const calls=[];
 const r=await probe({type:'service_account',project_id:'da-familia-lanches',client_email:'dfl-backup-360@da-familia-lanches.iam.gserviceaccount.com',private_key},async(url,options)=>{
  calls.push(url);assert.equal(options.method,'POST');assert.equal(options.redirect,'error');
  if(calls.length===1){assert.equal(url,'https://oauth2.googleapis.com/token');assert.match(options.body.get('assertion'),/^[\w-]+\.[\w-]+\.[\w-]+$/);return Response.json({access_token:'synthetic'});}
  assert.equal(url,'https://cloudresourcemanager.googleapis.com/v3/projects/da-familia-lanches:testIamPermissions');
  assert.deepEqual(JSON.parse(options.body).permissions,[...KEEP,...REVOKE,...DENY]);
  assert.equal(options.headers.Authorization,'Bearer synthetic');
  return Response.json({permissions:KEEP});
 });
 assert.equal(r.ok,true);assert.equal(calls.length,2);
 console.log('DFL_FINAL_EVIDENCE_POLICY_PASS: read-only endpoints, missing evidence and excess permissions fail closed');
})().catch(e=>{console.error(e);process.exitCode=1;});
