'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const read=p=>fs.readFileSync(p,'utf8');
const load=(p,imports={})=>{const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(k=>Object.hasOwn(imports,k)?imports[k]:require(k),m,m.exports);return m.exports;};
const recovery=load('src/lib/catalogSearchRecovery.ts'),engine=load('src/lib/dflAssistRecommendations.ts',{'@/lib/catalogSearchRecovery':recovery});
const p=(id,name,price,extra={})=>({id,name,price,description:'',category:'lanches',disponivel:true,image:'',...extra});
const items=[p('b','Bacon',20),p('f','Frango',25),p('both','Frango e queijo',30),p('combo','Combo Família',45,{bundleItems:[{productId:'b',quantity:4}]}),p('paused','Frango e queijo',1,{disponivel:false})];
assert.equal(engine.extractDFLIntent('combo para quatro até R$ 60').people,4);
assert.equal(engine.extractDFLIntent('combo para quatro até R$ 60').budget,60);
assert(!engine.recommendDFLProducts(items,{query:'sem bacon'}).some(x=>['b','combo'].includes(x.product.id)));
assert.deepEqual(engine.recommendDFLProducts(items,{query:'frango queijo'}).map(x=>x.product.id),['both']);
assert(!engine.recommendDFLProducts(items,{query:'frango queijo',budget:25}).length);
for(const path of ['src/components/ui/CartToast.tsx','src/components/ui/OrdersModal.tsx','src/components/ui/RewardsBoundary.tsx','src/components/ui/CheckoutModal.tsx','src/components/layout/DFLAssist.tsx','src/components/auth/GoogleMark.tsx','src/app/page.tsx']){const ast=ts.createSourceFile(path,read(path),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);assert.equal(ast.parseDiagnostics.length,0,path);}
const order=read('src/components/ui/OrdersModal.tsx'),checkout=read('src/components/ui/CheckoutModal.tsx');
assert.match(order,/catalogById\.get\(item.id\)/);assert.match(order,/open=\{modalTarget\?\.orderId===order.id\}/);assert.match(order,/repeatTarget.plan!==plan.signature/);
assert.match(checkout,/void finishOrder\(true\)/);assert.match(checkout,/void finishOrder\(false\)/);assert.match(checkout,/orderEmailRequested: emailEligible&&receiveOrderEmail/);
console.log('CX FIRST IMPRESSION — local intent, exclusion through bundle components, budget, syntax, order identity and consent contracts PASS');

const guidance=load('src/lib/dflAssistGuidance.ts');
assert.equal(guidance.shouldOpenAssistGuide(undefined),false);assert.equal(guidance.shouldOpenAssistGuide('guide'),true);
for(const phrase of ['meu pedido não chegou','cadê meu pedido','acompanhar pedido','status do pedido'])assert.equal(guidance.resolveDFLAssistHelp(phrase)?.topic,'order',phrase);
assert.equal(guidance.resolveDFLAssistHelp('não consigo finalizar')?.topic,'checkout');
assert.equal(guidance.resolveDFLAssistHelp('falar com atendente')?.topic,'human');
for(const phrase of ['combo com desconto','frango queijo','combo para quatro até R$ 60','sem bacon'])assert.equal(guidance.resolveDFLAssistHelp(phrase),null,phrase);
console.log('CX COGNITION PASS: optional onboarding, explicit help intent, no product suggestions on order recovery');
