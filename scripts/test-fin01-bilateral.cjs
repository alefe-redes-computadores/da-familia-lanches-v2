'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),crypto=require('node:crypto');
const peer=process.argv[2];assert(peer,'pinned Entregas checkout required');
const env={DFL_INTEGRATION_SIGNING_SECRET:'isolated-fin01-fixture',DFL_BOT_PIX_SYNC_ENABLED:'true',DFL_BOT_PIX_CONFIRMATION_V2_ENABLED:'true',DFL_SITE_CASH_PIX_V1_ENABLED:'true'};
const secret=env.DFL_INTEGRATION_SIGNING_SECRET;
const quiet={log(){},warn(){},error(){}};
function load(root,file,mocks={},extra=''){
 const source=fs.readFileSync(path.join(root,file),'utf8')+extra;
 const result=ts.transpileModule(source,{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert(!(result.diagnostics||[]).some(d=>d.category===ts.DiagnosticCategory.Error),file);
 const m={exports:{}};
 new Function('require','module','exports','process','crypto','console',result.outputText)(id=>{
  if(Object.hasOwn(mocks,id))return mocks[id];if(id==='server-only')return {};if(id==='next/server')return {after:()=>{}};if(id==='node:crypto')return crypto;throw Error('Unexpected import '+id+' in '+file);
 },m,m.exports,{env},crypto.webcrypto,quiet);
 return m.exports;
}
const site=(file,mocks,extra)=>load('.',file,mocks,extra),ent=(file,mocks,extra)=>load(peer,file,mocks,extra);
function database(){
 const rows=new Map();
 return {rows,db:{collection:c=>({doc:id=>c+'/'+id}),runTransaction:async fn=>{
  const staged=new Map();
  const result=await fn({get:async key=>({exists:rows.has(key),data:()=>structuredClone(rows.get(key))}),create:(key,v)=>{assert(!rows.has(key)&&!staged.has(key));staged.set(key,structuredClone(v))},update:(key,v)=>{assert(rows.has(key));staged.set(key,{...rows.get(key),...structuredClone(v)})}});
  for(const [k,v] of staged)rows.set(k,v);return result;
 }}};
}
const s=database(),d=database();
const siteContracts=site('src/lib/integration/contracts.ts'),entContracts=ent('lib/integration/contracts.ts'),identity=ent('lib/integration/identity.ts');
const finance=ent('lib/delivery-finance.ts'),policy=site('src/lib/integration/pixCustomerPolicy.ts');
const siteSign=site('src/lib/integration/server/signature.ts'),entSign=ent('lib/integration/server/signature.ts');
const deliveryIdFor=id=>'site-order-v1__'+encodeURIComponent(id);
// Versões novas do Entregas separam a integridade do recibo num módulo próprio; usa o real quando ele existe.
const entReceipt=fs.existsSync(path.join(peer,'lib/integration/server/receiptIntegrity.ts'))?{'./receiptIntegrity':ent('lib/integration/server/receiptIntegrity.ts')}:{};
const entReceiver=ent('lib/integration/server/sitePixConfirmation.ts',{'./admin':{adminDb:d.db},...entReceipt,'../identity':identity,'../site-order':{siteDeliveryId:deliveryIdFor},'@/lib/delivery-finance':finance});
const producer=ent('lib/integration/atomicPixRecord.ts',{'./contracts':entContracts,'@/lib/phone':{explicitBrazilPhone:()=>null},'./site-order':{siteDeliveryId:deliveryIdFor},'@/lib/delivery-finance':finance});
const siteRelay=site('src/lib/integration/server/relay.ts',{'../contracts':siteContracts,'./config':{},'./outboxRepository':{},'./signature':siteSign,'./messagingProjection':{},'./messagingFastLane':{},'@/lib/analytics/server/projector':{},'../../redelivery':site('src/lib/redelivery.ts'),'./entregasSync':{recordEntregasSync:async()=>{}},'../../entregasOutcome':site('src/lib/entregasOutcome.ts'),'./redeliveryRefusal':{recordRedeliveryRefusal:async()=>{throw Error('unexpected redelivery refusal')}}},'\nexport {sendEvent};');
const entSiteFetch=fs.existsSync(path.join(peer,'lib/integration/server/siteFetch.ts'))?{'@/lib/integration/server/siteFetch':ent('lib/integration/server/siteFetch.ts')}:{};
const entRelay=ent('lib/integration/server/reverseRelay.ts',{'./reverseConfig':{},'./reverseOutboxRepository':{},...entSiteFetch},'\nexport {sendOne};');
let mirrorAttempts=0;
const siteReceiver=site('src/lib/integration/server/pixConfirmation.ts',{'./admin':{adminDb:s.db},'./receiptIntegrity':site('src/lib/integration/server/receiptIntegrity.ts'),'../contracts':siteContracts,'../pixCustomerPolicy':policy,'./relay':{drainIntegrationOutboxEvent:async eventId=>{
 mirrorAttempts++;
 const record=s.rows.get('integration_outbox/'+encodeURIComponent(eventId));
 assert(record,'persisted mirror required');
 await siteRelay.sendEvent('https://entregas.fixture.invalid/api/integration/events',secret,record,1000);
 return {sent:1};
}}});
const next={'NextResponse':{json:(data,init)=>new Response(JSON.stringify(data),{...init,headers:{'content-type':'application/json',...init?.headers}})},after(){throw Error('unexpected after')}};
const entRoute=ent('app/api/integration/events/route.ts',{'next/server':next,'@/lib/integration/contracts':entContracts,'@/lib/integration/server/signature':entSign,'@/lib/integration/server/siteOrderPersistence':{},'@/lib/integration/server/siteRedelivery':{},'@/lib/integration/server/sitePixCopy':{isSitePixSignal:()=>false},'@/lib/integration/server/sitePixConfirmation':entReceiver,'@/lib/integration/server/contactCorrection':{}});
const siteRoute=site('src/app/api/integration/events/route.ts',{'next/server':next,'@/lib/integration/server/relay':{recoverDueOutboxLater:()=>{}},'@/lib/integration/contracts':siteContracts,'@/lib/integration/server/signature':siteSign,'@/lib/customerPush/server':{},'@/lib/integration/server/reversePersistence':{},'@/lib/integration/server/pixConfirmation':siteReceiver,'@/lib/integration/server/contactCorrection':{},'@/lib/integration/server/redelivery':{consumeRedeliveryDecision:async()=>{throw Error('unexpected redelivery decision')}},'@/lib/analytics/server/projector':{},'@/lib/server/observability':{startRouteTrace:()=>({id:'fixture'}),finishRouteTrace(){},errorCode:()=> 'fixture'}});
const orderId='site_fin01_bilateral',id=deliveryIdFor(orderId),at=new Date().toISOString();
const orderRef='Pedidos/'+orderId,deliveryRef='deliveries/'+id;
const cash={id,external_order_id:orderId,source_system:'dfl_site',fulfillment_mode:'delivery',payment_method:'dinheiro',is_paid:false,payment_state:'collect_on_delivery',value:63,customer_charge:63,change_for:100,site_order_status:'Pronto',site_order_commercial:{payment_method_raw:'dinheiro',total:63,change_for:100}};
const paid={...cash,payment_method:'pix',payment_state:'paid',is_paid:true,site_payment_confirmed_at:at,site_cash_pix_conversion_v1:finance.buildSiteCashPixProof(cash,at),pix_confirmation_notify_requested:true};
s.rows.set(orderRef,{sourceSystem:'dfl_site',metodoPagamento:'dinheiro',status:'Pronto',total:63,trocoPara:'100',isPaid:false,whatsappNotificationsConsent:true,whatsappNotificationsConsentAt:at});
d.rows.set(deliveryRef,paid);
d.rows.set('integration_external_identities/'+identity.externalIdentityLinkId({source_system:'dfl_site',external_entity_type:'order',external_entity_id:orderId}),{local_entity_id:id,external_entity_id:orderId,source_system:'dfl_site'});
const config={targetUrl:'https://site.fixture.invalid/api/integration/events',signingSecret:secret,timeoutMs:1000};
const originalFetch=global.fetch;
const actualFetch=async(url,init)=>{
 const u=new URL(url);
 const request=new Request(url,init);
 if(u.hostname==='site.fixture.invalid')return siteRoute.POST(request);
 if(u.hostname==='entregas.fixture.invalid')return entRoute.POST(request);
 throw Error('unexpected external network '+u.hostname);
};
const fake=(body,headers={},status=200)=>new Response(body===null?null:JSON.stringify(body),{status,headers:{'content-type':'application/json',...headers}});
(async()=>{
 const event=await producer.buildAtomicSitePixRecord(paid,at);
 const mirrorId='pix-site-v1-'+crypto.createHash('sha256').update(event.event_id).digest('hex');
 const expected={ok:true,accepted:true,cash_to_pix_confirmed:true,already_processed:false};
 global.fetch=actualFetch;
 env.DFL_SITE_CASH_PIX_V1_ENABLED='false';
 await assert.rejects(()=>entRelay.sendOne(event,config));
 assert.equal(s.rows.get(orderRef).metodoPagamento,'dinheiro');assert.equal(mirrorAttempts,0);
 env.DFL_SITE_CASH_PIX_V1_ENABLED='true';
 await assert.rejects(()=>entRelay.sendOne(event,{...config,signingSecret:'wrong-fixture-secret'}));
 assert.equal(s.rows.get(orderRef).metodoPagamento,'dinheiro');assert.equal(mirrorAttempts,0);
 // Commercial commit succeeds, but the mirror transport lies with generic 200.
 global.fetch=async(url,init)=>new URL(url).hostname==='entregas.fixture.invalid'?fake({ok:true,accepted:true}):actualFetch(url,init);
 await entRelay.sendOne(event,config);
 assert.equal(s.rows.get(orderRef).metodoPagamento,'pix');assert.equal(d.rows.get(deliveryRef).site_cash_pix_ack_event_id,undefined);
 const mirror=s.rows.get('integration_outbox/'+mirrorId);assert.equal(mirror.payload.cashToPixV1,true);
 for(const [body,header,status] of [[{ok:true,accepted:true},mirrorId,200],[expected,'wrong',200],[{...expected,already_processed:undefined},mirrorId,200],[{...expected,cash_to_pix_confirmed:false},mirrorId,200],[null,mirrorId,204]]){
  global.fetch=async()=>fake(body,{'x-dfl-event-id':header},status);
  await assert.rejects(()=>siteRelay.sendEvent('https://entregas.fixture.invalid/api/integration/events',secret,mirror,1000),/FIN01_CASH_PIX_ACK_UNCONFIRMED/);
 }
 for(const [body,header,status] of [[{ok:true,accepted:true},event.event_id,200],[expected,'wrong',200],[{...expected,already_processed:undefined},event.event_id,200],[null,event.event_id,204]]){
  global.fetch=async()=>fake(body,{'x-dfl-event-id':header},status);
  // A response claiming JSON with an empty body is rejected during JSON decoding, before the ACK-field check.
  await assert.rejects(()=>entRelay.sendOne(event,config),status===204?/Site respondeu JSON inválido/:/FIN01_CASH_PIX_ACK_UNCONFIRMED/);
 }
 // Replay the original signed request, with the original persisted mirror.
 global.fetch=actualFetch;
 await entRelay.sendOne(event,config);
 assert.equal(d.rows.get(deliveryRef).site_cash_pix_ack_event_id,mirrorId);
 assert.equal(d.rows.get(deliveryRef).site_order_commercial.payment_method_raw,'pix');
 assert.equal(d.rows.get(deliveryRef).site_order_commercial.change_for,undefined);
 assert.equal(s.rows.get(orderRef).dflCashPixConversionV1.previousChangeFor,'100');
 assert.equal(s.rows.get(orderRef).dflPixNotifyRequested,true);
 assert.equal(s.rows.get(orderRef).total,63);
 const snapshot=JSON.stringify([Array.from(s.rows),Array.from(d.rows)]);
 await entRelay.sendOne(event,config);
 assert.equal(JSON.stringify([Array.from(s.rows),Array.from(d.rows)]),snapshot);
 assert.equal([...s.rows.keys()].filter(k=>k.startsWith('integration_outbox/')).length,1);
 assert.equal([...d.rows.keys()].filter(k=>k.startsWith('integration_inbox/')).length,1);
 console.log('FIN01 BILATERAL: actual HMAC, both HTTP handlers and relay send functions; OFF, false ACK, wrong event, atomic receipts and replay PASS (simulated databases).');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{global.fetch=originalFetch});
