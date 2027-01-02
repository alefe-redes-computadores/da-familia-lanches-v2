'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve('src'),modules=new Map();
function load(relative){
 const file=path.resolve(root,relative.endsWith('.ts')?relative:relative+'.ts');if(modules.has(file))return modules.get(file).exports;
 const m={exports:{}};modules.set(file,m);
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',code)(name=>name.startsWith('@/')?load(name.slice(2)):name.startsWith('.')?load(path.relative(root,path.resolve(path.dirname(file),name))):require(name),m,m.exports);return m.exports;
}
const catalog=load('lib/catalog'),server=load('lib/orderCatalogAuthority');
const historic=load('data/products').products.find(p=>p.id==='uai');
assert(historic,'known static seed exists');
const published={id:'uai',name:'Uai publicado',category:'tradicionais',description:'Descrição atual',image:'/img/uai.webp',price:12,disponivel:true,detailsItems:['Queijo'],addonIds:[],promoPlacement:'none'};
assert.deepEqual(catalog.publishedProducts([]),[],'missing snapshot never promotes seed');
const current=catalog.publishedProducts([{id:'uai',data:published}])[0];
assert.equal(current.price,12);assert.equal(current.description,'Descrição atual');assert.deepEqual(current.detailsItems,['Queijo']);
assert.deepEqual(server.remoteProduct('uai',published),current,'checkout and public card use exact same normalization');
assert.equal(server.remoteProduct('uai',{...published,price:undefined},historic),null,'price absent cannot borrow seed');
assert.equal(server.remoteAddon('x',{name:'Extra',price:null},{price:8}),null,'missing addon price cannot borrow seed');
const noDetails=server.remoteProduct('uai',{...published,detailsItems:undefined,oldPrice:undefined},historic);
assert.equal(noDetails.detailsItems,undefined);assert.equal(noDetails.oldPrice,undefined);
assert.equal(server.remoteProduct('uai',{...published,disponivel:undefined}).disponivel,false,'unknown availability is not confirmed');
assert.equal(server.remoteProduct('uai',{...published,addonGroups:[{id:'bad'}]}).disponivel,false,'malformed groups cannot be dropped to allow purchase');
assert.equal(server.remoteProduct('uai',{...published,bundleItems:[{productId:'other',quantity:0}]}).disponivel,false,'invalid bundle cannot invent a quantity');
assert.deepEqual(catalog.publishedProducts([{id:'uai',data:published},{id:'another',data:published}]),[],'ambiguous product identity is not offered');
assert.deepEqual(catalog.publishedAddons([{id:'a',data:{name:'Extra',price:2,disponivel:true}}]),[server.remoteAddon('a',{name:'Extra',price:2,disponivel:true})]);
console.log('ONE current catalog authority PASS: no seed prices, exact shared commercial fields, missing/ambiguous records and availability fail closed');
