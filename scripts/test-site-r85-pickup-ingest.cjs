'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const read=p=>fs.readFileSync(p,'utf8');
function compile(p){const c=ts.transpileModule(read(p),{fileName:p.replace(/\.txt$/,''),compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});assert(!(c.diagnostics||[]).some(d=>d.category===ts.DiagnosticCategory.Error));return c.outputText;}
const env={DFL_MESSAGING_INGEST_TOKEN:'fixture',DFL_MANUAL_PICKUP_INGEST_ENABLED:'true',DFL_MANUAL_PICKUP_INGEST_KILL_SWITCH:'false'};
const rows=new Map();let handler;
const db={from:name=>{assert.equal(name,'dfl_messaging_outbox');return {insert:row=>({select:()=>({single:async()=>{const key=row.source+'|'+row.source_event_id;if(rows.has(key))return {error:{code:'23505'}};rows.set(key,row);return {data:{id:'fixture-'+rows.size,status:row.status},error:null}}})})}}};
const m={exports:{}};
new Function('require','module','exports','Deno','console',compile('docs/integration/r85-worker/ingest.ts.txt'))(id=>{assert.equal(id,'https://esm.sh/@supabase/supabase-js@2');return {createClient:()=>db}},m,m.exports,{env:{get:k=>env[k]},serve:f=>{handler=f}},{error(){}});
const policy={exports:{}};
new Function('module','exports',compile('src/lib/messaging/r33ManualPickupPolicy.ts'))(policy,policy.exports);
const now=Date.now(),iso=offset=>new Date(now+offset).toISOString(),id='dfl-12345678-1234-1234-1234-123456789abc',key='a'.repeat(64);
const p={delivery_id:id,fulfillment_mode:'pickup',manual_pickup_v1:true,manual_messaging_opt_in_v1:true,notify_whatsapp:true,created_at:iso(-5000),transition_key:key};
const fixtures=[['order.created','created_at',{...p,completed:false}],['order.production','preparation_started_at',{...p,completed:false,preparation_started_at:iso(-4000)}],['order.ready','pickup_ready_at',{...p,completed:false,pickup_ready_at:iso(-3000)}],['order.pickup_completed','completed_at',{...p,completed:true,preparation_started_at:iso(-4000),pickup_ready_at:iso(-3000),completed_at:iso(-1000)}]];
const post=(body,token='fixture')=>handler(new Request('https://fixture.invalid',{method:'POST',headers:{'x-dfl-messaging-token':token},body:JSON.stringify(body)}));
(async()=>{
 for(const [event,field,payload] of fixtures){
  const body={source:'manual',event_type:event,order_id:'entregas:'+id,event_id:'manual-msg-v2__'+event+'__'+id+'__'+key,occurred_at:payload[field],customer_phone:'5534999999275',payload};
  assert(policy.exports.r33ValidManualPickup(body,now),event);
  let res=await post(body);assert.equal(res.status,202,event+': '+await res.clone().text());assert.equal((await res.json()).queued,true);
  res=await post(body);assert.equal(res.status,200);assert.equal((await res.json()).duplicate,true);
  for(const patch of [{notify_whatsapp:false},{manual_messaging_opt_in_v1:false},{transition_key:'b'.repeat(64)},{fulfillment_mode:'delivery'}]){
   res=await post({...body,payload:{...payload,...patch}});assert.equal(res.status,422,event+' rejects '+JSON.stringify(patch));
  }
  env.DFL_MANUAL_PICKUP_INGEST_KILL_SWITCH='true';assert.equal((await post(body)).status,403);env.DFL_MANUAL_PICKUP_INGEST_KILL_SWITCH='false';
  assert.equal((await post(body,'wrong')).status,401);
  if(event==='order.pickup_completed'){assert.equal((await post({...body,source:'site'})).status,422);assert.equal((await post({...body,payload:{...payload,pickup_ready_at:undefined}})).status,422);}
 }
 assert.equal(rows.size,4);
 // BOT-01: national DDD 55 is not a country prefix.
 const phoneCases=[['(55) 98765-4321','5555987654321'],['55987654321','5555987654321'],['+55 (55) 98765-4321','5555987654321'],['+55 (34) 98765-4321','5534987654321'],['(34) 3456-7890','553434567890'],['+1 5551234567',null],['+55 349876543',null],['(55) 34987654321',null],['+55 (34) 99999-9999',null]];
 for(const [index,[input,expected]] of phoneCases.entries()){
   const id='SYNTHETIC_PHONE_'+index;
   const res=await post({source:'site',event_type:'order.created',order_id:id,event_id:id,customer_phone:input,payload:{fulfillment_mode:'delivery'}});
   assert.equal(res.status,expected?202:400,'BOT-01 phone case '+index);
   if(expected)assert.equal(rows.get('site|msg-v2__order.created__'+id).customer_phone,expected);
 }
 // Recovery must be a new explicit stage, not a bypass of the pickup/route gates.
 const recoveryKey='b'.repeat(64),revision='bot-v1-aaaaaaaaaaaaaaaa';
 const recovery={source:'manual',event_type:'order.production',order_id:'entregas:'+id,event_id:'bot-recovery-v1__order.production__'+id+'__'+recoveryKey,occurred_at:iso(-4000),customer_phone:'5534999999275',payload:{bot_recovery_v1:true,recovery_key:recoveryKey,manual_contact_revision:revision,delivery_id:id,origin:'keeta',fulfillment_mode:'external_delivery',stage_occurred_at:iso(-4000),recovery_requested_at:iso(0),manual_messaging_opt_in_v1:true,notify_whatsapp:true,completed:false}};
 assert.equal((await post(recovery)).status,403,'recovery OFF by default');
 Object.assign(env,{DFL_BOT_RECOVERY_ENABLED:'true',DFL_BOT_MARKETPLACE_KITCHEN_ENABLED:'true',DFL_MANUAL_MESSAGING_KILL_SWITCH:'false'});
 assert.equal((await post(recovery)).status,202,'explicit recovery accepted');
 assert.equal((await post(recovery)).status,200,'same request deduplicated');
 assert.equal((await post({...recovery,payload:{...recovery.payload,manual_contact_revision:''}})).status,403);
 assert.equal((await post({...recovery,event_type:'delivery.started',event_id:recovery.event_id.replace('order.production','delivery.started')})).status,403,'external logistics forbidden');
 const siteCompleted={source:'site',event_type:'order.pickup_completed',order_id:'SITE_PICKUP_SYNTHETIC',event_id:'site-completed',customer_phone:'5534999999275',payload:{site_pickup_completed_v1:true,fulfillment_mode:'pickup'}};
 assert.equal((await post(siteCompleted)).status,422);env.DFL_BOT_SITE_PICKUP_COMPLETION_ENABLED='true';
 assert.equal((await post(siteCompleted)).status,202);assert.equal((await post(siteCompleted)).status,200);
 console.log('BOT RECOVERY INGEST PASS: feature gates, explicit revision, duplicate and external logistics denial.');
 console.log('BOT-01: DDD 55, colagem internacional, fixo, rejeição de país/truncamento/repetição no handler real.');
 console.log('R85 INGEST: four actual Deno phases, idempotence, evidence, opt-in, token and kill switch, synthetic only.');
})().catch(e=>{console.error(e);process.exitCode=1});
