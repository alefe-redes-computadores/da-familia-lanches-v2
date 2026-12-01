const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const siteRoot=process.cwd(),entRoot=path.resolve('entregas');
function fakeDb(){const docs=new Map();let tail=Promise.resolve(),writes=0;
const ref=key=>({key,id:key.split('/').at(-1),get:async()=>snap(key),collection:c=>collection(key+'/'+c)}),snap=key=>({id:key.split('/').at(-1),ref:ref(key),exists:docs.has(key),data:()=>structuredClone(docs.get(key))});
function query(c,filters=[],limit=Infinity){return {query:true,where:(k,op,v)=>{assert.equal(op,'==');return query(c,[...filters,[k,v]],limit)},limit:n=>query(c,filters,n),get:async()=>{const out=[...docs.keys()].filter(k=>k.startsWith(c+'/')&&k.slice(c.length+1).indexOf('/')<0&&filters.every(([f,v])=>docs.get(k)[f]===v)).slice(0,limit).map(snap);return {docs:out,size:out.length,empty:!out.length};}}}
function collection(c){return {...query(c),doc:id=>ref(c+'/'+id)}}
const db={collection,doc:ref,runTransaction:fn=>{const result=tail.then(async()=>{const pending=[];const v=await fn({get:async r=>{assert.equal(pending.length,0,'read after write');return r.query?r.get():snap(r.key)},update:(r,v)=>pending.push(['update',r.key,v]),create:(r,v)=>pending.push(['create',r.key,v]),set:(r,v,opt)=>pending.push([opt?.merge?'merge':'set',r.key,v])});for(const [op,key] of pending){if(op==='create'&&docs.has(key))throw Error('duplicate create '+key);if(op==='update'&&!docs.has(key))throw Error('missing update '+key);}for(const [op,key,v] of pending){docs.set(key,op==='update'||op==='merge'?{...docs.get(key),...v}:v);writes++;}return v;});tail=result.catch(()=>null);return result;}};
return {docs,db,count:()=>writes};}
const site=fakeDb(),ent=fakeDb(),cache=new Map(),sentMirrors=[],intents=[];
let deliverMirror=async()=>{throw Error('not configured')};
function load(root,file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);
const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});assert(!(out.diagnostics||[]).some(x=>x.category===ts.DiagnosticCategory.Error),file);
const req=id=>{if(id==='node:crypto')return require(id);if(id==='server-only')return {};if(id==='firebase-admin/firestore')return {Timestamp:{fromMillis:ms=>({seconds:Math.floor(ms/1000),nanoseconds:(ms%1000)*1000000})}};if(id==='./admin')return {adminDb:root===entRoot?ent.db:site.db};if(id==='@/lib/analytics/server/projector')return {projectOrderById:async()=>{}};if(id==='./messagingFastLane')return {drainMessagingIntentFastLane:async key=>{const doc=site.docs.get('integration_notification_intents/'+key);assert(doc);intents.push(doc);return {attempted:true,queued:true}}};if(id==='./relay'&&root===siteRoot)return {drainIntegrationOutboxEvent:async id=>{const p=site.docs.get('integration_outbox/'+encodeURIComponent(id));assert(p);sentMirrors.push(p);await deliverMirror(p);return {sent:1};}};const f=id.startsWith('@/')?path.join(root,root===entRoot?'':'src',id.slice(2)):id.startsWith('.')?path.resolve(path.dirname(file),id):null;if(f&&fs.existsSync(f+'.ts'))return load(root,f+'.ts');throw Error('unmapped '+id+' '+file)};
new Function('require','module','exports',out.outputText)(req,m,m.exports);return m.exports;}
const {buildOrderCreatedEvent,buildOrderAcceptedSyncEvent,buildOrderUpdatedEvent}=load(siteRoot,'src/lib/integration/orderEvents.ts');
const {consumeDflSiteOrderCreatedPersisted,consumeDflSiteOrderUpdatedPersisted}=load(entRoot,'lib/integration/server/siteOrderPersistence.ts');
const {consumeDflEntregasEvent,assertReverseIntegrationEvent}=load(siteRoot,'src/lib/integration/server/reversePersistence.ts');
const {siteDeliveryId}=load(entRoot,'lib/integration/site-order.ts');
const {buildIntegrationEvent}=load(entRoot,'lib/integration/contracts.ts');
const oid='SITE_SYNTHETIC_BILATERAL',did=siteDeliveryId(oid),now=Date.now(),stamp=ms=>new Date(now+ms).toISOString();
const sk='Pedidos/'+oid,ek='deliveries/'+did,uid='fixture-user';
const siteInitial={sourceSystem:'dfl_site',orderSchemaVersion:2,userId:uid,customerMode:'google',checkoutChannel:'site',customerSnapshot:{id:uid,name:'Pessoa Sintetica',phone:'34987654321',phoneE164:'+5534987654321'},tipoEntrega:'delivery',deliverySnapshot:{cep:'00000000',street:'Rua Sintetica',number:'10',district:'Bairro Sintetico',complement:'',reference:''},itens:[{id:'fixture-lanche',name:'Lanche sintético',quantity:1,unitPrice:25,lineTotal:25}],subtotal:25,taxaEntrega:0,desconto:0,total:25,metodoPagamento:'Dinheiro',status:'Pendente',whatsappNotificationsConsent:false};
site.docs.set(sk,siteInitial);site.docs.set('Usuarios/'+uid+'/Loyalty/state',{initialized:true,totalOrders:1,completedOrders:0,cancelledOrders:0});
deliverMirror=consumeDflSiteOrderUpdatedPersisted;
const reverse=(type,at,extra={})=>buildIntegrationEvent({event_id:'reverse-fixture-'+type+'-'+at,event_type:type,source_system:'dfl_entregas',entity_type:'delivery',entity_id:did,occurred_at:at,payload:{externalOrderId:oid,externalOrderSource:'dfl_site',deliveryId:did,...extra}});
async function receive(e){assertReverseIntegrationEvent(e);return consumeDflEntregasEvent(e)}
(async()=>{
const accepted=stamp(-9000),created=buildOrderCreatedEvent({orderId:oid,order:siteInitial,occurredAt:stamp(-10000)});
const accept=buildOrderAcceptedSyncEvent({orderId:oid,order:siteInitial,status:'Pendente',acceptedAt:accepted});
await consumeDflSiteOrderUpdatedPersisted(accept);
assert.equal(ent.docs.get(ek).site_order_accepted_at,accepted);
assert.equal((await consumeDflSiteOrderCreatedPersisted(created)).delivery_id,did);
assert.equal([...ent.docs.keys()].filter(k=>k.startsWith('deliveries/')).length,1);
assert.equal([...ent.docs.keys()].filter(k=>k.startsWith('customers/')).length,1);
const prep=stamp(-8000),ready=stamp(-7000);
const p=reverse('delivery.kitchen_preparing',prep,{preparationStartedAt:prep});
await receive(p);assert.equal(site.docs.get(sk).status,'Em Produção');assert.equal(ent.docs.get(ek).site_order_status,'Em Produção');assert.equal(sentMirrors.length,1);assert.equal(sentMirrors[0].causation_id,p.event_id);
const r=reverse('delivery.kitchen_ready',ready,{preparationStartedAt:prep,preparationReadyAt:ready});
await receive(r);assert.equal(site.docs.get(sk).status,'Pronto');assert.equal(ent.docs.get(ek).site_order_status,'Pronto');assert.equal(sentMirrors.length,2);assert.equal(intents.length,2);
assert.equal(intents[0].messaging_event_type,'order.production');assert.equal(intents[1].messaging_event_type,'order.ready');
assert.equal((await receive(r)).already_processed,true);assert.equal(sentMirrors.length,2);assert.equal(intents.length,2);
await receive({...p,event_id:'late-prep-fixture'});assert.equal(site.docs.get(sk).status,'Pronto');assert.equal(sentMirrors.length,2);
await consumeDflSiteOrderUpdatedPersisted({...accept,event_id:'late-accept-fixture'});assert.equal(ent.docs.get(ek).site_order_status,'Pronto');
await receive(reverse('delivery.out_for_delivery',stamp(-6000),{routeId:'route-fixture',nextStop:false,stopsAhead:1,totalStops:2}));assert.equal(site.docs.get(sk).status,'Saiu para Entrega');
await receive(reverse('delivery.next_stop',stamp(-5000),{routeId:'route-fixture',nextStop:true,stopsAhead:0,totalStops:2,previousStopCompleted:true}));assert.equal(site.docs.get(sk).deliveryIsNextStop,true);
await receive(reverse('delivery.completed',stamp(-4000),{completedAt:stamp(-4000)}));assert.equal(site.docs.get(sk).status,'Finalizado');
const final=buildOrderUpdatedEvent({orderId:oid,order:site.docs.get(sk),status:'Finalizado',occurredAt:stamp(-3000),occurrenceId:'site-final-fixture'});
await consumeDflSiteOrderUpdatedPersisted(final);assert.equal(ent.docs.get(ek).completed,true);
assert.equal(ent.docs.get(ek).site_order_status,'Finalizado');
await receive(reverse('delivery.next_stop',stamp(-2000),{routeId:'route-fixture',nextStop:true,stopsAhead:0,totalStops:2,previousStopCompleted:true}));
assert.equal(site.docs.get(sk).status,'Finalizado');assert.equal(site.docs.get(sk).deliveryTrackingEvent,'delivery.completed');
assert.equal(site.docs.get('Usuarios/'+uid+'/Loyalty/state').completedOrders,1);
assert.equal(site.docs.get(sk).total,25);assert.equal(ent.docs.get(ek).customer_charge,25);
console.log('PASS: actual Site create/acceptance producer + actual Entregas persistence + real Site reverse kitchen consumer + actual mirrored commercial snapshot receiver + delivery/next/completion monotonicity, replay and stable identity.');
console.log('NOTE: Firestore persistence mocked transactionally; actual emulator independently certified; messaging intents observed, real WhatsApp suppressed.');
})().catch(e=>{console.error(e);process.exitCode=1});