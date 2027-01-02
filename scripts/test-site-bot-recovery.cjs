'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),crypto=require('node:crypto');
function load(path,deps={}){
 const m={exports:{}};const out=ts.transpileModule(fs.readFileSync(path,'utf8'),{fileName:path,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert(!(out.diagnostics||[]).some(d=>d.category===ts.DiagnosticCategory.Error),path);
 new Function('require','module','exports',out.outputText)(id=>{if(!Object.hasOwn(deps,id))throw Error(id);return deps[id]},m,m.exports);return m.exports;
}
const phone=load('src/lib/phoneBR.ts'),r11=load('src/lib/integration/server/messagingR11Policy.ts'),r24=load('src/lib/integration/server/r24MessageStateGuard.ts');
const policy=load('src/lib/messaging/siteRecoveryPolicy.ts',{'@/lib/phoneBR':phone,'@/lib/integration/server/messagingR11Policy':r11,'@/lib/integration/server/r24MessageStateGuard':r24});
const now=Date.now(),stamp=new Date(now-2000).toISOString(),orderId='SYNTHETIC_SITE_ORDER';
const flags={DFL_BOT_RECOVERY_ENABLED:'true',DFL_MESSAGING_R11_SITE_ENABLED:'true',DFL_MESSAGING_R11_KILL_SWITCH:'false',DFL_MESSAGING_R11_SCOPE:'consented_customers',DFL_MESSAGING_R11_ROLLOUT_APPROVED:'true',DFL_MESSAGING_R11_APPROVED_EVENTS:'order.created,order.production,order.ready,order.pickup_completed,delivery.started,delivery.next_stop,delivery.completed',DFL_BOT_SITE_PICKUP_COMPLETION_ENABLED:'true'};
Object.assign(process.env,flags,{DFL_MESSAGING_INGEST_URL:'https://bwggczkzsqcdeayyysmx.supabase.co/functions/v1/dfl-messaging-ingest',DFL_MESSAGING_INGEST_TOKEN:'synthetic-only'});
const base={sourceSystem:'dfl_site',tipoEntrega:'pickup',createdAt:stamp,statusUpdatedAt:stamp,status:'Pronto',customerSnapshot:{phone:'55987654321'},whatsappNotificationsConsent:false,total:50};
assert.deepEqual(policy.siteRecoveryStages(base,flags,now).map(x=>x.eventType),['order.ready']);
assert.deepEqual(policy.siteRecoveryStages({...base,whatsappNotificationsConsentRevokedAt:stamp},flags,now),[]);
assert.deepEqual(policy.siteRecoveryStages({...base,status:'Finalizado'},flags,now).map(x=>x.eventType),['order.pickup_completed']);
assert.deepEqual(policy.siteRecoveryStages({...base,tipoEntrega:'delivery',deliveryTrackingEvent:'delivery.next_stop',deliveryTrackingLastEventAt:stamp,deliveryIsNextStop:true,deliveryStopsAhead:0},flags,now).map(x=>x.eventType),['delivery.next_stop']);
assert.deepEqual(policy.siteRecoveryStages({...base,statusUpdatedAt:null},flags,now),[]);
const revisionBase={...base,status:'Saiu para Entrega',tipoEntrega:'delivery',deliveryTrackingEvent:'delivery.position_changed',deliveryTrackingPositionRevision:'001797802486.168301000',deliveryTrackingPositionState:'active',deliveryRouteId:'route-a',deliveryTrackingLastEventRouteId:'route-a',deliveryTrackingLastEventType:'delivery.next_stop',deliveryTrackingLastEventAt:stamp,deliveryIsNextStop:true,deliveryStopsAhead:0};
assert.deepEqual(policy.siteRecoveryStages(revisionBase,flags,now).map(x=>x.eventType),['delivery.next_stop']);
for(const change of [{deliveryTrackingLastEventRouteId:'route-b'},{deliveryTrackingPositionState:'unassigned'},{deliveryStopsAhead:2},{deliveryIsNextStop:false},{deliveryTrackingLastEventType:undefined}]){
 assert.deepEqual(policy.siteRecoveryStages({...revisionBase,...change},flags,now),[],'position must not fabricate or resurrect messaging proof');
}

let order={...base},docs=new Map(),writes=0,available=['order.ready'];
const ref=(collection,id)=>({key:collection+'/'+id,get:async()=>snapshot(collection+'/'+id)});
function snapshot(key){const data=key==='Pedidos/'+orderId?order:docs.get(key);return {exists:!!data,data:()=>data?structuredClone(data):undefined};}
let tail=Promise.resolve();
const db={collection:name=>({doc:id=>ref(name,id)}),runTransaction:fn=>{const result=tail.then(async()=>{const pending=[];let writing=false;const value=await fn({get:async r=>{assert(!writing,'all reads precede writes');return snapshot(r.key);},update:(r,d)=>{writing=true;pending.push(()=>{order={...order,...d};writes++;});},create:(r,d)=>{writing=true;pending.push(()=>{assert(!docs.has(r.key));docs.set(r.key,d);writes++;});}});pending.forEach(f=>f());return value;});tail=result.catch(()=>null);return result;}};
global.fetch=async(url,init)=>{assert.equal(url,process.env.DFL_MESSAGING_INGEST_URL);const q=JSON.parse(init.body);assert.equal(q.action,'available_stages');assert.equal(q.order_key,'site:'+orderId);assert(!('phone' in q));return Response.json({ok:true,available:q.events.filter(x=>available.includes(x))});};
const svc=load('src/lib/integration/server/siteRecovery.ts',{'server-only':{},'node:crypto':crypto,'@/lib/integration/server/admin':{adminDb:db},'@/lib/messaging/siteRecoveryPolicy':policy});
(async()=>{
 let review=await svc.reviewSiteRecovery(orderId);assert.equal(review.stages.length,1);
 available=[];assert.equal((await svc.reviewSiteRecovery(orderId)).stages.length,0);
 await assert.rejects(()=>svc.authorizeSiteRecovery({orderId,reviewKey:review.reviewKey,stages:['order.ready'],actorUid:'fixture'}),/ALREADY/);assert.equal(writes,0);
 available=['order.ready'];
 const input={orderId,reviewKey:review.reviewKey,stages:['order.ready'],actorUid:'fixture'};
 const concurrent=await Promise.allSettled([svc.authorizeSiteRecovery(input),svc.authorizeSiteRecovery(input)]);
 assert.equal(concurrent.filter(x=>x.status==='fulfilled').length,1);assert.equal(writes,2);assert.equal(docs.size,1);assert.equal(order.whatsappNotificationsConsent,true);
 const data=[...docs.values()][0];assert.equal(data.messaging_event_type,'order.ready');assert.equal(data.customer_phone,'+5555987654321');
 assert(policy.siteRecoveryMatches(order,data,flags,Date.now()));
 assert(r11.r85ContactIntentIsStale({...data,site_consent_revision:'old'},order));
 assert(!policy.siteRecoveryMatches({...order,status:'Finalizado'},data,flags,Date.now()));
 assert(!policy.siteRecoveryMatches({...order,siteConsentRevision:'other'},data,flags,Date.now()));
 console.log('BOT SITE RECOVERY PASS: persisted facts, eligible unsent stage, atomic consent+intent, stale review, revision and modality.');
})().catch(e=>{console.error(e);process.exitCode=1});
