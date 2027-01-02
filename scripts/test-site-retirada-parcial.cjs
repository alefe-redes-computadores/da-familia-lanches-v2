// ER03: retirada parcial só onde o Gestor informou as fatias; sem isso, comportamento igual ao de antes.
'use strict';
const fs=require('fs'),assert=require('assert'),ts=require('typescript');
const m={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync('src/lib/catalogRemovableIngredients.ts','utf8'),{compilerOptions:{module:1,target:9}}).outputText)(m,m.exports);
const r=m.exports,details=['Presunto','Bacon'];
const items=r.parseCatalogRemovableIngredients([{id:'presunto',label:'Presunto',portions:2},{id:'bacon',label:'Bacon'}],details,'tradicionais',[]);
assert.deepEqual(items,[{id:'presunto',label:'Presunto',portions:2},{id:'bacon',label:'Bacon'}]);
assert.deepEqual(r.parseCatalogRemovableIngredients([{id:'bacon',label:'Bacon',portions:1}],details,'tradicionais',[]),[{id:'bacon',label:'Bacon'}],'1 fatia é o padrão e não é gravado');
for(const bad of [0,10,2.5,'2'])assert.throws(()=>r.parseCatalogRemovableIngredients([{id:'presunto',label:'Presunto',portions:bad}],details,'tradicionais',[]),/PORTIONS/);
const [presunto,bacon]=items;
let keys=r.withRemovedPortions([],presunto,1);assert.deepEqual(keys,['presunto~1']);
assert.deepEqual(r.removalLabels(keys,items),['1 fatia de Presunto']);
keys=r.withRemovedPortions(keys,presunto,2);assert.deepEqual(keys,['presunto']);
assert.deepEqual(r.removalLabels(keys,items),['Presunto']);
assert.deepEqual(r.withRemovedPortions(keys,presunto,0),[]);
assert.deepEqual(r.removalLabels(r.withRemovedPortions([],bacon,1),items),['Bacon']);
assert.equal(r.removedPortions(['presunto~9'],presunto),0,'sobra antiga não vale se as fatias mudaram');
assert.deepEqual(r.removalKeys(['1 fatia de presunto','bacon'],items),['presunto~1','bacon'],'alterar o item da sacola recupera a escolha');
// "2 presuntos" na composição: antes invalidava a lista inteira de retiradas do lanche.
const counted=r.parseCatalogRemovableIngredients([{id:'presuntos',label:'2 presuntos',portions:2}],['2 presuntos','Bacon'],'tradicionais',[]);
assert.deepEqual(counted,[{id:'presuntos',label:'2 presuntos',portions:2}]);
assert.equal(r.ingredientCount('2 presuntos'),2);assert.equal(r.ingredientName('2 presuntos'),'presuntos');
assert.deepEqual(r.removalLabels(['presuntos~1'],counted),['1 de 2 presuntos']);
assert.deepEqual(r.removalKeys(['1 de 2 presuntos'],counted),['presuntos~1']);
console.log('OK retirada parcial');
