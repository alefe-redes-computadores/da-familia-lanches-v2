'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),crypto=require('node:crypto');
function load(path,deps={}){const m={exports:{}};const js=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',js)(id=>{if(Object.hasOwn(deps,id))return deps[id];throw Error('unexpected import '+id)},m,m.exports);return m.exports;}
const contracts=load('src/lib/integration/contracts.ts'),phone=load('src/lib/phoneBR.ts'),policy=load('src/lib/integration/server/messagingR11Policy.ts');
const docs=new Map(),writes=[];
const ref=path=>({path,get:async()=>snapshot(path)});
const snapshot=path=>({exists:docs.has(path),data:()=>structuredClone(docs.get(path))});
const db={collection:name=>({doc:id=>ref(name+'/'+id)}),runTransaction:async fn=>{
 const staged=[];
 const out=await fn({get:async r=>snapshot(r.path),update:(r,v)=>staged.push(['update',r.path,v]),create:(r,v)=>staged.push(['create',r.path,v])});
 for(const [op,p,v] of staged){if(op==='create'&&docs.has(p))throw Error('duplicate create');}
 for(const [op,p,v] of staged){docs.set(p,op==='update'?{...docs.get(p),...v}:v);writes.push([op,p]);}return out;
}};
let transport=true;
const service=load('src/lib/integration/server/contactCorrection.ts',{'server-only':{},'node:crypto':crypto,'./admin':{adminDb:db},'../contracts':contracts,'@/lib/phoneBR':phone,'./relay':{drainIntegrationOutboxEvent:async id=>{if(!transport)throw Error('offline');const p='integration_outbox/'+encodeURIComponent(id);if(docs.has(p))docs.set(p,{...docs.get(p),status:'sent'});return {sent:1};}}});
const oid='SITE_SYNTHETIC_01',did='site-order-v1__'+oid,orderPath='Pedidos/'+oid,rev=n=>'contact-r85-'+String(n).repeat(64);
const initial={sourceSystem:'dfl_site',status:'Pronto',userId:'customer-synthetic',total:50,userPhone:'55349999275',customerSnapshot:{id:'customer-synthetic',name:'Fixture',phone:'55349999275',phoneE164:'+5555349999275'},whatsappNotificationsConsent:true,whatsappNotificationsConsentSource:'checkout_r12_explicit'};
docs.set(orderPath,initial);
const event=(n,old,previousRevision,newPhone,consent)=>contracts.buildIntegrationEvent({event_id:rev(n),event_type:'delivery.contact_correction_requested',entity_type:'delivery',entity_id:did,source_system:'dfl_entregas',occurred_at:'2026-11-29T15:00:00.000Z',payload:{orderId:oid,deliveryId:did,revision:rev(n),previousRevision,expectedPhone:old,phoneE164:newPhone,consent,actorUid:'fixture-operator'}});
(async()=>{
 const first=event(1,'5555349999275','','+5534999999275',false);
 transport=false;
 const result=await service.consumeContactCorrection(first);assert.equal(result.mirrored,false);assert.equal(result.contact_revision,rev(1));
 const order=docs.get(orderPath);assert.equal(order.userId,initial.userId);assert.equal(order.customerSnapshot.id,initial.customerSnapshot.id);
 assert.equal(order.status,'Pronto');assert.equal(order.total,50);assert.equal(order.customerSnapshot.phoneE164,'+5534999999275');assert.equal(order.whatsappNotificationsConsent,false);
 assert.equal(writes.length,3);assert(!writes.some(x=>/notification|Usuarios/.test(x[1])));
 const mirror=[...docs.values()].find(x=>x.event_type==='order.contact_corrected');assert.equal(mirror.causation_id,rev(1));assert.equal(mirror.payload.phoneE164,'+5534999999275');
 transport=true;const duplicate=await service.consumeContactCorrection(first);assert.equal(duplicate.already_processed,true);assert.equal(duplicate.mirrored,true);assert.equal(writes.length,3);
 await assert.rejects(()=>service.consumeContactCorrection(event(2,'5555349999275','','+5534999999276',true)),/outra sessão/);assert.equal(writes.length,3);
 await assert.rejects(()=>service.consumeContactCorrection({...first,payload:{...first.payload,consent:true}}),/conflitante/);
 const second=event(2,'5534999999275',rev(1),'+5534999999276',true);
 await service.consumeContactCorrection(second);assert.equal(docs.get(orderPath).contactCorrectionEventId,rev(2));assert.equal(docs.get(orderPath).whatsappNotificationsConsent,true);assert.equal(docs.get(orderPath).whatsappNotificationsConsentSource,'operator_r85_confirmed');
 await assert.rejects(()=>service.consumeContactCorrection(first),/superada/);
 docs.set(orderPath,{...docs.get(orderPath),status:'Finalizado'});
 await assert.rejects(()=>service.consumeContactCorrection(event(3,'5534999999276',rev(2),'+5534999999277',true)),/encerrado/);
 assert.throws(()=>service.parseContactCorrection({...first,payload:{...first.payload,phoneE164:'+1 555 123 4567'}}),/inválida/);
 assert.throws(()=>service.parseContactCorrection({...first,payload:{...first.payload,deliveryId:'outro'}}),/inválida/);
 const corrected={contactCorrectedAt:'2026-11-29T15:05:00.000Z'};
 assert.equal(policy.r85ContactIntentIsStale({source_event_occurred_at:'2026-11-29T15:04:00.000Z',created_at:'2026-11-29T15:06:00.000Z'},corrected),true);
 assert.equal(policy.r85ContactIntentIsStale({source_event_occurred_at:'2026-11-29T15:06:00.000Z'},corrected),false);
 assert.equal(policy.r85ContactIntentIsStale({},corrected),true);
 assert.equal(policy.r85ContactIntentIsStale({},{}),false);
 console.log('R85 SITE CONTACT: transação real simulada, CAS, recibo, mirror recovery, identidade, consentimento e estágio obsoleto OK.');
})().catch(e=>{console.error(e);process.exitCode=1});
