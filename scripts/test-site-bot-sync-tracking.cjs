'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),crypto=require('node:crypto');
const base='docs/integration/bot-sync-360/tracking-provider/';
const load=(file,req,globals={})=>{
 const m={exports:{}};const out=ts.transpileModule(fs.readFileSync(base+file,'utf8'),{fileName:file.replace(/\.txt$/,''),compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert(!(out.diagnostics||[]).some(d=>d.category===ts.DiagnosticCategory.Error));
 new Function('require','module','exports',...Object.keys(globals),out.outputText)(req,m,m.exports,...Object.values(globals));return m.exports;
};
const policy=load('policy.ts.txt',()=>{throw Error('unexpected dependency')});
const policySource=fs.readFileSync(base+'policy.ts.txt','utf8');
const prefix=policySource.match(/const prefix='([^']+)'/)[1];
const body={contract:'dfl.tracking.provider.v1',version:1,action:'send_tracking_initial',canonical_order_key:'site:SYNTHETIC_TRACK',recipient_e164:'+5534987654321',tracking_link:prefix+'a'.repeat(43),expires_at:new Date(Date.now()+60*60000).toISOString()};
async function run(opts={}){
 let handler,calls=0,rpcs=[],providerBody=null,authorityCalls=0;
 const requestBody={...body,...(opts.manual?{canonical_order_key:'entregas:dfl-fixture-tracking-0001'}:{})};
 const env={DFL_BOT_ROLLOUT_MODE:'general',DFL_BOT_GENERAL_RELEASE:'true',DFL_TRACKING_HANDOFF_SHARED_SECRET:'fixture-shared-secret-12345678901234567890',DFL_TRACKING_HANDOFF_SITE_APIKEY:'sb_secret_fixture_only_1234567890123456789',DFL_BOT_SHARED_FENCE_ENABLED:'true',DFL_TRACKING_HANDOFF_ENABLED:'true',DFL_TRACKING_HANDOFF_KILL_SWITCH:'false',DFL_MESSAGING_WORKER_TOKEN:'fixture-worker-token-1234567890',DFL_TRACKING_ORDER_HMAC_KEY:'fixture-worker-token-1234567890',SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture',DFL_EVOLUTION_API_URL:'https://provider.invalid',DFL_EVOLUTION_INSTANCE:'dfl-fixture',DFL_EVOLUTION_API_KEY:'fixture-dfl-key',EVOLUTION_API_URL:'https://finance.invalid',EVOLUTION_INSTANCE:'finance-fixture',EVOLUTION_API_KEY:'fixture-finance-key',...opts.env};
 const db={rpc:async(name,args)=>{
  rpcs.push({name,args});assert(!JSON.stringify(args).includes(body.tracking_link));assert(!JSON.stringify(args).includes(body.recipient_e164));
  if(name==='dfl_bot_reserve_send_v1'){assert.equal(args.p_order_key,requestBody.canonical_order_key);assert.match(args.p_tracking_key,/^[a-f0-9]{64}$/);return {data:opts.reserve||'RESERVED',error:null};}
  assert.equal(name,'dfl_bot_settle_tracking_v1');return {data:!opts.settleFailure,error:null};
 }};
 const fakeFetch=async(url,init)=>{const hostname=new URL(url).hostname;
 if(['dafamilialanches.com.br','dafamilialanches.vercel.app','dfl-entregas.vercel.app'].includes(hostname)){
  authorityCalls++;const q=JSON.parse(init.body);
  assert.equal(q.eventType,'tracking.initial');assert.equal(q.source,opts.manual?'manual':'site');assert.equal(q.orderId,opts.manual?requestBody.canonical_order_key:requestBody.canonical_order_key.slice(5));assert(!JSON.stringify(q).includes(body.tracking_link));
  return Response.json({ok:true,allowed:!opts.revoked});
 }
 assert.equal(hostname,'provider.invalid');calls++;providerBody=JSON.parse(init.body);assert.equal(providerBody.linkPreview,false);assert.equal(init.redirect,'error');if(opts.timeout)throw Error('timeout');return Response.json(opts.noReceipt?{}:{key:{id:'tracking-receipt-fixture'}});};
 load('index.ts.txt',id=>id==='npm:@supabase/supabase-js@2.75.0'?{createClient:()=>db}:id==='./policy.ts'?policy:(()=>{throw Error(id)})(),{Deno:{env:{get:k=>env[k]},serve:f=>{handler=f}},fetch:fakeFetch,crypto:crypto.webcrypto,console:{info(){}}});
 const request=new Request('https://fixture.invalid',{method:'POST',headers:{'content-type':'application/json','x-dfl-tracking-provider-secret':opts.badAuth?'bad':env.DFL_TRACKING_HANDOFF_SHARED_SECRET,apikey:env.DFL_TRACKING_HANDOFF_SITE_APIKEY},body:JSON.stringify(requestBody)});
 const response=await handler(request);return {status:response.status,data:await response.json(),calls,rpcs,providerBody,authorityCalls};
}
(async()=>{
 let x=await run();assert.equal(x.status,200);assert.equal(x.data.result,'accepted_by_provider');assert.equal(x.data.customer_delivery_confirmed,false);assert.equal(x.calls,1);assert.equal(x.rpcs.length,2);assert.equal(x.rpcs[1].args.p_receipt,'tracking-receipt-fixture');
 for(const reserve of ['ALREADY_RESERVED','LEGACY_RECEIPT_OR_UNCERTAINTY','INVALID_TRACKING_ID']){x=await run({reserve});assert.equal(x.calls,0);assert.equal(x.rpcs.length,1);}
 x=await run({manual:true});assert.equal(x.status,200);assert.equal(x.authorityCalls,1);assert.equal(x.calls,1);
 for(const manual of [false,true]){x=await run({revoked:true,manual});assert.equal(x.status,403);assert.equal(x.calls,0);assert.equal(x.rpcs.length,0);}
 x=await run({timeout:true});assert.equal(x.data.result,'delivery_uncertain');assert.equal(x.rpcs[1].args.p_state,'delivery_uncertain');
 x=await run({noReceipt:true});assert.equal(x.data.result,'delivery_uncertain');assert.equal(x.rpcs[1].args.p_receipt,null);
 x=await run({settleFailure:true});assert.equal(x.status,503);assert.equal(x.calls,1);
 for(const env of [{DFL_BOT_SHARED_FENCE_ENABLED:'false'},{DFL_EVOLUTION_API_URL:'',DFL_EVOLUTION_INSTANCE:'',DFL_EVOLUTION_API_KEY:''},{DFL_TRACKING_HANDOFF_KILL_SWITCH:'true'}]){x=await run({env});assert.equal(x.calls,0);assert.equal(x.rpcs.length,0);}
 x=await run({badAuth:true});assert.equal(x.status,401);assert.equal(x.calls,0);
 const oldHash=(await run()).rpcs[0].args.p_tracking_key;
 assert.equal(oldHash,crypto.createHmac('sha256','fixture-worker-token-1234567890').update('r28|'+body.canonical_order_key).digest('hex'));
 x=await run({env:{DFL_MESSAGING_WORKER_TOKEN:'fixture-new-worker-token-9876543210'}});assert.equal(x.calls,1);assert.equal(x.rpcs[0].args.p_tracking_key,oldHash);
 for(const key of ['', 'too-short', 'x'.repeat(513)]){x=await run({env:{DFL_TRACKING_ORDER_HMAC_KEY:key}});assert.equal(x.status,503);assert.equal(x.calls,0);assert.equal(x.rpcs.length,0);assert.equal(x.authorityCalls,0);}
 x=await run({reserve:'LEGACY_RECEIPT_OR_UNCERTAINTY',env:{DFL_MESSAGING_WORKER_TOKEN:'fixture-new-worker-token-9876543210'}});assert.equal(x.calls,0);assert.equal(x.rpcs[0].args.p_tracking_key,oldHash);
 console.log('BOT TRACKING ROTATION PASS: stable historical reservation key, no silent fallback, fails closed without key.');
 const canaryEnv={DFL_BOT_ROLLOUT_MODE:'canary',DFL_BOT_GENERAL_RELEASE:'false',DFL_BOT_CANARY_PHONE:body.recipient_e164,DFL_BOT_CANARY_ORDER_IDS:body.canonical_order_key.slice(5),DFL_SITE_MESSAGING_AUTHORITY_URL:'https://dafamilialanches.vercel.app/api/integration/messaging-recipient-check'};
 x=await run({env:canaryEnv});assert.equal(x.calls,1);assert.equal(x.authorityCalls,1);
 for(const env of [{DFL_BOT_ROLLOUT_MODE:''},{DFL_BOT_ROLLOUT_MODE:'general',DFL_BOT_GENERAL_RELEASE:'false'},{...canaryEnv,DFL_BOT_CANARY_PHONE:'+5534999999275'},{...canaryEnv,DFL_BOT_CANARY_ORDER_IDS:'OTHER_SYNTHETIC'},{...canaryEnv,DFL_BOT_CANARY_PHONE:''},{...canaryEnv,DFL_SITE_MESSAGING_AUTHORITY_URL:'https://foreign.invalid/api/integration/messaging-recipient-check'}]){
   x=await run({env});assert.equal(x.calls,0);assert.equal(x.rpcs.length,0);assert.equal(x.authorityCalls,0);
 }
 x=await run({manual:true,env:canaryEnv});assert.equal(x.calls,0);assert.equal(x.rpcs.length,0);
 x=await run({manual:true,env:{...canaryEnv,DFL_BOT_CANARY_ORDER_IDS:'entregas:dfl-fixture-tracking-0001'}});assert.equal(x.calls,1);
 console.log('BOT CANARY TRACKING PASS: hold default, exact owner/order, approved authority alias, no foreign provider POST.');
 console.log('BOT TRACKING PASS: real handler, shared reservation, no persisted token, no Finance fallback, provider receipt/uncertainty.');
})().catch(e=>{console.error(e);process.exitCode=1});
