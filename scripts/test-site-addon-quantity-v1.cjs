'use strict';
/**
 * DFL addon-quantity contract v1 gate (derived harness of Sales Gate R1).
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
  addonIds:['cheese','egg','bacon'],bundleItems:undefined};
// Catálogo publicado é a única autoridade de preço: o produto de venda existe no banco simulado.
docs.set('CatalogoProdutos/sale-test',JSON.parse(JSON.stringify(fallbackProduct)));
for(const addon of [{id:'cheese',name:'Queijo',price:3},{id:'egg',name:'Ovo',price:1.99},{id:'bacon',name:'Bacon',price:2.99}])docs.set('CatalogoAdicionais/'+addon.id,{...addon,disponivel:true});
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
const loadReal=(file,requires={})=>{const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,(n)=>{if(Object.hasOwn(requires,n))return requires[n];throw Error('unexpected import '+n)});return m.exports};
const realPolicy=loadReal('src/lib/catalogAddonPolicy.ts');
const realGroups=loadReal('src/lib/catalogModifierGroups.ts',{'@/lib/catalogAddonPolicy':realPolicy});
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
  '@/data/addons':{ADDONS:[{id:'cheese',name:'Queijo',price:3,disponivel:true},{id:'egg',name:'Ovo',price:1.99,disponivel:true},{id:'bacon',name:'Bacon',price:2.99,disponivel:true}]},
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
  '@/lib/catalogAddonPolicy':realPolicy,
  '@/lib/catalogModifierGroups':realGroups,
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
const composition=real('src/lib/catalogComposition.ts',{}),drinks=real('src/lib/comboDrinkCheck.ts',{'@/lib/catalogComposition':composition});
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
function fakeRequire(name){ if(name==='@/lib/hmlSeed/policy')return{isHmlOrderRuntime:()=>false}; if(name==='node:crypto') return crypto; if(Object.hasOwn(fakeModules,name)) return fakeModules[name]; throw Error(`Sales gate: unexpected import ${name}`); }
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

const helper=loadReal('src/lib/addonQuantity.ts');
const cents=(n)=>Math.round(n*100);
const prices={cheese:3,egg:1.99,bacon:2.99};
function line(ids,quantity=1){
 const unit=20+ids.reduce((n,id)=>n+prices[id],0);const cost=unit*quantity;
 const id=nextAttempt();
 return {subtotal:cost,order:{clientRequestId:id,itens:[{id:'sale-test',quantity,selectedAddons:ids.map(i=>({id:i})),observation:''}],userName:'Cliente Teste',userPhone:'(34) 99999-9275',subtotal:cost,taxaEntrega:0,desconto:0,total:cost,endereco:'RETIRADA NO LOCAL',tipoEntrega:'pickup',metodoPagamento:'pix',pixMoment:'entrega',isAgendamento:false,scheduledFor:null,customerSnapshot:{name:'Cliente Teste'},deliverySnapshot:null}};
}
(async()=>{
 await check('helpers: agrupar, descrever e contar unidades',async()=>{
  const u=[{id:'egg',name:'Ovo',price:1.99},{id:'egg',name:'Ovo',price:1.99},{id:'bacon',name:'Bacon',price:2.99}];
  assert.deepEqual(helper.groupAddonUnits(u).map(r=>[r.id,r.quantity]),[['egg',2],['bacon',1]]);
  assert.equal(helper.describeAddonUnits(u),'2× Ovo, Bacon');assert.equal(helper.describeAddonUnits([u[2]]),'Bacon');assert.equal(helper.describeAddonUnits([]),'');
  assert.equal(helper.addonUnitCount(u,'egg'),2);assert.equal(helper.addonUnitsHaveRepeats(u),true);assert.equal(helper.addonUnitsHaveRepeats([u[0],u[2]]),false);
  assert.equal(helper.addonQuantityEnabled({}),true,'ligado por padrao (aprovado pelo proprietario)');assert.equal(helper.addonQuantityEnabled({DFL_ADDON_QUANTITY_V1:'true'}),true);assert.equal(helper.addonQuantityEnabled({DFL_ADDON_QUANTITY_V1:'false'}),false);
 });
 await check('flag OFF: repeticao segue rejeitada (ADDON_DUPLICATE) e nada e gravado',async()=>{
  process.env.DFL_ADDON_QUANTITY_V1='false';const n=docs.size;const r=await call(line(['egg','egg']));
  assert.equal(r.status,409,JSON.stringify(r.body));assert.equal(r.body.error,'ADDON_DUPLICATE');assert.equal(docs.size,n);
 });
 await check('flag OFF: pedido sem repeticao identico ao legado (sem campos novos)',async()=>{
  process.env.DFL_ADDON_QUANTITY_V1='false';const r=await call(line(['egg','bacon']));assert.equal(r.status,201,JSON.stringify(r.body));
  const it=docs.get('Pedidos/'+r.body.id).itens[0];assert.equal(it.addonSelections,undefined);assert.equal(it.addonContractVersion,undefined);assert.equal(it.selectedAddons.length,2);assert.equal(cents(it.price),cents(20+1.99+2.99));
 });
 process.env.DFL_ADDON_QUANTITY_V1='true';
 await check('flag ON: dois ovos + bacon, preco autoritativo e snapshot expandido + agrupado',async()=>{
  const r=await call(line(['egg','egg','bacon']));assert.equal(r.status,201,JSON.stringify(r.body));
  const order=docs.get('Pedidos/'+r.body.id);checkFirestoreValue(order);const it=order.itens[0];
  assert.equal(it.selectedAddons.length,3,'lista expandida para leitores legados');assert.deepEqual(it.selectedAddons.map(a=>a.id),['egg','egg','bacon']);
  assert.equal(cents(it.price),cents(20+1.99*2+2.99));assert.equal(it.addonContractVersion,1);
  assert.deepEqual(it.addonSelections.map(a=>[a.id,a.quantity,a.price]),[['egg',2,1.99],['bacon',1,2.99]]);assert.equal(cents(order.total),cents(20+1.99*2+2.99));
 });
 await check('flag ON: multiplicacao por quantidade do produto',async()=>{
  const r=await call(line(['egg','egg'],3));assert.equal(r.status,201,JSON.stringify(r.body));
  const order=docs.get('Pedidos/'+r.body.id);assert.equal(cents(order.total),cents((20+1.99*2)*3));assert.equal(order.itens[0].quantity,3);
 });
 await check('flag ON: preco adulterado pelo cliente e rejeitado (PRICE_CHANGED)',async()=>{
  const p=line(['egg','egg']);p.subtotal=20+1.99;p.order.subtotal=20+1.99;p.order.total=20+1.99;const n=docs.size;
  const r=await call(p);assert.notEqual(r.status,201);assert.equal(docs.size,n);
 });
 await check('flag ON: limite por soma de unidades (max 20 tecnico) e adicional fora da lista',async()=>{
  const many=Array(21).fill('egg');const r=await call(line(many));assert.notEqual(r.status,201);
  const bad=line(['egg','ghost']);const r2=await call(bad);assert.notEqual(r2.status,201);
 });
 await check('flag ON: idempotencia preservada para o mesmo pedido com unidades repetidas',async()=>{
  const p=line(['egg','egg']);const a=await call(p);assert.equal(a.status,201);const n=docs.size;const b=await call(p);assert.equal(b.status,200);assert.equal(b.body.id,a.body.id);assert.equal(docs.size,n);
 });
 await check('limites de grupo contam unidades com allowRepeat; sem flag legado rejeita repeticao',async()=>{
  const product={addonGroups:[{id:'g1',title:'Extras',min:0,max:2,addonIds:['egg','bacon','cheese']}],minAddonSelections:0,maxAddonSelections:3};
  assert.equal(realGroups.inspectProductSelections(product,['egg','egg'],{allowRepeat:true}).valid,true);
  assert.equal(realGroups.inspectProductSelections(product,['egg','egg','bacon'],{allowRepeat:true}).valid,false,'3 unidades no grupo max 2');
  assert.equal(realGroups.inspectProductSelections(product,['egg','egg']).valid,false,'legado preservado');
  assert.equal(realGroups.inspectProductSelections({maxAddonSelections:2},['egg','egg','egg'],{allowRepeat:true}).valid,false,'limite geral em unidades');
 });
 console.log('ADDON QUANTITY V1: '+ok+' cenarios aprovados. Flag ON por padrao (aprovado); false desliga.');
})().catch(e=>{console.error(e);process.exitCode=1});
