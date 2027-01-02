'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path'),crypto=require('node:crypto');
const fixture=require('./fixtures/one-order-roundtrip-v1.json');
const rows=new Map();let failCommit=false;
const doc=(collection,id)=>({key:collection+'/'+id,id,get:async()=>snap(collection+'/'+id)});
const snap=key=>({exists:rows.has(key),id:key.split('/').at(-1),data:()=>rows.has(key)?structuredClone(rows.get(key)):undefined});
const adminDb={collection:c=>({doc:id=>doc(c,id)}),runTransaction:async fn=>{
 const writes=new Map();
 const tx={get:async r=>snap(r.key),create:(r,v)=>{assert(!rows.has(r.key)&&!writes.has(r.key),'create is unique');writes.set(r.key,structuredClone(v));},
 update:(r,v)=>{assert(rows.has(r.key)||writes.has(r.key));writes.set(r.key,{...(writes.get(r.key)||rows.get(r.key)),...structuredClone(v)});},
 set:(r,v,opts)=>writes.set(r.key,opts?.merge?{...(writes.get(r.key)||rows.get(r.key)),...structuredClone(v)}:structuredClone(v))};
 const out=await fn(tx);
 if(failCommit)throw Error('fixture unavailable before commit');
 for(const [k,v] of writes)rows.set(k,v);
 return out;
}};
const mocks={'@/lib/integration/server/relay':{recoverDueOutboxLater:()=>{}},'@/lib/integration/server/campaignStamp':{campaignStamp:async()=>({})},'server-only':{},'node:crypto':crypto,'firebase-admin/firestore':{Timestamp:{fromMillis:n=>({millis:n})}},
 './admin':{adminDb},'@/lib/analytics/server/projector':{projectOrderById:async()=>{}},
 './messagingFastLane':{drainMessagingIntentFastLane:async()=>({attempted:false})},'./relay':{drainIntegrationOutboxEvent:async()=>({sent:1})}};
Object.assign(mocks,{'next/server':{NextResponse:{json:(data,init)=>Response.json(data,init)},after:()=>{}},
 '@/lib/customerPush/server':{notifyCustomerPickupReady:async()=>{}},
 '@/lib/server/observability':{errorCode:()=> 'fixture',finishRouteTrace:()=>{},startRouteTrace:()=>({id:'fixture'})},
 '@/lib/integration/server/pixConfirmation':{consumePixConfirmation:async()=>{throw Error('unexpected PIX fixture')}},
 '@/lib/integration/server/contactCorrection':{consumeContactCorrection:async()=>{throw Error('unexpected contact fixture')}}
 });
const cache=new Map();
function load(file){
 file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;
 const m={exports:{}};cache.set(file,m);
 const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert(!(out.diagnostics||[]).some(d=>d.category===ts.DiagnosticCategory.Error),file);
 new Function('require','module','exports',out.outputText)(name=>{
  if(name in mocks)return mocks[name];
  const resolved=name.startsWith('@/')?path.resolve(ROOT,name.slice(2)):name.startsWith('.')?path.resolve(path.dirname(file),name):null;
  if(!resolved)throw Error('Unexpected module '+name);
  return load(fs.existsSync(resolved)&&fs.statSync(resolved).isFile()?resolved:resolved+'.ts');
 },m,m.exports);
 return m.exports;
}
const state=()=>JSON.stringify([...rows]);
async function rejectUnchanged(fn,pattern=/INTEGRATION_EVENT_CONFLICT/){const before=state();await assert.rejects(fn,pattern);assert.equal(state(),before,'no mutation on rejection');}

const ROOT='src';
const integrity=load('src/lib/integration/server/receiptIntegrity.ts');
const producer=load('src/lib/integration/orderEvents.ts');
const receiver=load('src/lib/integration/server/reversePersistence.ts');
const e=fixture.forward,reverse=fixture.reverse;
const endpoint=load('src/app/api/integration/events/route.ts');
process.env.DFL_INTEGRATION_SIGNING_SECRET='synthetic-one-signature-test';
async function post(event,valid=true){
 const body=JSON.stringify(event), timestamp=ROOT==='src'?String(Date.now()):new Date().toISOString();
 const digest=crypto.createHmac('sha256',process.env.DFL_INTEGRATION_SIGNING_SECRET).update(timestamp+'.'+body).digest('hex');
 const signature=(ROOT==='src'?'':'sha256=')+(valid?digest:'invalid');
 return endpoint.POST(new Request('https://fixture.invalid/api/integration/events',{method:'POST',body,headers:{'content-type':'application/json','x-dfl-event-id':event.event_id,'x-dfl-timestamp':timestamp,'x-dfl-signature':signature}}));
}
async function assertHttp(event,status,valid=true,already){
 const response=await post(event,valid);const body=await response.json();assert.equal(response.status,status,JSON.stringify(body));
 if(status<300){assert.equal(body.accepted,true);assert.equal(body.already_processed,already);assert.equal(response.headers.get('x-dfl-event-id'),event.event_id);}
 else assert.equal(body.ok,false);
}

const raw={userId:e.payload.userId,userName:e.payload.customerSnapshot.name,customerMode:'guest',tipoEntrega:'delivery',deliverySnapshot:e.payload.deliverySnapshot,itens:[{id:'one-fixture-item',name:'Lanche sintético',category:'tradicionais',quantity:1,price:20}],subtotal:20,taxaEntrega:6,total:26,metodoPagamento:'pix',status:'Pendente'};
assert.deepEqual(producer.buildOrderCreatedEvent({orderId:e.entity_id,order:raw,occurredAt:e.occurred_at}),e,'actual Site producer matches shared forward fixture');
(async()=>{
 const key='Pedidos/'+reverse.payload.externalOrderId;
 rows.set(key,{sourceSystem:'dfl_site',status:'Saiu para Entrega',tipoEntrega:'delivery',deliveryId:reverse.entity_id});
 receiver.assertReverseIntegrationEvent(reverse);
 failCommit=true;await rejectUnchanged(()=>receiver.consumeDflEntregasEvent(reverse),/fixture unavailable/);failCommit=false;
 const beforeHttp=state();await assertHttp(reverse,401,false);assert.equal(state(),beforeHttp,'invalid signature has no effects');
 await assertHttp(reverse,201,true,false);
 assert.equal(rows.get(key).deliveryStopsAhead,0);
 const receiptKey='integration_inbox/'+encodeURIComponent(reverse.event_id);
 assert.equal(rows.get(receiptKey).event_fingerprint_v1,integrity.integrationEventFingerprint(reverse));
 const before=state();
 await assertHttp(reverse,200,true,true);
 await assertHttp({...reverse,payload:{...reverse.payload,stopsAhead:1,nextStop:false}},409);
 assert.equal(state(),before);
 assert.equal((await receiver.consumeDflEntregasEvent({...reverse,payload:Object.fromEntries(Object.entries(reverse.payload).reverse())})).already_processed,true);
 assert.equal(state(),before);
 await rejectUnchanged(()=>receiver.consumeDflEntregasEvent({...reverse,payload:{...reverse.payload,stopsAhead:1,nextStop:false}}));
 await rejectUnchanged(()=>receiver.consumeDflEntregasEvent({...reverse,payload:{...reverse.payload,externalOrderId:'wrong'}}));
 const stale={...reverse,event_id:reverse.event_id+'-stale',occurred_at:'2026-12-20T10:04:00.000Z',payload:{...reverse.payload,stopsAhead:1,nextStop:false}};
 assert.equal((await receiver.consumeDflEntregasEvent(stale)).stale_ignored,true);
 assert.equal(rows.get(key).deliveryStopsAhead,0);
 const legacy={...rows.get(receiptKey)};delete legacy.event_fingerprint_v1;rows.set(receiptKey,legacy);
 assert.equal((await receiver.consumeDflEntregasEvent(reverse)).already_processed,true);
 assert.equal(rows.get(receiptKey).event_fingerprint_v1,undefined,'never retroactively certify an old payload');
 // Revision acknowledgements use a different authority from tracking.
 const {integrationEventId}=load('src/lib/integration/idempotency.ts');
 const orderId=reverse.payload.externalOrderId,deliveryId=reverse.entity_id;
 const refId=revision=>integrationEventId({event_type:'order.updated',entity_id:orderId,occurrence_id:'commercial-test-revision-'+revision});
 const revisedAt=new Date(Date.now()-1000).toISOString(),ackAt=new Date().toISOString();
 const ackFor=revision=>({event_id:integrationEventId({event_type:'delivery.preparation_review_acknowledged',entity_id:deliveryId,occurrence_id:'revision-'+revision}),
  event_type:'delivery.preparation_review_acknowledged',source_system:'dfl_entregas',entity_type:'delivery',entity_id:deliveryId,
  schema_version:1,correlation_id:orderId,causation_id:refId(revision),occurred_at:ackAt,payload:{externalOrderId:orderId,
  externalOrderSource:'dfl_site',deliveryId,commercialRevisionRef:{revision,eventId:refId(revision)},acknowledgedAt:ackAt}});
 rows.set(key,{...rows.get(key),commercialRevision:2,commercialRevisionEventId:refId(2),commercialRevisedAt:revisedAt});
 const ack=ackFor(2),prior=structuredClone(rows.get(key));
 failCommit=true;await rejectUnchanged(()=>receiver.consumeDflEntregasEvent(ack),/fixture unavailable/);failCommit=false;
 await rejectUnchanged(()=>receiver.consumeDflEntregasEvent(ackFor(3)),/REVISION_ACK_NOT_YET_KNOWN/);
 await assertHttp(ack,401,false);
 await assertHttp(ack,201,true,false);
 assert.equal(rows.get(key).commercialRevisionAcknowledgement.eventId,refId(2));
 const {commercialRevisionAcknowledgement,...withoutAck}=rows.get(key);assert.deepEqual(withoutAck,prior);
 await assertHttp(ack,200,true,true);
 const staleAck=await post(ackFor(1));assert.equal(staleAck.status,201);assert.equal((await staleAck.json()).stale_ignored,true);
 assert.equal(rows.get(key).commercialRevisionAcknowledgement.eventId,refId(2));
 const later=new Date(Date.parse(ackAt)+1).toISOString();
 await assertHttp({...ack,occurred_at:later,payload:{...ack.payload,acknowledgedAt:later}},409);
 assert.equal(rows.get(key).commercialRevisionAcknowledgement.acknowledgedAt,ackAt);
 console.log('V20 ACK signed handler, rollback, future revision rejected, stale ignored, replay/collision, tracking unchanged PASS (transaction doubles)');
 // R29: accepted events durably preserve attempts even after terminal status and replay.
 const time0=Date.now()-60000, timelineOrder='r29-synthetic-timeline', timelineDelivery='site-order-v1__'+timelineOrder;
 const timelineKey='Pedidos/'+timelineOrder;
 rows.set(timelineKey,{sourceSystem:'dfl_site',status:'Pronto',tipoEntrega:'delivery',deliveryId:timelineDelivery});
 const eventFor=(type,n,payload={})=>({...reverse,event_id:integrationEventId({event_type:type,entity_id:timelineDelivery,occurrence_id:'r29-'+n}),event_type:type,entity_type:'delivery',entity_id:timelineDelivery,correlation_id:timelineOrder,occurred_at:new Date(time0+n*1000).toISOString(),payload:{externalOrderId:timelineOrder,externalOrderSource:'dfl_site',deliveryId:timelineDelivery,routeId:n<=2?'route-a':'route-b',...payload}});
 const departure=eventFor('delivery.out_for_delivery',1), failed=eventFor('delivery.failed',2,{attemptId:'attempt-a',failedReason:'fixture'}), resumed=eventFor('delivery.out_for_delivery',3,{afterAttemptId:'attempt-a'}), completed=eventFor('delivery.completed',4,{completedAt:new Date(time0+4000).toISOString(),operationalCompletionSource:'dfl_entregas'});
 for(const event of [departure,failed,resumed,completed]){const result=await receiver.consumeDflEntregasEvent(event);assert.equal(result.applied,true,JSON.stringify(result));}
 assert.equal(rows.get(timelineKey).status,'Finalizado');
 assert.deepEqual(rows.get(timelineKey).deliveryLogisticsHistory.map(x=>x.eventId),[departure,failed,resumed,completed].map(x=>x.event_id));
 assert.equal(rows.get(timelineKey).deliveryLogisticsHistory[2].afterAttemptId,'attempt-a');
 await receiver.consumeDflEntregasEvent(failed);await receiver.consumeDflEntregasEvent(completed);
 assert.equal(rows.get(timelineKey).deliveryLogisticsHistory.length,4);
 console.log('R29 timeline: two departures, return, conclusion and replay preserve evidence PASS');
 console.log('ONE Site producer + reverse persistence: create, replay, collision, out-of-order, failed commit and legacy PASS (transaction doubles)');
})().catch(e=>{console.error(e);process.exitCode=1});
