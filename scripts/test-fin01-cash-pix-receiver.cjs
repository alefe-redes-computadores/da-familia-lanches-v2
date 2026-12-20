'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),{createHash}=require('node:crypto');
function load(file,mocks,env){
 const output=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert(!(output.diagnostics||[]).some(d=>d.category===ts.DiagnosticCategory.Error));
 const m={exports:{}};
 new Function('require','module','exports','process',output.outputText)(id=>{if(id in mocks)return mocks[id];throw Error('Unexpected module: '+id)},m,m.exports,{env});
 return m.exports;
}
const env={DFL_BOT_PIX_SYNC_ENABLED:'true',DFL_BOT_PIX_CONFIRMATION_V2_ENABLED:'true',DFL_SITE_CASH_PIX_V1_ENABLED:'false'};
const policy=load('src/lib/integration/pixCustomerPolicy.ts',{},env);
const at=new Date().toISOString(),orderId='site_fixture',deliveryId='site-order-v1__'+orderId;
const event=(conversion=true,amountCents=6300)=>{
 const id='pix-entregas-v1-'+createHash('sha256').update(JSON.stringify(conversion?[orderId,at,amountCents,'cash_to_pix_v1']:[orderId,at,amountCents])).digest('hex');
 return {event_id:id,event_type:'delivery.payment_confirmed',source_system:'dfl_entregas',entity_type:'delivery',entity_id:deliveryId,schema_version:1,occurred_at:at,payload:{orderId,deliveryId,confirmedAt:at,amountCents,method:'pix',paid:true,notifyCustomer:true,...(conversion?{cashToPixV1:true}:{})}};
};
const rows=new Map(),ref='Pedidos/'+orderId;
const seed={sourceSystem:'dfl_site',metodoPagamento:'dinheiro',status:'Pronto',total:63,trocoPara:'100',isPaid:false,whatsappNotificationsConsent:true,whatsappNotificationsConsentAt:at};
const reset=patch=>{rows.clear();rows.set(ref,{...seed,...patch});};
let relayCalls=0;
const db={collection:c=>({doc:id=>c+'/'+id}),runTransaction:async fn=>{
 const staged=new Map();
 const result=await fn({get:async key=>({exists:rows.has(key),data:()=>rows.get(key)}),create:(key,value)=>{assert(!rows.has(key)&&!staged.has(key));staged.set(key,value)},update:(key,patch)=>{assert(rows.has(key));staged.set(key,{...rows.get(key),...patch})}});
 for(const [k,v] of staged)rows.set(k,v);
 return result;
}};
const receiptIntegrity=load('src/lib/integration/server/receiptIntegrity.ts',{'node:crypto':{createHash}},env);
const receiver=load('src/lib/integration/server/pixConfirmation.ts',{'server-only':{},'node:crypto':{createHash},'./admin':{adminDb:db},'./receiptIntegrity':receiptIntegrity,'../contracts':{buildIntegrationEvent:v=>v,buildOutboxRecord:v=>v},'./relay':{drainIntegrationOutboxEvent:async()=>{relayCalls++;return {sent:1}}},'../pixCustomerPolicy':policy},env);
async function rejected(e){const before=JSON.stringify([...rows]),calls=relayCalls;await assert.rejects(receiver.consumePixConfirmation(e));assert.equal(JSON.stringify([...rows]),before);assert.equal(relayCalls,calls);}
(async()=>{
 reset();await rejected(event());
 env.DFL_SITE_CASH_PIX_V1_ENABLED='true';
 for(const patch of [{isPaid:true},{pago:true},{paymentStatus:'paid'},{metodoPagamento:'cartao'},{metodoPagamento:'pix'},{status:'Cancelado'},{total:64},{paymentSplits:[{}]},{dflPixConfirmationAt:at},{dflPixConfirmationEventId:'old'}]){reset(patch);await rejected(event());}
 reset();await rejected(event(false));await rejected({...event(),payload:{...event().payload,cashToPixV1:false}});await rejected(event(true,6400));
 const e=event();assert.equal((await receiver.consumePixConfirmation(e)).cash_to_pix_confirmed,true);
 const paid=rows.get(ref);assert.equal(paid.metodoPagamento,'pix');assert.equal(paid.isPaid,true);assert.equal(paid.total,63);assert.equal(paid.trocoPara,null);assert.equal(paid.dflCashPixConversionV1.previousChangeFor,'100');assert.equal(paid.dflPixNotifyRequested,true);
 assert.equal([...rows.keys()].filter(k=>k.startsWith('integration_outbox/')).length,1);
 const mirror=[...rows.entries()].find(([k])=>k.startsWith('integration_outbox/'))[1];assert.equal(mirror.payload.cashToPixV1,true);assert.equal(mirror.causation_id,e.event_id);
 const replay=await receiver.consumePixConfirmation(e);assert.equal(replay.already_processed,true);assert.equal(replay.cash_to_pix_confirmed,true);assert.equal(rows.size,3);
 reset({whatsappNotificationsConsent:false});await receiver.consumePixConfirmation(event());assert.equal(rows.get(ref).dflPixNotifyRequested,false);
 reset({metodoPagamento:'pix'});await receiver.consumePixConfirmation(event(false));assert.equal(rows.get(ref).isPaid,true);assert.equal(rows.get(ref).dflCashPixConversionV1,undefined);
 console.log('FIN01 SITE RECEIVER: flag OFF, exact identity/amount, prior settlement, consent, atomic conversion and replay PASS (synthetic transaction).');
})().catch(e=>{console.error(e);process.exitCode=1});
