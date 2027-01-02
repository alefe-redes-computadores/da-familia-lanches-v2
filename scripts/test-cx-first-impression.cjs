require("./lib/feature-source.cjs");
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const read=p=>fs.readFileSync(p,'utf8');
const load=(p,imports={})=>{const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(k=>Object.hasOwn(imports,k)?imports[k]:require(k),m,m.exports);return m.exports;};
const recovery=load('src/lib/catalogSearchRecovery.ts'),engine=load('src/lib/dflAssistRecommendations.ts',{'@/lib/sandwichServings':load('src/lib/sandwichServings.ts'),'@/lib/catalogLexicon':load('src/lib/catalogLexicon.ts'),'@/lib/baoPeople':load('src/lib/baoPeople.ts'),'@/lib/catalogSearchRecovery':recovery});
const p=(id,name,price,extra={})=>({id,name,price,description:'',category:'lanches',disponivel:true,image:'',...extra});
const items=[p('b','Bacon',20),p('f','Frango',25),p('both','Frango e queijo',30),p('combo','Combo Família',45,{bundleItems:[{productId:'b',quantity:4}]}),p('paused','Frango e queijo',1,{disponivel:false})];
assert.equal(engine.extractDFLIntent('combo para quatro até R$ 60').people,4);
assert.equal(engine.extractDFLIntent('combo para quatro até R$ 60').budget,60);
assert(!engine.recommendDFLProducts(items,{query:'sem bacon'}).some(x=>['b','combo'].includes(x.product.id)));
assert.deepEqual(engine.recommendDFLProducts(items,{query:'frango queijo'}).map(x=>x.product.id),['both']);
assert(!engine.recommendDFLProducts(items,{query:'frango queijo',budget:25}).length);
for(const path of ['src/components/ui/CartToast.tsx','src/components/ui/OrdersModal.tsx','src/components/ui/RewardsBoundary.tsx','src/components/ui/CheckoutModal.tsx','src/components/layout/DFLAssist.tsx','src/components/auth/GoogleMark.tsx','src/app/HomeView.tsx']){const ast=ts.createSourceFile(path,read(path),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);assert.equal(ast.parseDiagnostics.length,0,path);}
const order=read('src/components/ui/OrdersModal.tsx'),checkout=read('src/components/ui/CheckoutModal.tsx');
assert.match(order,/catalogById\.get\(item.id\)/);assert.match(order,/open=\{modalTarget\?\.orderId===order.id\}/);assert.match(order,/repeatTarget.plan!==plan.signature/);
assert.match(checkout,/void finishOrder\(receiveWhatsappUpdates\)/);assert.doesNotMatch(checkout,/finishOrder\((true|false)\)/);assert.match(checkout,/orderEmailRequested: emailEligible&&receiveOrderEmail/);
{const modalSrc=read('src/components/ui/ProductDetailsModal.tsx'),pageCss=read('src/app/page.module.css');
assert.match(modalSrc,/cx02Breakdown/);assert.match(modalSrc,/\/ un\.<\/small>/);assert.match(modalSrc,/cx17Toggle/);assert.match(modalSrc,/aria-expanded=\{showIngredients\}/);assert.match(modalSrc,/title=\{product\.bundleItems\?\.length \? "Personalize seu combo" : "Personalize seu pedido"\}[^>]*tone="light"/);assert.match(modalSrc,/<h3>\{product\.name\}<\/h3>/);assert.match(modalSrc,/aria-pressed=\{selected\}/);assert.doesNotMatch(modalSrc,/selectedAddons\.some\(item=>item\.id===addon\.id\)\)\s*\|\|\s*selectedAddons\.push/);
assert.match(pageCss,/@media\(pointer:coarse\)\{\.offerControls\{display:none\}\}/);assert.match(read('src/app/HomeView.tsx'),/aria-label=\{`Ver oferta \$\{i\+1\} de \$\{showcaseProducts\.length\}`\}/);}
console.log('CX FIRST IMPRESSION — local intent, exclusion through bundle components, budget, syntax, order identity and consent contracts PASS');

const guidance=load('src/lib/dflAssistGuidance.ts');
assert.equal(guidance.shouldOpenAssistGuide(undefined),false);assert.equal(guidance.shouldOpenAssistGuide('guide'),true);
for(const phrase of ['meu pedido não chegou','cadê meu pedido','acompanhar pedido','status do pedido'])assert.equal(guidance.resolveDFLAssistHelp(phrase)?.topic,'order',phrase);
assert.equal(guidance.resolveDFLAssistHelp('não consigo finalizar')?.topic,'checkout');
assert.equal(guidance.resolveDFLAssistHelp('falar com atendente')?.topic,'human');
for(const phrase of ['combo com desconto','frango queijo','combo para quatro até R$ 60','sem bacon'])assert.equal(guidance.resolveDFLAssistHelp(phrase),null,phrase);
console.log('CX COGNITION PASS: optional onboarding, explicit help intent, no product suggestions on order recovery');

// Negative cases: payment uncertainty is recovery, not a new commercial suggestion.
for(const phrase of ['já paguei no Pix','confirmei e travou','pix enviado','pedido não apareceu'])assert.equal(guidance.resolveDFLAssistHelp(phrase)?.action,'orders',phrase);
for(const phrase of ['aceita cartão?','formas de pagamento','cupom não funciona'])assert.equal(guidance.resolveDFLAssistHelp(phrase)?.topic,'payment',phrase);
assert.equal(guidance.resolveDFLAssistHelp('quanto custa a entrega?')?.topic,'address');
assert.deepEqual(engine.extractDFLIntent('frango sem bacon e queijo').excludedTerms,['bacon','queijo']);
assert.deepEqual(engine.extractDFLIntent('sem bacon e com queijo').terms,['queijo']);
assert(!engine.recommendDFLProducts(items,{query:'sem bacon e queijo'}).some(x=>['b','both','combo'].includes(x.product.id)));
const unavailable=[...items,p('bad','Combo indisponível',10,{bundleItems:[{productId:'paused',quantity:1}]}),p('cycle','Combo circular',10,{bundleItems:[{productId:'cycle',quantity:1}]})];
assert(!engine.recommendDFLProducts(unavailable,{query:'combo'}).some(x=>['bad','cycle'].includes(x.product.id)));
console.log('CX ASSIST PASS — recovery before commerce, contextual payment and address, compound exclusions and unavailable components');

for(const [file,min] of [['CheckoutModal',5],['ProductDetailsModal',1],['CartModal',3],['RewardsModal',2],['AccountModal',4],['OrderSuccessModal',4]]){/* R19: as ações do Pix saíram da confirmação para a peça compartilhada com Meus pedidos. */const source=read('src/components/ui/'+file+'.tsx')+(file==='OrderSuccessModal'?read('src/components/ui/PixAdvance.tsx'):'');const tree=ts.createSourceFile(file+'.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);assert.equal(tree.parseDiagnostics.length,0,file);assert((source.match(/<DflButton\b/g)||[]).length>=min,file+' shared action coverage');}
console.log('CX ONE DESIGN — native action migration and syntax coverage');

// Guest history explains continuity progressively; no polling budget or repeat warning on every card.
/* Atualizado (22/12): a ajuda do convidado virou a linha "Pedidos deste aparelho" que expande (mesmo conteúdo, divulgação progressiva). */assert.match(order,/<details className=\{styles\.guestIntro\}>/);assert.match(order,/Pedidos deste aparelho/);assert.match(order,/Até 20 pedidos ficam salvos neste aparelho/);assert.match(order,/Última informação salva neste aparelho/);assert.match(order,/Vamos conferir preços e disponibilidade no cardápio atual/);assert.match(order,/repeatTarget\.cart!==cartSignature/);assert.match(order,/Math\.min\(3,pending\.length\)/);assert.match(order,/refreshGuestOrder\(order\)/);assert.match(require("node:fs").readFileSync("src/lib/guestOrderRefresh.ts","utf8"),/trackingKey: order\.trackingKey/);assert(!order.includes('consultados em grupos de até três'));console.log('CX ORDERS — simplified guest history, unchanged bounded polling and repeat guards');

const ranked=[...Array.from({length:6},(_,i)=>p("rank"+i,"Frango "+i,40+i)),p("cheap","Especial",10,{description:"Frango"}),p("dear","Premium",99,{description:"Frango"})];
const prepared=engine.prepareDFLRecommendationCatalog(ranked);
assert.equal(engine.recommendDFLProducts(ranked,{query:"frango",sort:"cheapest"},4,prepared)[0].product.id,"cheap");assert.equal(engine.recommendDFLProducts(ranked,{query:"frango",sort:"expensive"},4,prepared)[0].product.id,"dear");assert(engine.recommendDFLProducts(ranked,{query:"frango até R$ 50",sort:"expensive"},4,prepared).every(x=>x.product.price<=50));
const nested=[p("leaf","Bacon",10),...Array.from({length:8},(_,i)=>p("nest"+i,"Combo "+i,20,{bundleItems:[{productId:i?"nest"+(i-1):"leaf",quantity:1}]}))];assert(!engine.recommendDFLProducts(nested,{query:"sem bacon"}).length);const dag=[p("leaf","Frango",10),p("left","Combo A",20,{bundleItems:[{productId:"leaf",quantity:1}]}),p("right","Combo B",20,{bundleItems:[{productId:"leaf",quantity:1}]}),p("root","Combo Família",40,{bundleItems:[{productId:"left",quantity:1},{productId:"right",quantity:1}]})];assert(engine.recommendDFLProducts(dag,{query:"combo frango"},8).some(x=>x.product.id==="root"));console.log("CX ASSIST INDEX — whole-catalog ordering, reusable facts, deep exclusion and shared DAG child");

const compat=load("src/lib/orderCompat.ts");
assert.equal(compat.historicalOrderTotal({total:0}),0);assert.equal(compat.historicalOrderTotal({valorTotal:"42.50"}),42.5);assert.equal(compat.historicalOrderTotal({totalPrice:19}),19);for(const total of [null,undefined,"",false,-1,Infinity,NaN,"not a number"])assert.equal(compat.historicalOrderTotal({total}),null);assert.equal(compat.formatHistoricalOrderTotal({}),"Valor não informado");console.log("CX HISTORICAL TOTAL — preserve confirmed zero, legacy aliases and unknown value");

const commercial=load("src/lib/cartCommercialEvidence.ts");
const refs=new Map([["a",{oldPrice:20,disponivel:true}],["b",{oldPrice:30,disponivel:false}]]);
const line={id:"a",price:17,quantity:2,selectedAddons:[{price:2}]};
assert.equal(commercial.confirmedCartSavings([line],refs,true),10);assert.equal(commercial.confirmedCartSavings([line],refs,false),0);assert.equal(commercial.confirmedCartSavings([{...line,price:22}],refs,true),0);assert.equal(commercial.confirmedCartSavings([{...line,id:"b"}],refs,true),0);assert.equal(commercial.confirmedCartSavings([{...line,selectedAddons:[{price:NaN}]}],refs,true),0);
const history={loading:false,error:"",initialized:true,total:0};assert(commercial.confirmedFirstPurchase(true,history));for(const patch of [{loading:true},{error:"offline"},{initialized:false},{total:1}])assert(!commercial.confirmedFirstPurchase(true,{...history,...patch}));assert(!commercial.confirmedFirstPurchase(false,history));
const evidence={uid:"alice",subtotal:40};assert(commercial.couponEvidenceMatches(evidence,"alice",40));assert(!commercial.couponEvidenceMatches(evidence,"alice",41));assert(!commercial.couponEvidenceMatches(evidence,"bob",40));assert(!commercial.couponEvidenceMatches(null,"alice",40));assert(!commercial.couponEvidenceMatches(evidence,"alice",NaN));
assert.match(checkout,/getDocFromServer\(doc\(db, "Cupons", code\)\)/);assert.match(checkout,/findCustomerRewardByCode\(currentUser.uid, code, true\)/);assert.match(checkout,/if\(couponChecking\|\|manualReviewNeeded\)/);
console.log("CX COMMERCIAL EVIDENCE PASS — actual cart price, confirmed first order, scoped coupon evidence");

const suggestLib=load("src/lib/comboSuggest.ts"),evidenceLib=load("src/lib/one/bundleEvidence.ts"),drinkLib=load("src/lib/comboDrinkCheck.ts",{"@/lib/one/bundleEvidence":evidenceLib}),compositionLib=load("src/lib/catalogComposition.ts",{"@/lib/comboSuggest":suggestLib}),entitlementLib=load("src/lib/upsellEntitlement.ts"),presenceLib=load("src/lib/one/catalogDrinkPresence.ts",{"@/lib/one/bundleEvidence":evidenceLib,"@/lib/comboDrinkCheck":drinkLib}),modifierLib=load("src/lib/catalogModifierGroups.ts",{"@/lib/catalogAddonPolicy":load("src/lib/catalogAddonPolicy.ts")}),smart=load("src/lib/smartCart.ts",{"@/lib/catalogModifierGroups":modifierLib,"@/lib/catalogComposition":compositionLib,"@/lib/one/bundleEvidence":evidenceLib,"@/lib/one/catalogDrinkPresence":presenceLib,"@/lib/upsellEntitlement":entitlementLib});
const regular=(product,quantity=1,patch={})=>({...product,cartId:product.id+"-line",quantity,selectedAddons:[],observation:"",...patch});
const main=p("main","Lanche",20),drink=p("drink","Refrigerante",8),combo=p("cb","Combo",32,{bundleItems:[{productId:"main",quantity:1},{productId:"main",quantity:1}]}),missing=p("missing","Combo ausente",1,{bundleItems:[{productId:"main",quantity:1},{productId:"ghost",quantity:1}]}),paused=p("paused","Pausado",5,{disponivel:false}),broken=p("broken","Combo pausado",1,{bundleItems:[{productId:"main",quantity:1},{productId:"paused",quantity:1,note:"Brinde"}]}),cycle=p("cycle","Combo circular",1,{bundleItems:[{productId:"cycle",quantity:1}]}),catalog=[main,drink,combo,missing,paused,broken,cycle];
const suggest=(lines,products=catalog)=>smart.selectSmartCartSuggestions(lines,products,10);
assert(!suggest([regular(main)]).some(x=>x.kind==="combo"));
assert.equal(suggest([regular(main,2)]).find(x=>x.kind==="combo")?.saving,8);
assert(!suggest([regular(main,2,{price:15})]).some(x=>x.kind==="combo"));
assert(!suggest([regular(main,2,{selectedAddons:[{id:"extra",price:2}]})]).some(x=>x.kind==="combo"));
assert(!suggest([regular(main,2,{observation:"sem molho"})]).some(x=>x.kind==="combo"));
assert(!suggest([regular(main,2,{upsellSourceId:"other"})]).some(x=>x.kind==="combo"));
assert(!suggest([regular(main,2)]).some(x=>["missing","broken","cycle"].includes(x.product.id)));
const inside=p("inside","Combo interno",25,{bundleItems:[{productId:"drink",quantity:1}]}),outside=p("outside","Combo externo",30,{bundleItems:[{productId:"inside",quantity:1}]});
assert(!suggest([regular(outside)],[main,drink,inside,outside]).some(x=>x.kind==="drink"||x.product.id==="drink"));
assert(!suggest([regular(missing)],catalog).some(x=>x.kind==="drink"));
const source=p("source","Combo especial",30,{upsellProductId:"drink",upsellUnitPrice:4});
assert(suggest([regular(source),regular(source,1,{cartId:"source-alt"}),regular(drink,1,{upsellSourceId:"source",price:4})],[source,drink]).some(x=>x.kind==="upsell"));
assert(!suggest([regular(source,1,{upsellSourceId:"other"})],[source,drink]).some(x=>x.kind==="upsell"));
console.log("CX SMART CART PASS — quantities, actual subtotal, customizations, missing/paused/cyclic composition, nested drinks and shared upsell entitlement");

const allocation=entitlementLib.allocateUpsellLines([{id:"main",quantity:2},{id:"drink",quantity:2,upsellSourceId:"main",observation:"A"},{id:"drink",quantity:2,upsellSourceId:"main",observation:"B"}]);assert.equal(allocation.filter(x=>x.upsellSourceId).reduce((n,x)=>n+x.quantity,0),2);assert.equal(allocation.length,2);const split=entitlementLib.allocateUpsellLines([{id:"main",quantity:3},{id:"drink",quantity:2,upsellSourceId:"main"},{id:"drink",quantity:2,upsellSourceId:"main"},{id:"drink",quantity:2,upsellSourceId:"absent"}]);assert.deepEqual(split.map(x=>x.quantity),[3,2,1]);// A reconciliação do carrinho passou para o módulo único cartCatalogReconciliation (autoridade compartilhada); o CartModal só a consome.
assert.match(read("src/lib/cartCatalogReconciliation.ts"),/allocateUpsellLines\(compactedRaw\)/);assert.match(read("src/components/ui/CartModal.tsx"),/useCartCatalogReview\(\)/);assert.match(read("src/hooks/useCartCatalogReview.ts"),/reconcileCartCatalog\(/);
const promo=load("src/lib/publicPromotions.ts",{"firebase/firestore":{Timestamp:{fromMillis:n=>({toMillis:()=>n})}},"@/lib/coupons":{}});const timed={active:true,startsAt:{toMillis:()=>200},expiresAt:{toMillis:()=>300}};assert.equal(promo.nextPromotionBoundary([timed],500,100),200);assert.equal(promo.nextPromotionBoundary([timed],500,200),301);assert.equal(promo.nextPromotionBoundary([timed],500,301),500);assert.equal(promo.nextPromotionBoundary([timed],500,500),null);assert.equal(promo.nextPromotionBoundary([timed],150,100),150);console.log("MASTER 01/02 PASS — shared allocation and exact temporal boundaries");

// Post-PR35: structural checks only; browser and physical gates remain mandatory.
const postHome=read("src/app/HomeView.tsx"),postProduct=read("src/components/ui/ProductDetailsModal.tsx"),postHeader=read("src/components/layout/Header.tsx");
for(const file of ["src/app/HomeView.tsx","src/components/ui/ProductDetailsModal.tsx","src/components/product/ProductPublicPage.tsx","src/components/layout/Header.tsx","src/components/ui/CartModal.tsx"]){assert.equal(ts.createSourceFile(file,read(file),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX).parseDiagnostics.length,0,file)}
assert.match(postHome,/savedProducts.length===1\?"favorito":"favoritos"/);assert.doesNotMatch(postHome,/salvos? neste aparelho/);assert.match(postHome,/aria-label="Limpar todos os favoritos"/);
assert(postHome.indexOf('data-maintenance=')<postHome.indexOf('<VisualCampaignBanner show='));
assert.match(postHome,/data-dfl-favorites="true"/);assert.doesNotMatch(postHeader,/floatingAssist|createPortal/);
assert.match(postProduct,/styles.productMedia.*CatalogThumb product=\{product\}/);assert.match(postProduct,/quantity === 1 \? \(hasBundle \? "Total do combo" : "Total do pedido"\)/);assert.match(postProduct,/hasBundle \? "combos" : "unidades"/);
assert.match(read("src/components/product/ProductPublicPage.tsx"),/height: "auto", objectFit: "contain"/);
console.log("post-PR35 CX structural contracts PASS — browser fidelity pending");
