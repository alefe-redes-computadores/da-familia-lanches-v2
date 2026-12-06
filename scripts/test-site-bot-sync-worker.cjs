'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),crypto=require('node:crypto');
const source=fs.readFileSync(process.env.DFL_WORKER_FIXTURE_SOURCE||'docs/integration/bot-sync-360/worker.ts.txt','utf8');
const compiled=ts.transpileModule(source,{fileName:'worker.ts',compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
assert(!(compiled.diagnostics||[]).some(d=>d.category===ts.DiagnosticCategory.Error));
const now=new Date(),at=now.toISOString(),stale=new Date(now.getTime()-6*60000).toISOString();
const base={id:'fixture-row',source:'site',source_event_id:'fixture-event',event_type:'order.ready',order_id:'SITE_SYNTHETIC_01',customer_phone:'5534999999275',customer_name:'Fixture',payload:{fulfillment:'delivery',source_event_type:'order.updated',source_event_occurred_at:at},attempts:0,status:'pending',next_attempt_at:new Date(now.getTime()-1000).toISOString(),created_at:at};
async function run(opts={}){
 let handler,providerCalls=0,authorityCalls=0,providerText='';const rows=[{...structuredClone(base),...opts.row},...(opts.extraRows||[])];const reserved=new Map(opts.reserved||[]);let fenceCalls=0;const sendStates=new Map();
 const env={DFL_BOT_ROLLOUT_MODE:'general',DFL_BOT_GENERAL_RELEASE:'true',DFL_MESSAGING_ACTIVE:'true',DFL_MESSAGING_WORKER_TOKEN:'fixture-worker-token',SUPABASE_URL:'https://fixture.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture',
    DFL_ENTREGAS_MESSAGING_AUTHORITY_URL:'https://dfl-entregas.vercel.app/api/integration/bot-recipient-check',DFL_EVOLUTION_API_URL:'https://provider.invalid',DFL_EVOLUTION_INSTANCE:'dfl-fixture',DFL_EVOLUTION_API_KEY:'fixture-api-key',EVOLUTION_API_URL:'https://finance.invalid',EVOLUTION_INSTANCE:'finance-fixture',EVOLUTION_API_KEY:'finance-fixture',...opts.env};
 let settleFailed=false;
 const db={rpc:async(name,args)=>{
  if(name==='dfl_bot_begin_send_v1'){
    const row=rows.find(r=>r.id===args.p_id&&r.locked_by===args.p_lock&&r.status==='processing');
    if(!row||opts.beginBlocked||sendStates.get(row.id)!=='reserved')return {data:false,error:null};
    sendStates.set(row.id,'attempt_started');return {data:true,error:null};
  }
  if(name==='dfl_bot_settle_send_v1'){
    if(sendStates.get(args.p_id)!=='attempt_started')return {data:false,error:null};
    if(args.p_state==='accepted_by_provider'){
      assert.equal(args.p_receipt,'receipt-fixture');
      if(opts.settleFailure)return {data:false,error:{code:'fixture'}};
      const target=rows.find(row=>row.id===args.p_id);Object.assign(target,{status:'sent',provider_message_id:args.p_receipt,last_error:null,locked_by:null,locked_at:null});
    }
    sendStates.set(args.p_id,args.p_state);return {data:true,error:null};
  }
  assert.equal(name,'dfl_bot_reserve_send_v1');fenceCalls++;
  if(opts.fenceError)return {data:null,error:{code:'fixture'}};
  const row=rows.find(r=>r.id===args.p_id&&r.locked_by===args.p_lock&&r.status==='processing');
  if(!row)return {data:'LOCK_LOST',error:null};
  const stage=['delivery.completed','order.pickup_completed'].includes(row.event_type)?'completed':row.event_type;
  const key=row.order_id+'|'+stage;
  if(reserved.has(key))return {data:'ALREADY_RESERVED',error:null};
  reserved.set(key,row.id);sendStates.set(row.id,'reserved');return {data:'RESERVED',error:null};
 },from:name=>{
  assert.equal(name,'dfl_messaging_outbox');
  let patch=null,filters=[],limit=Infinity,single=false,select=false;
  const q={update:v=>(patch=v,q),eq:(k,v)=>(filters.push(r=>r[k]===v),q),lt:(k,v)=>(filters.push(r=>typeof r[k]==='string'&&r[k]<v),q),
    lte:(k,v)=>(filters.push(r=>typeof r[k]==='string'&&r[k]<=v),q),in:(k,v)=>(filters.push(r=>v.includes(r[k])),q),
    contains:(k,v)=>(filters.push(r=>Object.entries(v).every(([key,val])=>r[k]?.[key]===val)),q),order:()=>q,limit:n=>(limit=n,q),
    select:()=>{select=true;return q;},maybeSingle:()=>{single=true;return q;},
    then:(yes,no)=>Promise.resolve().then(()=>{
      const matches=rows.filter(r=>filters.every(fn=>fn(r))).slice(0,limit);
      if(patch?.status==='sent'&&opts.settleFailure&&!settleFailed){settleFailed=true;return {data:null,error:{message:'write failed'}};}
      if(patch)for(const row of matches)Object.assign(row,patch);
      const data=single?(matches[0]?structuredClone(matches[0]):null):select||!patch?structuredClone(matches):null;
      return {data,error:null};
    }).then(yes,no)};
  return q;
 }};
 const fakeFetch=async (url,init)=>{
  const u=new URL(url);
  if(['dafamilialanches.com.br','dafamilialanches.vercel.app'].includes(u.hostname)){
    authorityCalls++;assert.equal(u.pathname,'/api/integration/messaging-recipient-check');assert.equal(init.headers['x-dfl-messaging-worker-token'],env.DFL_MESSAGING_WORKER_TOKEN);
    const p=JSON.parse(init.body);assert.equal(p.orderId,base.order_id);assert.equal(p.phone,base.customer_phone);
    if(opts.authorityError)throw Error('unreachable');
    return Response.json({ok:true,allowed:!opts.block,payment_confirmed:opts.paid===true,payment_method:"pix",...(opts.pixAck||{}),...(opts.block?{reason:'R85_CONTACT_REVISION_CHANGED'}:{})});
  }
  if(u.hostname==='dfl-entregas.vercel.app'){
    authorityCalls++;assert.equal(u.pathname,'/api/integration/bot-recipient-check');
    const payload=JSON.parse(init.body);assert.equal(payload.source,'manual');assert(payload.orderId.startsWith('entregas:'));
    return Response.json({ok:true,allowed:!opts.manualBlock,payment_confirmed:opts.paid===true,payment_method:"pix",...(opts.pixAck||{}),...(opts.manualBlock?{reason:'CONTACT_CHANGED'}:{})});
  }
  assert.equal(u.hostname,'provider.invalid','Finance credential fallback forbidden');
  assert.equal(u.pathname,'/message/sendText/dfl-fixture');providerCalls++;
  const body=JSON.parse(init.body);providerText=body.text;assert.equal(body.linkPreview,false);assert.equal(init.redirect,'error');assert(init.signal);
  if(opts.timeout)throw Error('timeout');
  if(opts.http400)return Response.json({error:'invalid number'},{status:400});
  return Response.json(opts.noReceipt?{}:{key:{id:'receipt-fixture'}});
 };
 const m={exports:{}};
 const deno={env:{get:k=>env[k]},serve:fn=>{handler=fn}};
 new Function('require','module','exports','Deno','fetch','crypto','console',compiled.outputText)(id=>{if(id==='https://esm.sh/@supabase/supabase-js@2')return {createClient:()=>db};throw Error(id)},m,m.exports,deno,fakeFetch,crypto.webcrypto,{error(){},log(){},warn(){}});
 assert.equal(typeof handler,'function');
 const request=new Request('https://fixture.invalid',{method:'POST',headers:{'x-dfl-messaging-worker-token':env.DFL_MESSAGING_WORKER_TOKEN}});
 const response=await handler(request);
 return {row:rows[0],rows,providerCalls,authorityCalls,fenceCalls,reserved,sendStates,providerText,response:await response.json(),status:response.status,handler,request};
}
(async()=>{
 let r=await run();assert.equal(r.row.status,'sent');assert.equal(r.row.provider_message_id,'receipt-fixture');assert.equal(r.providerCalls,1);assert.equal(r.authorityCalls,1);assert.equal(r.response.sent,1);assert.equal(r.sendStates.get(base.id),'accepted_by_provider');
 const oldPix={...base.payload,payment_method:'pix',is_paid:false,payment_state:'pending',total:50};
 r=await run({row:{event_type:'order.created',payload:oldPix},paid:true});assert.equal(r.row.status,'sent');assert.match(r.providerText,/Pix · pago/);assert.doesNotMatch(r.providerText,/maquininha|Pix na entrega/i);assert.equal(r.row.payload.payment_state,'paid');
 r=await run({row:{event_type:'order.created',payload:oldPix}});assert.equal(r.row.status,'sent');assert.match(r.providerText,/Pix na entrega/);
 r=await run({block:true});assert.equal(r.row.status,'dead_letter');assert.equal(r.row.last_error,'R85_CONTACT_REVISION_CHANGED');assert.equal(r.providerCalls,0);
 r=await run({authorityError:true});assert.equal(r.row.status,'pending');assert.equal(r.providerCalls,0);
 r=await run({noReceipt:true});assert.equal(r.row.status,'dead_letter');assert.equal(r.providerCalls,1);assert.equal(r.row.provider_message_id,null);
 await r.handler(r.request);assert.equal(r.row.status,'dead_letter');
 r=await run({timeout:true});assert.equal(r.row.status,'dead_letter');assert.equal(r.providerCalls,1);assert.equal(r.sendStates.get(base.id),'delivery_uncertain');
 r=await run({settleFailure:true});assert.equal(r.row.status,'dead_letter');assert.equal(r.providerCalls,1);assert.equal(r.response.sent,0);assert.equal(r.sendStates.get(base.id),'delivery_uncertain');
 r=await run({http400:true});assert.equal(r.row.last_error,'EVOLUTION_HTTP_400_RECIPIENT_REJECTED');assert.equal(r.row.status,'dead_letter');
 r=await run({row:{status:'processing',locked_at:stale,locked_by:'old-lock'}});assert.equal(r.row.status,'dead_letter');assert.equal(r.providerCalls,0);
 r=await run({env:{DFL_EVOLUTION_API_URL:'',DFL_EVOLUTION_API_KEY:'',DFL_EVOLUTION_INSTANCE:''}});assert.equal(r.providerCalls,0);assert.equal(r.row.status,'dead_letter');
 r=await run({env:{DFL_MESSAGING_ACTIVE:'false'}});assert.equal(r.providerCalls,0);assert.equal(r.authorityCalls,0);
 const pickupId='dfl-12345678-1234-1234-1234-123456789abc',key='a'.repeat(64),pickupEnv={DFL_MANUAL_PICKUP_WORKER_ENABLED:'true',DFL_MANUAL_PICKUP_WORKER_KILL_SWITCH:'false'};
 const created=new Date(now.getTime()-5000).toISOString(),prep=new Date(now.getTime()-4000).toISOString(),ready=new Date(now.getTime()-3000).toISOString();
 const p={delivery_id:pickupId,fulfillment_mode:'pickup',manual_pickup_v1:true,manual_messaging_opt_in_v1:true,notify_whatsapp:true,created_at:created,transition_key:key};
 for(const [event,payload] of [['order.created',{...p,completed:false}],['order.production',{...p,preparation_started_at:prep,completed:false}],['order.ready',{...p,pickup_ready_at:ready,completed:false}],['order.pickup_completed',{...p,preparation_started_at:prep,pickup_ready_at:ready,completed_at:at,completed:true}]]){
   const row={source:'manual',order_id:'entregas:'+pickupId,source_event_id:'manual-msg-v2__'+event+'__'+pickupId+'__'+key,event_type:event,payload};
   r=await run({row,env:pickupEnv});assert.equal(r.row.status,'sent',event+': '+r.row.last_error);assert.equal(r.providerCalls,1);assert.equal(r.authorityCalls,1);assert(r.providerText);
   if(event==='order.pickup_completed')assert.match(r.providerText,/retirad/i);
   r=await run({row,env:pickupEnv,manualBlock:true});assert.equal(r.providerCalls,0);assert.equal(r.row.last_error,'BOT_CONTACT_CHANGED');
   r=await run({row,env:{...pickupEnv,DFL_MANUAL_PICKUP_WORKER_KILL_SWITCH:'true'}});assert.equal(r.providerCalls,0);assert.equal(r.row.status,'dead_letter');
   r=await run({row:{...row,payload:{...payload,notify_whatsapp:false}},env:pickupEnv});assert.equal(r.providerCalls,0);
 }
 const recoveryKey='b'.repeat(64);
 const recoveryPayload={bot_recovery_v1:true,recovery_key:recoveryKey,manual_contact_revision:'bot-v1-aaaaaaaaaaaaaaaa',delivery_id:pickupId,origin:'keeta',fulfillment_mode:'external_delivery',stage_occurred_at:prep,recovery_requested_at:at,manual_messaging_opt_in_v1:true,notify_whatsapp:true,completed:false};
 const recoveryRow={source:'manual',order_id:'entregas:'+pickupId,source_event_id:'bot-recovery-v1__order.production__'+pickupId+'__'+recoveryKey,event_type:'order.production',payload:recoveryPayload};
 const recoveryEnv={DFL_BOT_RECOVERY_ENABLED:'true',DFL_BOT_MARKETPLACE_KITCHEN_ENABLED:'true',DFL_MANUAL_MESSAGING_KILL_SWITCH:'false',DFL_R76_KITCHEN_WORKER_ENABLED:'true',DFL_R76_KITCHEN_WORKER_KILL_SWITCH:'false'};
 r=await run({row:recoveryRow});assert.equal(r.providerCalls,0);
 r=await run({row:recoveryRow,env:recoveryEnv});assert.equal(r.row.status,'sent',r.row.last_error);assert.match(r.providerText,/preparado/);assert.doesNotMatch(r.providerText,/sair para entrega/);
 r=await run({row:{...recoveryRow,event_type:'delivery.started',source_event_id:recoveryRow.source_event_id.replace('order.production','delivery.started')},env:recoveryEnv});assert.equal(r.providerCalls,0);
 r=await run({row:{event_type:'order.pickup_completed',payload:{fulfillment_mode:'pickup',site_pickup_completed_v1:true}},env:{DFL_BOT_SITE_PICKUP_COMPLETION_ENABLED:'true'}});assert.equal(r.row.status,'sent',r.row.last_error);assert.match(r.providerText,/retirad/i);
 r=await run({beginBlocked:true});assert.equal(r.providerCalls,0);assert.equal(r.sendStates.get(base.id),'reserved');assert.equal(r.row.last_error,'BOT_ATTEMPT_BEGIN_BLOCKED');
 r=await run({fenceError:true});assert.equal(r.row.status,'dead_letter');assert.equal(r.row.last_error,'BOT_FENCE_UNAVAILABLE');assert.equal(r.providerCalls,0);
 r=await run({reserved:[[base.order_id+'|'+base.event_type,'other-row']]});assert.equal(r.row.status,'dead_letter');assert.equal(r.row.last_error,'BOT_FENCE_BLOCKED');assert.equal(r.providerCalls,0);
 r=await run({row:{status:'processing',locked_at:stale,locked_by:'old-lock'},env:{DFL_MESSAGING_ACTIVE:'false'}});assert.equal(r.row.status,'processing','dry-run cannot recover locks');assert.equal(r.fenceCalls,0);
 r=await run({extraRows:[{...structuredClone(base),id:'fixture-second',source_event_id:'different-producer'}]});assert.equal(r.response.sent,1);assert.equal(r.providerCalls,1);assert.equal(r.rows[1].last_error,'BOT_FENCE_BLOCKED');assert.equal(r.reserved.size,1);
 const canaryEnv={DFL_BOT_ROLLOUT_MODE:'canary',DFL_BOT_GENERAL_RELEASE:'false',DFL_BOT_CANARY_PHONE:'+'+base.customer_phone,DFL_BOT_CANARY_ORDER_IDS:base.order_id,DFL_SITE_MESSAGING_AUTHORITY_URL:'https://dafamilialanches.vercel.app/api/integration/messaging-recipient-check'};
 for(const env of [{DFL_BOT_ROLLOUT_MODE:''},{DFL_BOT_ROLLOUT_MODE:'general',DFL_BOT_GENERAL_RELEASE:'false'},{...canaryEnv,DFL_BOT_CANARY_PHONE:''},{...canaryEnv,DFL_BOT_CANARY_ORDER_IDS:''}]){
   r=await run({env});assert.equal(r.providerCalls,0);assert.equal(r.fenceCalls,0);assert.equal(r.row.status,'pending');
 }
 const foreign={...structuredClone(base),id:'foreign',customer_phone:'5534987654321'};
 const otherOrder={...structuredClone(base),id:'other-order',order_id:'SITE_SYNTHETIC_02'};
 const staleForeign={...foreign,id:'foreign-stale',status:'processing',locked_at:stale,locked_by:'old-lock'};
 r=await run({env:canaryEnv,extraRows:[foreign,otherOrder,staleForeign]});
 assert.equal(r.providerCalls,1);assert.equal(r.fenceCalls,1);assert.equal(r.rows[1].status,'pending');assert.equal(r.rows[2].status,'pending');assert.equal(r.rows[3].status,'processing');
 for(const row of [{customer_phone:foreign.customer_phone},{order_id:otherOrder.order_id}]){
   r=await run({env:canaryEnv,row});assert.equal(r.providerCalls,0);assert.equal(r.fenceCalls,0);assert.equal(r.row.status,'pending');
 }
 r=await run({env:canaryEnv,row:{status:'processing',locked_at:stale,locked_by:'old-lock'}});
 assert.equal(r.providerCalls,0);assert.equal(r.row.status,'dead_letter');
 if(process.env.DFL_WORKER_FIXTURE_SOURCE){
 const payload={pix_confirmation_v1:true,pix_confirmed_at:at,source_event_occurred_at:at,source_event_type:'order.payment_confirmed',payment_method:'pix',payment_status:'paid',is_paid:true,total:63,fulfillment_mode:'delivery'};
 const row={event_type:'order.payment_confirmed',payload};
 const env={DFL_BOT_PIX_CONFIRMATION_V2_ENABLED:'true'};
 const pixAck={pix_confirmed_at:at,pix_amount_cents:6300,pix_fulfillment:'delivery'};
 r=await run({row,env,pixAck,paid:true});assert.equal(r.providerCalls,1);assert.match(r.providerText,/Pagamento Pix confirmado/);assert.match(r.providerText,/momento da entrega/);assert.doesNotMatch(r.providerText,/maquininha|Pix na entrega/);
 r=await run({row,env,pixAck:{...pixAck,pix_amount_cents:6299},paid:true});assert.equal(r.providerCalls,0);
 r=await run({row,env,pixAck,paid:false});assert.equal(r.providerCalls,0);
 r=await run({row,env:{DFL_BOT_PIX_CONFIRMATION_V2_ENABLED:'false'},pixAck,paid:true});assert.equal(r.providerCalls,0);
 r=await run({row:{...row,payload:{...payload,fulfillment_mode:'pickup'}},env,pixAck:{...pixAck,pix_fulfillment:'pickup'},paid:true});assert.equal(r.providerCalls,1);assert.match(r.providerText,/momento da retirada/);
 r=await run({row:{...row,payload:{...payload,is_paid:false}},env,pixAck,paid:true});assert.equal(r.providerCalls,0);
 const id='dfl-12345678-1234-1234-1234-123456789abc';
 r=await run({row:{...row,source:'manual',order_id:'entregas:'+id,payload:{...payload,delivery_id:id,manual_messaging_opt_in_v1:true,notify_whatsapp:true,stage_occurred_at:at}},env,pixAck,paid:true});assert.equal(r.providerCalls,1);
 console.log('PIX WORKER PASS: delivery, pickup, manual, amount mismatch, authority, OFF and false payment.');
 }
 console.log('BOT CANARY WORKER PASS: hold default, explicit release, exact owner/order scope, untouched foreign rows, no duplicate POST.');
 console.log('BOT-06/09 WORKER: cross-emitter semantic reservation, no send without fence, no write in dry-run.');
 console.log('R85 WORKER: Deno handler real transpilado, fila/autoridade/receipt/timeout/rollback e 12 cenários de retirada sem rede.');
})().catch(e=>{console.error(e);process.exitCode=1});
