'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function load(file,imports={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(k=>Object.hasOwn(imports,k)?imports[k]:require(k),m,m.exports);return m.exports;}
const recovery=load('src/lib/catalogSearchRecovery.ts'),engine=load('src/lib/dflAssistRecommendations.ts',{'@/lib/catalogSearchRecovery':recovery});
const p=(id,name,price,extra={})=>({id,name,price,category:'lanches',description:'',disponivel:true,image:'',...extra});
const items=[p('uai','Uai',15),p('four','Combo quatro',59.99,{bundleItems:[{productId:'uai',quantity:4}]}),p('two','Combo dois',35,{bundleItems:[{productId:'uai',quantity:2}]}),p('missing','Combo incompleto',5,{bundleItems:[{productId:'ghost',quantity:1}]}),p('bacon','Bacon',12,{disponivel:false})];
const first='Nunca comprei aqui. O que você recomenda?';
assert.deepEqual(engine.extractDFLIntent(first).terms,[]);
assert.equal(engine.extractDFLIntent(first).people,null);
assert.equal(engine.recommendDFLProducts(items,{query:first})[0].product.id,'uai');
assert.equal(engine.recommendDFLProducts(items,{query:'Tenho R$ 60 para quatro pessoas'})[0].product.id,'four');
assert.equal(engine.recommendDFLProducts(items,{query:'Qual combo mais compensa?'})[0].product.id,'two');
assert(!engine.recommendDFLProducts(items,{query:'combo'}).some(x=>x.product.id==='missing'));
assert(engine.recommendDFLProducts(items,{query:'até R$ 59,98'}).every(x=>x.product.price<=59.98));
console.log('V20 Bão: no implicit group, first visit, explicit budget/people, incomplete/unavailable combo and exact cents PASS');
