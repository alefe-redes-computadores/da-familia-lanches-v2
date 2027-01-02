'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const cache=new Map();
function load(file){
 file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;
 const m={exports:{}};cache.set(file,m);
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',code)(name=>{
  const p=name.startsWith('@/')?path.resolve('src',name.slice(2)):name.startsWith('.')?path.resolve(path.dirname(file),name):null;
  if(!p)throw Error(name);return load(p+'.ts');
 },m,m.exports);return m.exports;
}
const {revisionFingerprint,revisionLines,reviseExistingOrderLines}=load('src/lib/adminOrderRevision.ts');
const item=(id,quantity,price,components=[])=>({id,name:id,quantity,price,components,compositionSnapshotVersion:2,compositionMissingCount:0,observation:'',selectedAddons:[]});
const order={sourceSystem:'dfl_site',status:'Em Produção',tipoEntrega:'pickup',metodoPagamento:'dinheiro',itens:[item('combo',2,10,[{id:'drink',name:'Bebida',quantity:2,category:'bebidas'}]),item('lanche',1,10)],subtotal:30,taxaEntrega:0,desconto:0,total:30,trocoPara:'50'};
const adjust=(o,rows)=>reviseExistingOrderLines(o,revisionFingerprint(o),rows);
const lines=[{quantity:1,observation:'Sem cebola'},{quantity:2,observation:''}];
const edited=adjust(order,lines);
assert.equal(edited.total,30);assert.equal(edited.itens[0].components[0].quantity,1);assert.equal(edited.itens[0].observation,'Sem cebola');
assert.equal(order.itens[0].components[0].quantity,2,'source immutable');
assert.equal(adjust(order,[{quantity:3,observation:''},lines[1]]).total,50);
assert.throws(()=>adjust({...order,trocoPara:'40'},[{quantity:3,observation:''},lines[1]]),/REVISION_CHANGE_REVIEW/);
assert.throws(()=>adjust({...order,tipoEntrega:'delivery'},[{quantity:3,observation:''},lines[1]]),/REVISION_PAYMENT_REVIEW/);
assert.throws(()=>adjust({...order,isPaid:true},[{quantity:3,observation:''},lines[1]]),/REVISION_PAYMENT_REVIEW/);
assert.throws(()=>adjust({...order,itens:[{...order.itens[0],compositionMissingCount:1},order.itens[1]]},lines),/REVISION_COMPOSITION_REVIEW/);
assert.throws(()=>adjust({...order,cupom:'SYNTHETIC'},lines),/REVISION_BENEFIT_REVIEW/);
assert.throws(()=>reviseExistingOrderLines({...order,commercialRevision:1},revisionFingerprint(order),lines),/REVISION_STALE/);
assert.equal(revisionLines({...order,status:'Finalizado'}),null);
assert.equal(revisionLines({...order,deliveryTrackingEvent:'route.started'}),null);
assert.throws(()=>adjust(order,[{quantity:0,observation:''},{quantity:0,observation:''}]),/REVISION_EMPTY/);
assert.throws(()=>adjust(order,[{quantity:1,observation:'',price:1},lines[1]]),/REVISION_INVALID/);
assert.equal(adjust(order,revisionLines(order)).changed,false);
assert.equal(adjust({...order,isPaid:true},[{quantity:2,observation:'sem cebola'},lines[1]].map((x,i)=>i===1?{...x,quantity:1}:x)).total,30);
console.log('M02 commercial revision: immutable pricing, quantity and components, verified totals, payment/benefit/route/stale guards PASS');
// V18: snapshot of terms is immutable; only unpaid cash can change net amount.
const terms={version:1,mode:'delivery',district:'Centro',deliveryBaseFee:6,deliveryThreshold:40,discount:{type:'percent',value:10,minOrder:20}};
const contracted={...order,tipoEntrega:'delivery',deliverySnapshot:{district:'Centro'},taxaEntrega:6,desconto:3,total:33,cupom:'CUPOM',commercialTerms:terms,trocoPara:'100'};
const extra=item('extra',1,20);
const plus=reviseExistingOrderLines(contracted,revisionFingerprint(contracted),revisionLines(contracted),{additions:[extra]});
assert.equal(plus.subtotal,50);assert.equal(plus.taxaEntrega,0);assert.equal(plus.desconto,5);assert.equal(plus.total,45);
assert.equal(contracted.total,33);assert.equal(plus.itens.length,3);
const discounted={...contracted,itens:plus.itens,subtotal:50,taxaEntrega:0,desconto:5,total:45};
assert.throws(()=>reviseExistingOrderLines(discounted,revisionFingerprint(discounted),[{quantity:2,observation:''},{quantity:1,observation:''},{quantity:0,observation:''}]),/REVISION_BENEFIT_REVIEW/);
assert.throws(()=>reviseExistingOrderLines({...contracted,isPaid:true},revisionFingerprint({...contracted,isPaid:true}),revisionLines(contracted),{additions:[extra]}),/REVISION_PAYMENT_REVIEW/);
assert.throws(()=>reviseExistingOrderLines({...contracted,taxaEntrega:5,total:32},revisionFingerprint({...contracted,taxaEntrega:5,total:32}),revisionLines(contracted),{additions:[extra]}),/REVISION_TERMS_REVIEW/);
assert.throws(()=>reviseExistingOrderLines({...contracted,metodoPagamento:'pix'},revisionFingerprint({...contracted,metodoPagamento:'pix'}),revisionLines(contracted),{additions:[extra]}),/REVISION_PAYMENT_REVIEW/);
assert.throws(()=>reviseExistingOrderLines({...contracted,trocoPara:'40'},revisionFingerprint({...contracted,trocoPara:'40'}),revisionLines(contracted),{additions:[extra]}),/REVISION_CHANGE_REVIEW/);
console.log('V18: additional line, contractual coupon/free delivery, no benefit withdrawal, paid/Pix/change protection PASS');
const {contentsLine,kitchenLines}=load('src/lib/orderComposition.ts');
const r29combo={...item('Combo R29',1,30,[{id:'a',name:'Alfa',quantity:1,category:'tradicionais'},{id:'b',name:'Beta',quantity:1,category:'tradicionais'},{id:'f',name:'Fanta',quantity:1,category:'bebidas'}]),unitRemovals:[{unit:1,removed:['m'],removedLabels:['Mussarela']},{unit:2,removed:['p'],removedLabels:['Presunto']}]};
const r29order={...order,itens:[r29combo],subtotal:30,total:30};
const r29edited=adjust(r29order,[{quantity:1,observation:'Separar para conferência'}]);
assert.deepEqual(r29edited.itens[0].components,r29combo.components);
assert.deepEqual(r29edited.itens[0].unitRemovals,r29combo.unitRemovals);
assert.equal(r29edited.total,30);
for(const snapshot of [r29combo,r29edited.itens[0]]){
 assert.match(contentsLine(snapshot),/Alfa.*Beta.*Fanta/);
 assert.match(kitchenLines(snapshot).join(' '),/sem mussarela/i);
 assert.match(kitchenLines(snapshot).join(' '),/sem presunto/i);
}
console.log('R29 revision: two sandwiches, beverage, unit removals and price preserved PASS');
