require("./lib/feature-source.cjs");
'use strict';
/**
 * DFL SITE P0 Sales Gate R1.
 * Executes the REAL TypeScript /api/orders POST with a strict in-memory Firestore
 * transaction. Never contacts Firebase, Vercel, WhatsApp or the real admin.
 * Detects regressions in serialization, idempotency, pricing and durable queues.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const crypto = require('node:crypto');
// R233-R3: the REAL pure street validator runs inside this offline transaction gate.
// This is intentionally not a permissive stub. No production writes or network.
const streetGuardCode=ts.transpileModule(
  fs.readFileSync('src/lib/streetNameSafety.ts','utf8'),
  {fileName:'src/lib/streetNameSafety.ts',compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}
).outputText;
const streetGuardModule={exports:{}};
new Function('module','exports',streetGuardCode)(streetGuardModule,streetGuardModule.exports);
assert.equal(typeof streetGuardModule.exports.streetNeedsClarification,'function','R233-R3 real street guard is callable');
const filename = 'src/app/api/orders/route.ts';
const source = fs.readFileSync(filename, 'utf8');
const compiled = ts.transpileModule(source, {
  fileName: filename, reportDiagnostics: true,
  compilerOptions: {target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}
});
assert.equal((compiled.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,'API compilavel');

// A mock must be strict enough to reproduce the exact type of Firestore failure
// that caused the real 2026-10-25 outage (undefined nested in a product).
function checkFirestoreValue(x, path='document') {
  assert.notEqual(x,undefined,`Firestore rejects undefined at ${path}`);
  if (x===null || typeof x!=='object' || x instanceof Date) return;
  if (Array.isArray(x)) { x.forEach((item,i)=>checkFirestoreValue(item,`${path}[${i}]`)); return; }
  if (Object.getPrototypeOf(x)!==Object.prototype) return; // timestamps/increments
  for (const [k,v] of Object.entries(x)) checkFirestoreValue(v,`${path}.${k}`);
}
const docs = new Map();
const actions = {after:[], relay:0, push:0, traces:[], transactions:0, failures:0};
let injectedFailure = null;
let verifiedEmail=false;const emailIntents=[];
const snapshot=(ref)=>{const data=docs.get(ref.path);return {id:ref.id,ref,exists:data!==undefined,data:()=>data};};
const ref=(path)=>({path,id:path.split('/').pop()});
const firestore={
  doc(path){return ref(path);},
  collection(name){return {doc(id){return ref(`${name}/${id}`)}}},
  async runTransaction(fn){
    actions.transactions++;
    const pending=[];
    const tx={
      async get(reference){return snapshot(reference);},
      create(reference,data){pending.push(['create',reference,data]);},
      set(reference,data,options){pending.push(['set',reference,data,options]);},
      update(reference,data){pending.push(['update',reference,data]);},
    };
    const outcome=await fn(tx);
    if (injectedFailure){const e=injectedFailure;injectedFailure=null;actions.failures++;throw e;}
    for (const [op,r,d] of pending){
      checkFirestoreValue(d,r.path);
      if(op==='create') assert(!docs.has(r.path),`create cannot overwrite: ${r.path}`);
    }
    for(const [op,r,d] of pending){
      docs.set(r.path,op==='create'?d:{...(docs.get(r.path)||{}),...d});
    }
    return outcome;
  }
};
// Realistic snapshot metadata; only an in-process sandbox.
docs.set('settings/delivery',{defaultFee:6});
docs.set('settings/commercial',{});
docs.set('settings/loja',{mode:'force_open'});
docs.set('TaxasDeEntrega/bairros/lista/tabela',{data:[{nome:'Centro',taxa:6}]});
const fv=()=>({kind:'server-timestamp'});
const fieldValue={serverTimestamp:fv,increment:(n)=>({kind:'increment',value:n})};
class Timestamp { toMillis(){return Date.now();} }
const fallbackProduct={id:'sale-test',name:'Teste de venda',category:'lanches',description:'',image:'',price:20,disponivel:true,
  minAddonSelections:undefined,maxAddonSelections:undefined,addonGroups:undefined,detailsTitle:undefined,detailsItems:undefined,
  addonIds:['cheese'],bundleItems:undefined};
// Catálogo publicado é a única autoridade de preço: o produto de venda existe no banco simulado.
docs.set('CatalogoProdutos/sale-test',JSON.parse(JSON.stringify(fallbackProduct)));
for(const addon of [{id:'cheese',name:'Queijo',price:3}])docs.set('CatalogoAdicionais/'+addon.id,{...addon,disponivel:true});
// R291-R2: compile the real pure print policy for the isolated sales gate.
const r291PolicySource=fs.readFileSync('src/lib/printing/printStationPolicy.ts','utf8');
const r291PolicyCompiled=ts.transpileModule(r291PolicySource,{fileName:'src/lib/printing/printStationPolicy.ts',
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const r291PolicyModule={exports:{}};
new Function('module','exports',r291PolicyCompiled)(r291PolicyModule,r291PolicyModule.exports);
assert.equal(typeof r291PolicyModule.exports.planSitePrintJobs,'function','R291 real print policy loaded');
const r291SalesPolicy={...r291PolicyModule.exports,planSitePrintJobs:(orderId,scheduled,env)=>{
  const planned=r291PolicyModule.exports.planSitePrintJobs(orderId,scheduled,{...env,DFL_PRINT_AUTO_ENABLED:'false'});
  assert.equal(planned.length,0,'R291 sales regression must not create print jobs when OFF');
  return planned;
}};
// addon-quantity v1: the REAL pure contract helpers run inside the sales gate (flag OFF by default).
const addonQuantityModule={exports:{}};
new Function('module','exports',ts.transpileModule(fs.readFileSync('src/lib/addonQuantity.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(addonQuantityModule,addonQuantityModule.exports);
const commercialLinksModule={exports:{}};
new Function('module','exports',ts.transpileModule(fs.readFileSync('src/lib/commercialLinks.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(commercialLinksModule,commercialLinksModule.exports);
const loadTsModule=require('./lib/ts-module-loader.cjs').loadTs;
const couponPolicyModule={exports:loadTsModule('src/lib/couponPolicy.ts')};
const phoneModule={exports:{}};
new Function('module','exports',ts.transpileModule(fs.readFileSync('src/lib/phoneBR.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(phoneModule,phoneModule.exports);
const orderAgreementModule={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync('src/lib/orderAgreement.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(orderAgreementModule,orderAgreementModule.exports);
const fakeModules={
  '@/lib/orderAgreement':orderAgreementModule.exports,
  '@/lib/integration/server/campaignStamp':{campaignStamp:async()=>({})},
  '@/lib/customerEmail/server':{recordCustomerEmail:(_tx,id,uid,_email,verified,requested)=>{assert.equal(verified,verifiedEmail);assert.equal(typeof requested,'boolean');if(verified&&requested)emailIntents.push({id,uid});},sendCustomerOrderEmail:async()=>{}},
  '@/lib/phoneBR':phoneModule.exports,
  '@/lib/couponPolicy':couponPolicyModule.exports,
  '@/lib/money':loadTsModule('src/lib/money.ts'),
  '@/lib/comboRemovals':loadTsModule('src/lib/comboRemovals.ts'),
  '@/lib/commercialLinks':commercialLinksModule.exports,
  '@/lib/addonQuantity':addonQuantityModule.exports,
  'next/server':{
    after(callback){actions.after.push(callback);},
    NextResponse:{json(payload,opts={}){return {status:opts.status||200,body:payload,headers:opts.headers||{}}}}
  },
  '@ctrl/crypto':crypto,
  '@/lib/integration/server/adminAuth':{adminAuth:{verifyIdToken:async()=>({uid:'client-uid',email:'buyer@example.invalid',name:'Cliente',email_verified:verifiedEmail})}},
  'firebase-admin/firestore':{FieldValue:fieldValue,Timestamp},
  '@/lib/integration/server/admin':{adminDb:firestore},
  '@/lib/adminPush/server':{sendAdminNewOrderPush:async()=>{actions.push++;return {sent:1}}},
  '@/data/products':{products:[fallbackProduct]},
  '@/data/addons':{ADDONS:[{id:'cheese',name:'Queijo',price:3,disponivel:true}]},
  '@/lib/integration/orderEvents':{buildOrderCreatedEvent:({orderId,order,occurredAt})=>({
    event_id:`evt-v1__order.created__${orderId}__created`,event_type:'order.created',
    occurred_at:occurredAt,source_system:'dfl_site',entity_type:'order',entity_id:orderId,
    schema_version:1,payload:{orderId,total:order.total}
  })},
  '@/lib/integration/contracts':{buildOutboxRecord:(event,now)=>({...event,status:'pending',attempts:0,created_at:now,updated_at:now})},
  '@/lib/integration/firestore':{INTEGRATION_COLLECTIONS:{outbox:'integration_outbox'}},
  '@/lib/schedulingConfig':{capacityForTime:()=>5,normalizeSchedulingConfig:()=>({}),scheduleSlotId:(v)=>v},
  '@/lib/storeSchedule':{
    normalizeStoreSettings:(data)=>({mode:data?.mode||'auto',testAllowedEmails:data?.testAllowedEmails||[]}),
    evaluateStoreStatus:(settings)=>({isOpen:settings.mode==='force_open'||settings.mode==='auto'||settings.mode==='platforms_pickup_only'}),
    canPlaceImmediateTestOrder:(settings,email)=>settings.mode==='test_open' &&
      Boolean(email)&&settings.testAllowedEmails.includes(String(email).toLowerCase()),
  },
  '@/lib/orderSchedulePolicy':{isScheduledValueAllowed:()=>true},
  '@/lib/catalogAddonPolicy':{addonPolicy:()=>({valid:true}),validAddonSelection:()=>true},
  '@/lib/catalogModifierGroups':{productGroupConfiguration:()=>({valid:true}),inspectProductSelections:()=>({valid:true})},
  '@/lib/commercialSettings':{normalizeCommercialSettings:()=>({}),freeDeliveryThreshold:()=>null},
  '@/lib/addressIntelligence':{inspectDistrict:(d)=>({valid:String(d||'').trim().length>=3}),matchDeliveryRate:(d,rates)=>rates.find(r=>r.nome===d)},
  '@/lib/streetNameSafety':streetGuardModule.exports,
  '@/lib/printing/printStationPolicy':r291SalesPolicy,
  '@/lib/integration/server/relay':{drainIntegrationOutboxEvent:async()=>{actions.relay++;return {sent:1,failed:0}}},
  '@/lib/server/observability':{errorCode:(e)=>e?.code||e?.name||'Error',startRouteTrace:()=>({id:'trace-test',startedAt:Date.now(),route:'orders.create'}),finishRouteTrace:(tr,outcome,details)=>actions.traces.push({outcome,details})}
};
// Módulo real de cupom na transação (mesmo código do servidor), com os dublês deste laboratório.
{const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync('src/lib/server/couponTransaction.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>n==='@/lib/couponPolicy'?couponPolicyModule.exports:fakeModules[n]);fakeModules['@/lib/server/couponTransaction']=m.exports;}
// Módulos reais: normalização do catálogo publicado e composição imutável do combo.
{const real=(file,requires)=>{const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>requires[n]??{});return m.exports;};
// Mesma normalização do catálogo publicado que o Site usa na vitrine e no pedido.
const deep=(file)=>{const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>n.startsWith('@/lib/')?deep('src/lib/'+n.slice(6)+'.ts'):n.startsWith('./')?deep('src/lib/'+n.slice(2)+'.ts'):{products:[],ADDONS:[]});return m.exports;};
fakeModules['@/lib/orderCatalogAuthority']=real('src/lib/orderCatalogAuthority.ts',{'@/lib/catalog':deep('src/lib/catalog.ts')});
const composition=real('src/lib/catalogComposition.ts',{'@/lib/comboSuggest':loadTsModule('src/lib/comboSuggest.ts')}),drinks=real('src/lib/comboDrinkCheck.ts',{'@/lib/catalogComposition':composition,'@/lib/one/bundleEvidence':loadTsModule('src/lib/one/bundleEvidence.ts')});
fakeModules['@/lib/comboAvailability']=real('src/lib/comboAvailability.ts',{});
fakeModules['@/lib/integration/orderEvents'].snapshotOrderBundleComponents=real('src/lib/integration/orderEvents.ts',{'@/lib/catalogComposition':composition,'@/lib/comboDrinkCheck':drinks,'@/data/products':{products:[]}}).snapshotOrderBundleComponents;}
// Cadastro de pagamento real: sem registro os três meios valem; meio desligado é recusado.
{const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync('src/lib/paymentFacts.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,()=>({CHECKOUT_PAYMENT_METHODS:['pix','cartao','dinheiro']}));fakeModules['@/lib/paymentFacts']=m.exports;}
{const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync('src/lib/testAccess.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,()=>({CHECKOUT_PAYMENT_METHODS:['pix','cartao','dinheiro']}));fakeModules['@/lib/testAccess']=m.exports;}
{const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync('src/lib/pixKey.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,()=>({CHECKOUT_PAYMENT_METHODS:['pix','cartao','dinheiro']}));fakeModules['@/lib/pixKey']=m.exports;}
// Regra real do momento do Pix (módulo puro).
fakeModules['@/lib/pixMoment']=require('./lib/ts-module-loader.cjs').loadTs('src/lib/pixMoment.ts');
fakeModules['@/lib/businessContact']={BUSINESS_CONTACT:{pixKey:'34900000000'}};
fakeModules['@/lib/baoSignals']={REFUSAL_LABELS:{},refusalKey:(c)=>c};fakeModules['@/lib/server/baoSignals']={recordBaoSignal:async()=>{}};
const exportsObject={};
const sandboxModule={exports:exportsObject};
function fakeRequire(name){ if(name==='node:crypto') return crypto; if(name==='@/lib/hmlSeed/policy')return{isHmlOrderRuntime:()=>false};if(Object.hasOwn(fakeModules,name)) return fakeModules[name]; throw Error(`Sales gate: unexpected import ${name}`); }
new Function('require','module','exports','console',compiled.outputText)(fakeRequire,sandboxModule,exportsObject,{info(){},log(){},warn(){},error(){}});
const route=sandboxModule.exports.POST;
assert.equal(typeof route,'function','Real POST export detected');
let unique=0;
const nextAttempt=()=>`sale_gate_${String(++unique).padStart(22,'0')}`;
function input(override={}){
 const id=override.clientRequestId||nextAttempt();
 const q=override.quantity||1;
 const addons=override.addons||[];
 const cost=(20+ (addons.includes('cheese')?3:0))*q;
 const mode=override.deliveryMode||'pickup';
 const fee=mode==='delivery'?6:0;
 const discount=override.discountAmount||0;
 const order={clientRequestId:id,itens:[{id:'sale-test',quantity:q,selectedAddons:addons.map(id=>({id})),observation:''}],
   userName:'Cliente Teste',userPhone:'(34) 99999-9275',subtotal:cost,taxaEntrega:fee,desconto:discount,total:cost+fee-discount,
   endereco:mode==='pickup'?'RETIRADA NO LOCAL':'Rua de Teste, 15 - Centro',tipoEntrega:mode,metodoPagamento:'pix',pixMoment:'entrega',
   isAgendamento:override.scheduled||false,scheduledFor:override.scheduled?'2026-11-01T19:00:00-03:00':null,
   customerSnapshot:{name:'Cliente Teste'},deliverySnapshot:mode==='pickup'?null:{cep:'38700-000',street:override.street??'Rua de Teste',number:'15',district:override.district||'Centro',complement:'',reference:''}};
 return {subtotal:cost,order,...(override.discountCode?{discount:{code:override.discountCode,expectedDiscount:discount}}:{})};
}
const request=(payload,auth=false)=>({headers:{get:(k)=>k.toLowerCase()==='authorization'&&auth?'Bearer client-test-token':null},text:async()=>JSON.stringify(payload)});
const call=(p,auth=false)=>route(request(p,auth));
let ok=0;
async function check(name,fn){try{await fn();++ok;console.log('✓',name);}catch(e){console.error('✗',name);throw e;}}
(async()=>{
 await check('Convidado: POST real grava pedido + duas filas atomicamente',async()=>{
  const p=input();const before=actions.after.length;const result=await call(p);
  assert.equal(result.status,201,JSON.stringify(result.body));assert.equal(result.body.ok,true);
  assert(result.body.id.startsWith('site_'));
  assert(docs.has('Pedidos/'+result.body.id));
  assert.equal([...docs.keys()].filter(k=>k.startsWith('integration_print_jobs/')).length,0,'R291: OFF must not emit print jobs');
  assert([...docs.keys()].some(k=>k.startsWith('integration_outbox/')));
  assert([...docs.keys()].some(k=>k.startsWith('AdminPushDispatches/')));
  assert.equal(actions.after.length,before+1);
  assert.equal(actions.relay,0);assert.equal(actions.push,0);
  const order=docs.get('Pedidos/'+result.body.id);checkFirestoreValue(order);assert.equal(order.orderEmailRequested,false,'guest cannot request email without verified authority');
  assert.equal(order.itens[0].price,20);assert.equal(order.total,20);
  const nested=order.itens[0];assert(!Object.hasOwn(nested,'addonGroups'),'Campos opcionais undefined proibidos');
  await actions.after.pop()();assert.equal(actions.relay,1);assert.equal(actions.push,1);
 });
 await check('R85: POST preserva DDD real e aceita DDI exatamente uma vez',async()=>{
  for(const [phone,expected] of [['+55 (34) 99999-9275','+5534999999275'],['(55) 99999-9275','+5555999999275']]){
   const p=input();p.order.userPhone=phone;const result=await call(p);
   assert.equal(result.status,201,JSON.stringify(result.body));
   assert.equal(docs.get('Pedidos/'+result.body.id).customerSnapshot.phoneE164,expected);
  }
 });
 await check('R85: telefone inválido não grava pedido nem outbox',async()=>{
  for(const phone of ['+1 555 999 0000','+55 34 99999 92756','34 99999 92756','abc 34 99999-9275']){
   const p=input();p.order.userPhone=phone;const before=docs.size;const jobs=actions.after.length;
   const result=await call(p);assert.equal(result.status,409);assert.equal(result.body.error,'PHONE_INVALID');
   assert.equal(docs.size,before);assert.equal(actions.after.length,jobs);
  }
 });
 await check('Pix sem escolha vale como na entrega; valor desconhecido não grava nada',async()=>{
  for(const [mode,moment] of [['pickup',undefined],['delivery',''],]){
   const p=input({deliveryMode:mode});if(moment===undefined)delete p.order.pixMoment;else p.order.pixMoment=moment;
   const r=await call(p);assert.equal(r.status,201,JSON.stringify(r.body));const saved=docs.get('Pedidos/'+r.body.id);
   assert.equal(saved.pixMoment,'entrega');assert(!saved.isPaid&&saved.paymentStatus!=='paid');
  }
  const p=input();p.order.pixMoment='agora';const before=docs.size,afterN=actions.after.length;const r=await call(p);
  assert.equal(r.status,409,JSON.stringify(r.body));assert.equal(r.body.error,'PAYMENT_PIX_MOMENT_REQUIRED');assert.equal(docs.size,before);assert.equal(actions.after.length,afterN);
 });
 await check('Pix antecipado e na entrega gravam o momento escolhido',async()=>{
  for(const moment of ['antecipado','entrega']){const p=input();p.order.pixMoment=moment;const r=await call(p);assert.equal(r.status,201);assert.equal(docs.get('Pedidos/'+r.body.id).pixMoment,moment);}
 });
 await check('Idempotencia: mesmo request retorna 200 e nao duplica filas',async()=>{
  const p=input();const created=await call(p);assert.equal(created.status,201);
  const before=docs.size;const afterN=actions.after.length;const rep=await call(p);
  assert.equal(rep.status,200);assert.equal(rep.body.id,created.body.id);
  assert.equal(docs.size,before);assert.equal(actions.after.length,afterN);
 });
 await check('Idempotencia: payload diferente no mesmo ID bloqueado',async()=>{
  const p=input();assert.equal((await call(p)).status,201);
  const altered=structuredClone(p);altered.order.metodoPagamento='cartao';
  const n=docs.size;const r=await call(altered);
  assert.equal(r.status,409);assert.equal(r.body.error,'IDEMPOTENCY_CONFLICT');assert.equal(docs.size,n);
 });
 await check('Google: autenticacao e contadores somente apos commit',async()=>{
  const p=input();const r=await call(p,true);assert.equal(r.status,201,JSON.stringify(r.body));
  assert.equal(docs.get('Pedidos/'+r.body.id).userId,'client-uid');
  assert(docs.has('Usuarios/client-uid'));assert(docs.has('Usuarios/client-uid/Loyalty/state'));
 });
 await check('Email: verified default, opt-out and replay preserve original preference',async()=>{
  verifiedEmail=true;try{
   const no=input();no.order.orderEmailRequested=false;const before=emailIntents.length;
   const first=await call(no,true);assert.equal(first.status,201);assert.equal(docs.get('Pedidos/'+first.body.id).orderEmailRequested,false);assert.equal(emailIntents.length,before);
   no.order.orderEmailRequested=true;const replay=await call(no,true);assert.equal(replay.status,200);assert.equal(replay.body.id,first.body.id);assert.equal(docs.get('Pedidos/'+first.body.id).orderEmailRequested,false);assert.equal(emailIntents.length,before);
   const yes=input();const next=await call(yes,true);assert.equal(next.status,201);assert.equal(docs.get('Pedidos/'+next.body.id).orderEmailRequested,true);assert.equal(emailIntents.length,before+1);
   const malformed=input();malformed.order.orderEmailRequested="true";const invalid=await call(malformed,true);assert.equal(invalid.status,201);assert.equal(docs.get('Pedidos/'+invalid.body.id).orderEmailRequested,false);assert.equal(emailIntents.length,before+1);
  }finally{verifiedEmail=false}
 });
 await check('Delivery: endereco correto e taxa autoritativa',async()=>{
  const p=input({deliveryMode:'delivery'});const r=await call(p);assert.equal(r.status,201,JSON.stringify(r.body));
  const doc=docs.get('Pedidos/'+r.body.id);assert.equal(doc.taxaEntrega,6);assert.equal(doc.total,26);assert.equal(doc.deliverySnapshot.district,'Centro');
 });
 await check('Delivery: bairro ausente nao grava pedido',async()=>{
  const p=input({deliveryMode:'delivery',district:'X'});const n=docs.size;const r=await call(p);
  assert.equal(r.status,409);assert.equal(r.body.error,'ADDRESS_INVALID');assert.equal(docs.size,n);
 });
 await check('R233-R3: Rua Deze incompleta nao grava pedido ou outbox',async()=>{
   const p=input({deliveryMode:'delivery',street:'Rua Deze'});
   const before=docs.size;const afterJobs=actions.after.length;
   const result=await call(p);
   assert.equal(result.status,409,JSON.stringify(result.body));
   assert.equal(result.body.error,'ADDRESS_INVALID');
   assert.equal(docs.size,before);
   assert.equal(actions.after.length,afterJobs);
 });
 await check('R233-R3: Rua Dezesseis preservada integralmente no pedido',async()=>{
   const p=input({deliveryMode:'delivery',street:'Rua Dezesseis'});
   const result=await call(p);
   assert.equal(result.status,201,JSON.stringify(result.body));
   const order=docs.get('Pedidos/'+result.body.id);
   assert.equal(order.deliverySnapshot.street,'Rua Dezesseis');
   assert(order.endereco.includes('Rua Dezesseis'));
 });
 await check('Adicional: preco calculado no servidor e serializacao segura',async()=>{
  const p=input({addons:['cheese']});const r=await call(p);assert.equal(r.status,201,JSON.stringify(r.body));
  const o=docs.get('Pedidos/'+r.body.id);assert.equal(o.total,23);assert.equal(o.itens[0].selectedAddons[0].name,'Queijo');checkFirestoreValue(o);
 });
 await check('Preco adulterado ou carrinho divergente nao grava',async()=>{
  const p=input();p.order.total=1;const n=docs.size;const r=await call(p);
  assert.equal(r.status,409);assert.equal(r.body.error,'PRICE_CHANGED');assert.equal(docs.size,n);
 });
 await check('Cupom valido desconta sem afetar outro pedido',async()=>{
  docs.set('Cupons/DESC5',{ativo:true,tipo:'fixed',valor:5});
  const p=input({discountCode:'DESC5',discountAmount:5});const r=await call(p);
  assert.equal(r.status,201,JSON.stringify(r.body));assert.equal(docs.get('Pedidos/'+r.body.id).total,15);
 });
 await check('Cupom inexistente nao grava pedido parcial',async()=>{
  const p=input({discountCode:'INVALIDO',discountAmount:5});const n=docs.size;const r=await call(p);
  assert.equal(r.status,409);assert.equal(r.body.error,'COUPON_NOT_FOUND');assert.equal(docs.size,n);
 });
 await check('Agendamento: vaga e data gravadas atomicamente',async()=>{
  const p=input({scheduled:true});const r=await call(p);assert.equal(r.status,201,JSON.stringify(r.body));
  const o=docs.get('Pedidos/'+r.body.id);assert.equal(o.status,'Agendado');assert.equal(o.isAgendamento,true);
  assert([...docs.keys()].some(k=>k.startsWith('schedule_slots/')));
 });
 await check('Erro Firestore: rollback da transacao sem outbox/FCM orfas',async()=>{
  const p=input();const before=docs.size;injectedFailure=Object.assign(new Error('resource exhausted'),{code:8});
  const result=await call(p);assert.equal(result.status,409);assert.equal(result.body.error,'SERVICE_BUSY');assert.equal(docs.size,before);
 });
 await check('Falha inesperada: resposta sem dados internos e sem gravacao',async()=>{
  const p=input();const before=docs.size;injectedFailure=new Error('secret technical error XYZ');
  const result=await call(p);assert.equal(result.status,500);assert.equal(result.body.error,'ORDER_FAILED');assert.equal(docs.size,before);
  assert(actions.traces.some(t=>t.outcome==='error'&&t.details.failureKind));
 });
 await check('Checkout: timeout e rede preservam carrinho e chave de pedido',async()=>{
  const client=fs.readFileSync('src/lib/orderRepository.ts','utf8');
  const ui=fs.readFileSync('src/components/ui/CheckoutModal.tsx','utf8');
  const safety=fs.readFileSync('src/lib/checkoutFallbackSafety.ts','utf8');
  assert(client.includes('ORDER_TIMEOUT')&&client.includes('ORDER_NETWORK'));
  assert(ui.includes('orderAttemptRef.current')&&ui.includes('clearConfirmedCart()'));
  assert(ui.includes('if (submittedCart !== currentCart) return false;'));
  assert(ui.includes('getCheckoutStoreAccess(currentUser?.email, true)'));
  assert(safety.includes('SERVICE_CONFIG'));
 });
 await check('API nao depende do relay nem do push antes de retornar',async()=>{
  const p=source.indexOf('const result = await adminDb.runTransaction');
  const a=source.indexOf('after(async () =>',p);
  const r=source.indexOf('return NextResponse.json(\n      {\n        ok: true,',a);
  assert(p>=0&&a>p&&r>a);
  const between=source.slice(p,r);
  assert(!/^[ \t]{4,8}await\s+(?:sendAdminNewOrderPush|drainIntegrationOutboxEvent)/m.test(between));
 });
 await check('R2: loja fechada rejeita pedido imediato sem gravar nada',async()=>{
   const before=docs.size;docs.set('settings/loja',{mode:'force_closed'});
   const beforeJobs=actions.after.length;
   try{
     const result=await call(input());
     assert.equal(result.status,409);assert.equal(result.body.error,'SCHEDULE_REQUIRED');
     assert.equal(docs.size,before);assert.equal(actions.after.length,beforeJobs);
   }finally{docs.set('settings/loja',{mode:'force_open'});}
 });
 await check('R2: whitelist nao autoriza convidados em modo teste',async()=>{
   const before=docs.size;docs.set('settings/loja',{mode:'test_open',testAllowedEmails:['buyer@example.invalid']});
   try{
     const result=await call(input(),false);
     assert.equal(result.status,409);assert.equal(result.body.error,'STORE_MAINTENANCE');assert.equal(docs.size,before);
   }finally{docs.set('settings/loja',{mode:'force_open'});}
 });
 await check('R2: login Google autorizado em modo teste aceita imediato',async()=>{
   docs.set('settings/loja',{mode:'test_open',testAllowedEmails:['buyer@example.invalid']});
   try{
     const r=await call(input(),true);assert.equal(r.status,201,JSON.stringify(r.body));
     assert.equal(docs.get('Pedidos/'+r.body.id).customerMode,'google');
   }finally{docs.set('settings/loja',{mode:'force_open'});}
 });
 await check('R2: modo teste com email diferente rejeita',async()=>{
   const n=docs.size;docs.set('settings/loja',{mode:'test_open',testAllowedEmails:['someoneelse@example.invalid']});
   try{const r=await call(input(),true);assert.equal(r.status,409);assert.equal(r.body.error,'STORE_MAINTENANCE');assert.equal(docs.size,n);}
   finally{docs.set('settings/loja',{mode:'force_open'});}
 });
 await check('Pix: o pedido guarda a chave vigente e a repetição devolve a mesma',async()=>{
   docs.set('store_private/pix',{key:'loja@example.invalid'});
   const p=input();
   try{
     const first=await call(p);assert.equal(first.status,201,JSON.stringify(first.body));
     assert.equal(first.body.pixKey,'loja@example.invalid');assert.equal(docs.get('Pedidos/'+first.body.id).pixKeySnapshot,'loja@example.invalid');
     docs.set('store_private/pix',{key:'nova@example.invalid'});
     const again=await call(p);assert.equal(again.status,200);assert.equal(again.body.pixKey,'loja@example.invalid');
   }finally{docs.delete('store_private/pix');}
   const published=await call(input());assert.equal(published.body.pixKey,'34900000000','sem cadastro vale a chave publicada');
   const n=docs.size;docs.set('store_private/pix',{key:''});
   try{const r=await call(input());assert.equal(r.status,409);assert.equal(r.body.error,'PAYMENT_UNAVAILABLE');assert.equal(docs.size,n+1,'só o documento de teste foi acrescentado');}
   finally{docs.delete('store_private/pix');}
 });
 await check('R2: a lista privada de teste vale acima do campo público antigo',async()=>{
   const n=docs.size;docs.set('settings/loja',{mode:'test_open',testAllowedEmails:['buyer@example.invalid']});docs.set('store_private/testAccess',{emails:[]});
   try{const r=await call(input(),true);assert.equal(r.status,409);assert.equal(r.body.error,'STORE_MAINTENANCE');}
   finally{docs.delete('store_private/testAccess');docs.set('settings/loja',{mode:'force_open'});}
   assert.equal(docs.size,n);
 });
 await check('R2: idempotencia recupera pedido mesmo apos fechar a loja',async()=>{
   const p=input();const first=await call(p);assert.equal(first.status,201);
   const n=docs.size;const jobs=actions.after.length;
   docs.set('settings/loja',{mode:'force_closed'});
   try{const recovered=await call(p);assert.equal(recovered.status,200);assert.equal(recovered.body.id,first.body.id);
     assert.equal(docs.size,n);assert.equal(actions.after.length,jobs);}
   finally{docs.set('settings/loja',{mode:'force_open'});}
 });
 await check('R2: agendamento continua respeitando regra de vagas com loja fechada',async()=>{
   docs.set('settings/loja',{mode:'force_closed'});
   try{const r=await call(input({scheduled:true}));assert.equal(r.status,201,JSON.stringify(r.body));
      assert.equal(docs.get('Pedidos/'+r.body.id).status,'Agendado');}
   finally{docs.set('settings/loja',{mode:'force_open'});}
 });
 await check('Forma de pagamento desligada no Admin é recusada sem gravar pedido',async()=>{
  docs.set('settings/paymentFacts',{disabledMethods:['pix']});
  try{
    const before=docs.size;
    const denied=await call(input({}));
    assert.equal(denied.status,409);assert.equal(denied.body.error,'PAYMENT_DISABLED');assert.equal(docs.size,before);
  }finally{docs.delete('settings/paymentFacts');}
  assert.equal((await call(input({}))).status,201);
});
await check('Modo Plataformas: entrega imediata e agendada rejeitadas, retirada aceita',async()=>{
   docs.set('settings/loja',{mode:'platforms_pickup_only'});
   try{
     for(const auth of [false,true])for(const scheduled of [false,true]){
       const before=docs.size, jobs=actions.after.length;
       const denied=await call(input({deliveryMode:'delivery',scheduled}),auth);
       assert.equal(denied.status,409);assert.equal(denied.body.error,'STORE_PICKUP_ONLY');assert.equal(docs.size,before);assert.equal(actions.after.length,jobs);
       const allowed=await call(input({deliveryMode:'pickup',scheduled}),auth);
       assert.equal(allowed.status,201,JSON.stringify(allowed.body));
       assert.equal(docs.get('Pedidos/'+allowed.body.id).tipoEntrega,'pickup');
     }
   }finally{docs.set('settings/loja',{mode:'force_open'});}
 });
 await check('Manutencao: nenhum agendamento, inclusive conta de teste',async()=>{
   docs.set('settings/loja',{mode:'test_open',testAllowedEmails:['buyer@example.invalid']});
   try{for(const auth of [false,true])for(const deliveryMode of ['pickup','delivery']){
     const before=docs.size,jobs=actions.after.length;const r=await call(input({scheduled:true,deliveryMode}),auth);
     assert.equal(r.status,409);assert.equal(r.body.error,'STORE_MAINTENANCE');assert.equal(docs.size,before);assert.equal(actions.after.length,jobs);
   }}finally{docs.set('settings/loja',{mode:'force_open'});}
 });
 await check('Combo: retirada por lanche entra no pedido; escolha inexistente ou recado divergente recusados',async()=>{
  docs.set('CatalogoProdutos/lanche-unit',{name:'Jatobá',price:12,category:'tradicionais',description:'pão, hambúrguer e cebola',detailsItems:['pão','hambúrguer','cebola'],removableIngredients:[{id:'cebola',label:'Cebola'}],disponivel:true,image:''});
  docs.set('CatalogoProdutos/combo-unit',{name:'Dupla',price:20,category:'combos',description:'2 lanches',bundleItems:[{productId:'lanche-unit',quantity:2}],disponivel:true,image:''});
  const combo=(observation,unitRemovals)=>{const p=input();p.order.itens=[{id:'combo-unit',quantity:1,selectedAddons:[],observation,unitRemovals}];return p;};
  const done=await call(combo('Lanche 2 (Jatobá): sem cebola. Capricha',[{unit:2,removed:['cebola']}]));
  assert.equal(done.status,201,JSON.stringify(done.body));
  const item=docs.get('Pedidos/'+done.body.id).itens[0];checkFirestoreValue(item);
  assert.deepEqual(item.unitRemovals,[{unit:2,removed:['cebola'],productId:'lanche-unit',removedLabels:['cebola']}]);
  assert.equal(item.price,20,'retirada não mexe no preço');
  for(const [note,choices] of [['Lanche 2 (Jatobá): sem cebola',[{unit:3,removed:['cebola']}]],['Lanche 1 (Jatobá): sem cebola',[{unit:2,removed:['cebola']}]],['',[{unit:1,removed:['bacon']}]]]){
   const before=docs.size;const refused=await call(combo(note,choices));assert.equal(refused.status>=400,true,note);assert.equal(docs.size,before);
  }
  // Catálogo vivo: item do combo pausado pelo Gestor recusa o pedido, sem gravar nada.
  docs.set('CatalogoProdutos/lanche-unit',{...docs.get('CatalogoProdutos/lanche-unit'),disponivel:false});
  const before=docs.size,paused=await call(combo('',[]));
  assert.equal(paused.status,409,JSON.stringify(paused.body));assert.equal(docs.size,before);
 });
 console.log(`\nDFL SITE SALES CRITICAL R1+R2: ${ok} cenarios aprovados. REAL POST transpiled; ZERO production writes.`);
})().catch((e)=>{console.error(e.stack||e);process.exitCode=1});
