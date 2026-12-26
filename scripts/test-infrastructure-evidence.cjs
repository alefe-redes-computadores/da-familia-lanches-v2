'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const load=(p,imports)=>{const m={exports:{}};const c=ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('require','module','exports',c)(k=>{assert.ok(Object.hasOwn(imports,k),k);return imports[k]},m,m.exports);return m.exports};
const now=new Date('2026-12-06T16:00:00Z');let reads=[],stale=false,failed=false;
const db={doc:p=>({get:async()=>{reads.push(p);if(failed&&p.includes('catalog'))throw Error('synthetic');return {exists:true,data:()=>p.includes('catalog')?{generatedAt:new Date(now.getTime()-(stale?7200000:1000)).toISOString(),products:[],addons:[],categories:[],secret:'never-return'}:{reserved:5,secret:'never-return'}}}})};
const evidence=load('src/lib/integration/server/infrastructureEvidence.ts',{'server-only':{},'@/lib/integration/server/admin':{adminDb:db},'@/lib/customerEmail/policy':{orderMailEnabled:()=>true,retentionConfig:()=>({}),EMAIL_LIMITS:{day:80,month:2400}},'@/lib/customerPush/policy':{pushConfig:()=>({pilotOnly:true,privateKey:'never-return'})},'@/lib/integration/server/r2Media':{r2Config:()=>null,configuredCdnOrigin:()=>null}});
let claims=null,authCalls=0;
const api=load('src/app/api/admin/infrastructure-health/route.ts',{'next/server':{NextResponse:{json:(b,o)=>({body:b,...o})}},'@/lib/integration/server/adminAuth':{adminAuth:{verifyIdToken:async(token,revoked)=>{authCalls++;assert.equal(revoked,true);return claims;}}},'@/lib/adminAuthorization':{isAdminEmail:e=>e==='admin@example.invalid'},'@/lib/integration/server/adminReader':{isAdminReader:async c=>c.email==='admin@example.invalid'},'@/lib/integration/server/infrastructureEvidence':{readInfrastructureEvidence:()=>evidence.readInfrastructureEvidence(now)}});
const req=token=>({headers:new Headers(token?{authorization:'Bearer '+token}:{})});
(async()=>{
 assert.equal((await api.GET(req())).status,401);assert.equal(reads.length,0);assert.equal(authCalls,0);
 claims={email:'admin@example.invalid',email_verified:false};assert.equal((await api.GET(req('test'))).status,403);assert.equal(reads.length,0);
 claims={email:'other@example.invalid',email_verified:true};assert.equal((await api.GET(req('test'))).status,403);
 claims={email:'admin@example.invalid',email_verified:true};const r=await api.GET(req('test'));assert.equal(r.status,200);assert.match(r.headers['Cache-Control'],/no-store/);assert.equal(reads.length,3);assert.equal(r.body.providerHealthVerified,false);assert.ok(!JSON.stringify(r.body).includes('never-return'));
 const byId=id=>r.body.rows.find(x=>x.id===id);assert.equal(byId('catalog').state,'verified');assert.equal(byId('email').state,'configured');assert.equal(byId('external').state,'unknown');assert.equal(byId('quota').state,'unknown');assert.match(byId('push').detail,/Piloto restrito/);
 stale=true;assert.equal((await evidence.readInfrastructureEvidence(now)).rows[0].state,'stale');
 failed=true;assert.equal((await evidence.readInfrastructureEvidence(now)).rows[0].state,'unknown');
 console.log('INFRASTRUCTURE_EVIDENCE_PASS: verified Admin only, three bounded reads, no secrets, stale/unknown distinct, configuration is not delivery');
})().catch(e=>{console.error(e);process.exitCode=1});
