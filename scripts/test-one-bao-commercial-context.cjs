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
assert(engine.recommendDFLProducts(items,{query:'Tenho R$ 60 para quatro pessoas'}).every(x=>x.estimatedProductTotal<=60&&x.estimatedServings*x.suggestedQuantity>=4));
assert.equal(engine.extractDFLIntent('Somos cinco pessoas e uma não quer bacon').people,5);
assert.deepEqual(engine.extractDFLIntent('Somos cinco pessoas e uma não quer bacon').excludedTerms,['bacon']);
const arbitrary=p('x-123','Coca','2',{category:'bebidas',price:2});
const mixed=p('mixed','Combo misto',35,{bundleItems:[{productId:'uai',quantity:2},{productId:'x-123',quantity:3}]});
assert.equal(engine.recommendDFLProducts([...items,arbitrary,mixed],{query:'combo'}).find(x=>x.product.id==='mixed').estimatedServings,2,'category, not SKU spelling, distinguishes drinks');
assert.equal(engine.recommendDFLProducts(items,{query:'Qual combo mais compensa?'})[0].product.id,'two');
assert(!engine.recommendDFLProducts(items,{query:'combo'}).some(x=>x.product.id==='missing'));
assert(engine.recommendDFLProducts(items,{query:'até R$ 59,98'}).every(x=>x.product.price<=59.98));
console.log('V20 Bão: no implicit group, first visit, explicit budget/people, incomplete/unavailable combo and exact cents PASS');
// Exercise the actual hook projection in a synchronous React harness. The
// published normalized values and static fallback must remain separate.
const snapshot={ready:true,error:'',payload:{generatedAt:new Date().toISOString(),products:[
 {id:'uai',data:{id:'uai',name:'Uai',price:12,disponivel:true}},
 {id:'unknown',data:{id:'unknown',name:'Incerto',price:4}},
 {id:'paused',data:{id:'paused',name:'Pausado',price:1,disponivel:false}},
 {id:'duplicate',data:{id:'duplicate',name:'A',price:4,disponivel:true}},
 {id:'duplicate2',data:{id:'duplicate',name:'B',price:5,disponivel:true}}
],addons:[]}};
const hook=load('src/hooks/useCatalog.ts',{
 react:{useEffect:()=>{},useMemo:run=>run(),useState:initial=>[initial()]},
 '@/lib/catalog':{publishedProducts:rows=>rows.filter(x=>x.id===x.data.id&&rows.filter(y=>y.data.id===x.data.id).length===1).map(x=>({...x.data,disponivel:x.data.disponivel===true})),publishedAddons:()=>[]},
 '@/lib/publicCatalogClient':{readPublicCatalog:()=>snapshot},
 '@/lib/one/catalogKnowledgeAdapter':{},'@/lib/one/catalogKnowledge':{},'@/lib/catalogAddonPolicy':{},'@/lib/catalogModifierGroups':{}
});
assert.deepEqual(hook.useCatalog().confirmedProducts.map(x=>[x.id,x.price]),[['uai',12]]);
assert(!hook.useCatalog().products.some(x=>x.id==='legacy'));
assert.deepEqual(hook.useCatalog().products.map(x=>[x.id,x.price]),[['uai',12],['unknown',4],['paused',1]]);
const saved=snapshot.payload;snapshot.payload=null;snapshot.ready=false;assert.deepEqual(hook.useCatalog().products,[],'cold start contains no legacy prices');snapshot.payload=saved;snapshot.ready=true;
snapshot.error='offline';assert.deepEqual(hook.useCatalog().confirmedProducts,[]);
console.log('V20 Bão: actual hook projection excludes legacy fallback, unknown/paused/ambiguous availability and offline facts PASS');
