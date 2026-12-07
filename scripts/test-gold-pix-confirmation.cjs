'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const root='docs/integration/pix-confirmation-360/';
function compile(source,file){const c=ts.transpileModule(source,{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});assert(!(c.diagnostics||[]).some(d=>d.category===ts.DiagnosticCategory.Error),file);return c.outputText;}
const env={DFL_MESSAGING_INGEST_TOKEN:'fixture',DFL_BOT_PIX_CONFIRMATION_V2_ENABLED:'true'};
const rows=new Map();let handler;
const db={from:name=>{assert.equal(name,'dfl_messaging_outbox');return {insert:row=>({select:()=>({single:async()=>{const key=row.source+'|'+row.source_event_id;if(rows.has(key))return {error:{code:'23505'}};rows.set(key,row);return {data:{id:'fixture',status:row.status},error:null}}})})}}};
const load=(source,file,extra='',mock={})=>{const m={exports:{}};new Function('require','module','exports','Deno','console',compile(source+extra,file))(id=>{if(id==='https://esm.sh/@supabase/supabase-js@2')return {createClient:()=>db};if(id in mock)return mock[id];throw Error(id)},m,m.exports,{env:{get:k=>env[k]},serve:fn=>{handler=fn}},{error(){},log(){},warn(){}});return m.exports;};
const policy=load(fs.readFileSync('src/lib/integration/pixCustomerPolicy.ts','utf8'),'policy.ts');
const at=new Date().toISOString(),order={sourceSystem:'dfl_site',metodoPagamento:'Pix',status:'Pronto',pixKeyCopiedAt:at};
assert.equal(policy.pixPaid(order),false);assert.equal(policy.pixMessageAuthority(order,at),false);
const paid={...order,isPaid:true,paymentStatus:'paid',dflPixConfirmationAt:at,dflPixNotifyRequested:true};
assert.equal(policy.pixMessageAuthority(paid,at),true);
for(const patch of [{dflPixNotifyRequested:false},{status:'Cancelado'},{metodoPagamento:'cartao'},{dflPixConfirmationAt:'invalid'},{isPaid:false,paymentStatus:'pending'}])assert.equal(policy.pixMessageAuthority({...paid,...patch},at),false);
const worker=load(fs.readFileSync(root+'dfl-messaging-worker.ts.txt','utf8'),'worker.ts','\nexport {render,pixConfirmationValid,pixAuthorityMatches};');
const payload={pix_confirmation_v1:true,pix_confirmed_at:at,source_event_occurred_at:at,source_event_type:'order.payment_confirmed',payment_method:'pix',payment_status:'paid',is_paid:true,total:63,fulfillment_mode:'delivery'};
const id='SITE_SYNTHETIC_01';
assert(worker.pixConfirmationValid('site','order.payment_confirmed',id,payload));
assert.match(worker.render('order.payment_confirmed',payload,id,'Cliente'),/momento da entrega/);
assert.match(worker.render('order.payment_confirmed',{...payload,fulfillment_mode:'pickup'},id,'Cliente'),/momento da retirada/);
assert.equal(worker.render('order.payment_confirmed',{...payload,is_paid:false,payment_status:'pending'},id,'Cliente'),'');
assert.equal(worker.render('order.payment_confirmed',{...payload,fulfillment_mode:'external_delivery'},id,'Cliente'),'');
assert(worker.pixAuthorityMatches({event_type:'order.payment_confirmed',payload},{payment_confirmed:true,payment_method:'pix',pix_confirmed_at:at,pix_amount_cents:6300,pix_fulfillment:'delivery'}));
assert(!worker.pixAuthorityMatches({event_type:'order.payment_confirmed',payload},{payment_confirmed:true,payment_method:'pix',pix_confirmed_at:at,pix_amount_cents:6299,pix_fulfillment:'delivery'}));
load(fs.readFileSync(root+'dfl-messaging-ingest.ts.txt','utf8'),'ingest.ts');
const body={source:'site',event_type:'order.payment_confirmed',source_event_id:'fixture-event',order_id:id,customer_phone:'5534999999275',payload};
const post=(v,token='fixture')=>handler(new Request('https://fixture.invalid',{method:'POST',headers:{'x-dfl-messaging-token':token},body:JSON.stringify(v)}));
(async()=>{
 assert.equal((await post(body,'bad')).status,401);
 assert.equal((await post({...body,payload:{...payload,is_paid:false}})).status,403);
 assert.equal((await post({...body,payload:{...payload,payment_method:'cartao'}})).status,403);
 assert.equal((await post({...body,payload:{...payload,pix_confirmed_at:'invalid'}})).status,403);
 env.DFL_BOT_PIX_CONFIRMATION_V2_ENABLED='false';assert.equal((await post(body)).status,403);env.DFL_BOT_PIX_CONFIRMATION_V2_ENABLED='true';
 let res=await post(body);assert.equal(res.status,202,await res.clone().text());res=await post({...body,source_event_id:'second-origin-proof'});assert.equal(res.status,200);assert.equal((await res.json()).duplicate,true);
 const mid='dfl-12345678-1234-1234-1234-123456789abc',manual={...body,source:'manual',order_id:'entregas:'+mid,payload:{...payload,delivery_id:mid,manual_messaging_opt_in_v1:true,notify_whatsapp:true,fulfillment_mode:'pickup'}};
 assert.equal((await post({...manual,payload:{...manual.payload,notify_whatsapp:false}})).status,403);assert.equal((await post(manual)).status,202);assert.equal(rows.size,2);
 console.log('GOLD PIX: actual ingest and render, explicit consent, OFF, invalid proof, manual pickup and semantic deduplication PASS.');
})().catch(e=>{console.error(e);process.exitCode=1});

// A copy signal and unpaid state must survive every operational stage.
for(const status of ['Pendente','Aceito','Em Produção','Pronto','Saiu para Entrega','Finalizado']){const row={...order,status};assert.equal(policy.isPixOrder(row),true,status);assert.equal(policy.pixPaid(row),false,status);assert.equal(policy.validPixCopyAt(row.pixKeyCopiedAt),true,status);}
const card=fs.readFileSync('src/components/layout/OrderCard.tsx','utf8'),ui=fs.readFileSync('src/components/layout/AdminPixConfirmation.tsx','utf8');
assert.equal((card.match(/<AdminPixConfirmation /g)||[]).length,1);assert(card.indexOf('<AdminPixConfirmation ')<card.indexOf('{isExpanded && (',card.indexOf('<AdminPixConfirmation ')));assert(ui.includes('Tentar novamente')&&ui.includes('pagamento continua pendente')&&ui.includes('Confirmar recebimento'));

// Confirmation reuses the order's existing consent, never grants a new one.
const consented={...order,whatsappNotificationsConsent:true,whatsappNotificationsConsentAt:at};
assert.equal(policy.pixNoticeAuthorized(consented,at),true);
for(const patch of [{whatsappNotificationsConsent:false},{whatsappNotificationsConsentAt:undefined},{whatsappNotificationsConsentAt:new Date(Date.parse(at)+1000).toISOString()},{whatsappNotificationsOptOut:true},{whatsappOptOut:true},{messagingOptOut:true},{whatsappNotificationsConsentRevokedAt:at}])assert.equal(policy.pixNoticeAuthorized({...consented,...patch},at),false);
assert.ok(!ui.includes('setNotify')&&ui.includes('notifyCustomer:true'));
assert.ok(fs.readFileSync('src/app/api/admin/orders/confirm-pix/route.ts','utf8').includes('notify===true&&pixNoticeAuthorized(order,at)'));
assert.ok(fs.readFileSync('src/lib/integration/server/pixConfirmation.ts','utf8').includes('pixNoticeAuthorized(o,p.confirmedAt)'));
