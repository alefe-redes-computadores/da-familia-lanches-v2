'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const src=fs.readFileSync('src/lib/integration/server/reversePersistence.ts','utf8');
const trans=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
assert.equal(trans.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
const now=Date.now()-5000,iso=new Date(now).toISOString(),later=new Date(now+1000).toISOString();
const id='site_fixture_001',deliveryId='site-order-v1__'+id;
let docs,notices,mirrors;
const ref=path=>({path,collection:n=>coll(path+'/'+n),get:async()=>snap(path)});
const coll=path=>({doc:n=>ref(path+'/'+n)});
const snap=path=>({exists:docs.has(path),data:()=>docs.get(path)});
const db={collection:coll,doc:ref,runTransaction:async fn=>{
 const writes=[];let writing=false;
 const tx={get:async r=>{assert(!writing,'read after write');return snap(r.path);},update:(r,d)=>{writing=true;writes.push([r,d,true]);},set:(r,d,o)=>{writing=true;writes.push([r,d,!!o?.merge]);},create:(r,d)=>{writing=true;assert(!docs.has(r.path));writes.push([r,d,false]);}};
 const result=await fn(tx);for(const [r,d,merge] of writes)docs.set(r.path,merge?{...docs.get(r.path),...d}:d);return result;
}};
const mockRequire=name=>{
 if(name==='server-only')return {};
 if(name==='@/lib/integration/server/campaignStamp')return {campaignStamp:async()=>({})};
 // Módulos reais e puros (recibo canônico, idempotência, revisão de posição), sem dublê.
 const real={'./receiptIntegrity':'server/receiptIntegrity','../idempotency':'idempotency','../trackingPositionRevision':'trackingPositionRevision'}[name];
 if(real){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync('src/lib/integration/'+real+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mockRequire,m,m.exports);return m.exports;}
 if(name==='firebase-admin/firestore')return {Timestamp:{fromMillis:n=>({ms:n})}};
 if(name==='./admin')return {adminDb:db};
 if(name==='../contracts')return {buildOutboxRecord:x=>x};
 if(name==='../orderEvents')return {buildOrderUpdatedEvent:x=>({event_id:'evt-v1__order.updated__'+x.orderId+'__'+x.occurrenceId,payload:x})};
 if(name==='@/lib/analytics/server/projector')return {projectOrderById:async()=>{}};
 if(name==='./messagingFastLane')return {drainMessagingIntentFastLane:async x=>{notices.push(docs.get('integration_notification_intents/'+x));return {attempted:true,queued:true}}};
 if(name==='./relay')return {drainIntegrationOutboxEvent:async x=>{mirrors.push(x)}};
 return require(name);
};
const mod={exports:{}};new Function('require','module','exports',trans.outputText)(mockRequire,mod,mod.exports);
const run=mod.exports.consumeDflEntregasEvent;
const init=(status,extra={})=>{docs=new Map([['Pedidos/'+id,{status,sourceSystem:'dfl_site',tipoEntrega:'delivery',statusHistory:[],...extra}]]);notices=[];mirrors=[];};
const event=(type,suffix,payload={})=>({event_id:'evt-v1__'+type+'__'+deliveryId+'__'+suffix,event_type:type,source_system:'dfl_entregas',entity_type:'delivery',entity_id:deliveryId,schema_version:1,occurred_at:iso,payload:{externalOrderId:id,externalOrderSource:'dfl_site',deliveryId,routeId:'route_1',...payload}});
const order=()=>docs.get('Pedidos/'+id);
(async()=>{
 for(const status of ['Agendado','Pendente','Em Produção','Pronto']){
  init(status,status==='Agendado'?{scheduledFor:'2026-12-04T20:00:00'}:{});
  if(status==='Agendado')docs.set('schedule_slots/202612042000',{reserved:2});
  const e=event('delivery.out_for_delivery','dispatch');
  await run(e);assert.equal(order().status,'Saiu para Entrega');assert.equal(notices.length,1);assert.equal(notices[0].intent_type,'delivery_started');assert.equal(mirrors.length,1);
  const inferred=order().statusHistory.filter(x=>x.silentCatchUp);
  assert.deepEqual(inferred.map(x=>x.status),status==='Pronto'?[]:status==='Em Produção'?['Pronto']:['Em Produção','Pronto']);
  assert(inferred.every(x=>x.inferredStage&&x.at.ms===now));
  if(status==='Agendado')assert.equal(docs.get('schedule_slots/202612042000').reserved,1);
  await run(e);assert.equal(notices.length,1);
  const complete=event('delivery.completed','complete',{completedAt:iso,operationalCompletionSource:'dfl_entregas'});
  assert.equal((await run(complete)).terminal_confirmed,true);
  assert.equal(order().status,'Finalizado');assert.equal(notices.length,2);assert.equal(notices[1].intent_type,'delivery_completed');
  assert.equal((await run(complete)).terminal_confirmed,true);
  assert.equal((await run(event('delivery.completed','changed-route',{completedAt:iso,operationalCompletionSource:'dfl_entregas'}))).terminal_confirmed,true);assert.equal(notices.length,2);
  await run(event('delivery.kitchen_ready','late-ready',{preparationReadyAt:iso}));assert.equal(order().status,'Finalizado');assert.equal(notices.length,2);
 }
 init('Em Produção',{deliveryTrackingLastEventAt:later,deliveryTrackingEvent:'delivery.next_stop',deliveryId,deliveryRouteId:'route_1'});
 await run(event('delivery.out_for_delivery','late-dispatch'));assert.equal(order().status,'Saiu para Entrega');assert.equal(order().deliveryTrackingEvent,'delivery.next_stop');assert.equal(notices.length,0);
 assert.equal((await run(event('delivery.completed','terminal',{completedAt:iso}))).terminal_confirmed,true);assert.equal(order().status,'Finalizado');assert.equal(notices.length,1);assert.equal(order().deliveryTrackingEvent,'delivery.completed');
 for(const [status,payload] of [['Cancelado',{completedAt:iso}],['Em Produção',{completedAt:iso,operationalCompletionSource:'dfl_site'}],['Em Produção',{}],['Em Produção',{completedAt:later}],['Em Produção',{completedAt:iso,deliveryId:'other'}]]){
  init(status);assert.equal((await run(event('delivery.completed','reject',payload))).terminal_confirmed,false);assert.equal(order().status,status);assert.equal(notices.length,0);
 }
 init('Finalizado');assert.equal((await run(event('delivery.completed','proof-after-site',{completedAt:iso}))).terminal_confirmed,true);assert.equal(order().deliveryOperationalCompleted,true);assert.equal(notices.length,1);
 init('Em Produção');assert.equal((await run(event('delivery.completed','historical',{completedAt:iso,recoveryReplay:true}))).terminal_confirmed,true);assert.equal(order().status,'Finalizado');assert.equal(notices.length,0);
 init('Em Produção');await run(event('delivery.out_for_delivery','historical-dispatch',{recoveryReplay:true}));assert.equal(order().status,'Saiu para Entrega');assert.equal(notices.length,0);
 init('Em Produção',{tipoEntrega:'pickup'});await run(event('delivery.out_for_delivery','pickup'));assert.equal(order().status,'Em Produção');assert.equal(notices.length,0);
 assert.equal((await run(event('delivery.completed','pickup-complete',{completedAt:iso}))).terminal_confirmed,true);
 assert.equal(order().status,'Finalizado');assert(!order().statusHistory.some(x=>x.status==='Saiu para Entrega'));
 console.log('R18 SITE — dispatch catch-up, terminal ACK, replay silence, schedule slot and dedup OK');
})().catch(e=>{console.error(e);process.exitCode=1});
