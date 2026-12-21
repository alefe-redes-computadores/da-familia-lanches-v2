'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const cache=new Map();
function load(file){
 if(cache.has(file))return cache.get(file);
 const m={exports:{}};cache.set(file,m.exports);
 const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',out)(id=>load(id.startsWith('@/')?path.resolve('src',id.slice(2)+'.ts'):path.resolve(path.dirname(file),id+'.ts')),m,m.exports);
 return m.exports;
}
const producer=load(path.resolve('src/lib/integration/orderEvents.ts')),receipt=load(path.resolve('src/lib/thermalReceipt.ts'));
const combo={id:'custom-combo',name:'Combo sintético',category:'combos',price:20,bundleItems:[{productId:'custom-live-child',quantity:3,note:'Separar <molho>'},{productId:'unresolved-child',quantity:1}]};
const child={id:'custom-live-child',name:'Componente do catálogo <real>',category:'tradicionais',price:5};
const stored={...combo,quantity:2,...producer.snapshotOrderBundleComponents(combo,[child],2),selectedAddons:[],observation:'Sem cebola'};
assert.equal(stored.components.length,1);
assert.equal(stored.components[0].quantity,6);
assert.equal(stored.compositionMissingCount,1);
const event=producer.orderItemsSnapshot([stored])[0];
assert.equal(event.components[0].name,child.name);
assert.equal(event.components[0].quantity,6);
assert.equal(event.compositionMissingCount,1);
assert.deepEqual(producer.orderItemsSnapshot([{...stored,bundleItems:[{productId:'another-product',quantity:50}]}])[0].components,event.components,'stored snapshot does not rebuild from mutable bundle');
for(const width of ['58','80']){
 const html=receipt.buildThermalReceiptHtml({id:'synthetic-order',itens:[stored],total:40,tipoEntrega:'delivery',status:'Em Produção'},width);
 assert(html.includes('6× Componente do catálogo &lt;real&gt;'));
 assert(!html.includes('12× Componente'));
 assert(html.includes('Separar &lt;molho&gt;'));
 assert(html.includes('composição incompleta no registro'));
 assert(html.includes('Sem cebola'));
 assert(!html.includes('window.onload=function(){window.print()'));
}
const legacy=receipt.buildThermalReceiptHtml({itens:[{...combo,detailsItems:['Detalhe histórico <texto>'],quantity:1}]},'58');
assert(legacy.includes('Detalhe registrado: Detalhe histórico &lt;texto&gt;'));
assert(!legacy.includes('Componente do catálogo'),'legacy receipt never invents a component from another catalog version');
console.log('ONE composition: immutable live-catalog snapshot, quantities, missing references, paper 58/80, historical and escaping PASS');

const fanta={id:'fanta-1l',name:'Fanta 1L',category:'bebidas',price:7,disponivel:true};
const textOnly={...combo,name:'Combo + Fanta 1L',bundleItems:[{productId:child.id,quantity:2}]};
for(const source of [textOnly,{...textOnly,bundleItems:[...textOnly.bundleItems,{productId:'unresolved-beverage',quantity:1}]}]){
 const result=producer.snapshotOrderBundleComponents(source,[child,fanta],2);
 assert.equal(result.compositionSnapshotVersion,2);
 assert.equal(result.compositionMissingCount,1);
 assert.deepEqual(result.components.map(c=>c.id),[child.id]);
 const item={...source,quantity:2,...result};
 const wire=producer.orderItemsSnapshot([item])[0];
 assert.equal(wire.compositionSnapshotVersion,2);
 assert.equal(wire.compositionMissingCount,1);
 assert(!wire.components.some(c=>c.id===fanta.id));
 for(const width of ['58','80']){
   const html=receipt.buildThermalReceiptHtml({itens:[item]},width);
   assert(!html.includes('2× Fanta 1L'),'name is commercial text, never a physical component');
   assert(html.includes('composição incompleta no registro'));
 }
}
const withLink=producer.snapshotOrderBundleComponents({...textOnly,bundleItems:[...textOnly.bundleItems,{productId:fanta.id,quantity:1}]},[child,fanta],2);
assert.equal(withLink.compositionMissingCount,0);
assert.equal(withLink.components.find(c=>c.id===fanta.id).quantity,2);
console.log('M01: actual linked drink, text-only, unresolved link, wire and both paper widths PASS');
