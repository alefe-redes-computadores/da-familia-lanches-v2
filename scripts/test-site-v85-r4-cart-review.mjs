import "./lib/feature-source.cjs";
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const read=(file)=>fs.readFileSync(file,'utf8');
const cart=read('src/components/ui/CartModal.tsx');
// A conferência mora num hook comum: a sacola e o checkout usam a mesma regra e a mesma guarda.
const review=read('src/hooks/useCartCatalogReview.ts');
const checkoutView=read('src/components/checkout/CheckoutView.tsx');
const cartCss=read('src/components/ui/CartModal.module.css');
const homeCss=read('src/app/page.module.css');
const checkout=read('src/components/ui/CheckoutModal.tsx');
const imgTest=read('scripts/test-images-commerce-v52.mjs');
const ok=(cond,label)=>{assert.ok(cond,`V85 R4: ${label}`);console.log('✓',label)};
ok(cart.includes('const reconciliation = useCartCatalogReview();') && review.includes('reconcileCartCatalog(') && cart.includes('const applyCatalogReview = () => {'), 'carrinho prepara diferencas e aguarda confirmacao');
ok(!cart.includes('replaceItems(compacted);') && review.includes('if (!reconciliation || reconciliation.material) return;'), 'nao remove itens dentro do efeito de abertura');
ok(cart.includes('if (cartCatalogSignature(current) !== reconciliation.originalSignature)') && cart.includes('replaceItems(reconciliation.next);'), 'cliente confirma e alteracoes simultaneas sao protegidas');
ok(cart.includes('Boolean(reconciliation) || (catalogSource === "hybrid" && invalidSelections.length > 0) || checkingOperation') && cart.includes('if (catalogSource==="hybrid" && invalidSelections.length)') && cart.includes('if (reconciliation) { setCatalogNotice('), 'checkout bloqueado enquanto o carrinho precisa de revisao');
ok(review.includes('error || source !== "hybrid"'), 'fallback remoto indisponivel nao substitui carrinho');
ok((await import('node:fs')).readFileSync('src/lib/cartCatalogReconciliation.ts','utf8').includes('upsellProductId === product.id') && cart.includes('remainingUpsellUnits'), 'limites comerciais e vinculos de upsell mantidos');
ok(cart.includes('availableAddonsForProduct') && cart.includes('addon.id'), 'precos de adicionais sao reconciliados');
ok(cartCss.includes('.cartReview') && cartCss.includes('.catalogWait'), 'avisos mobile legiveis');
ok(homeCss.includes('.card{position:relative;display:grid;grid-template-columns:96px minmax(0,1fr)'), 'cards mobile proporcionais as novas fotos');
ok(checkout.includes('createCustomerOrder') && checkout.includes('clearConfirmedCart'), 'checkout oficial preservado');
ok(imgTest.includes('guestSaved') && !imgTest.includes('checkout.includes("saveCheckoutDraft(null"'), 'teste legado V52 permanentemente atualizado');

// Executa a logica real extraida de dentro do useMemo com dados simulados.
// A conta de revisão mora em src/lib: executa a função real, com a mesma guarda usada pela sacola.
const {loadTs}=(await import('./lib/ts-module-loader.cjs')).default;
const {reconcileCartCatalog}=loadTs('src/lib/cartCatalogReconciliation.ts');
ok(review.includes('if (loading || !items.length || error || source !== "hybrid") return null;') && review.includes('return reconcileCartCatalog(items, new Map(products.map((product) => [product.id, product])), allAddons);'), 'sacola usa a funcao real de reconciliacao com a mesma guarda');
ok(checkoutView.includes('const catalogReview = useCartCatalogReview();') && checkoutView.includes('if (pricesChanged) openModal("cart"); else void finishOrder('), 'checkout retomado confere os precos e nao envia valor antigo');
const ctx={evaluate:(items,products,allAddons,loading,error,source)=>(loading||!items.length||error||source!=='hybrid')?null:reconcileCartCatalog(items,new Map(products.map(p=>[p.id,p])),allAddons)};
const evaluate=ctx.evaluate;
const active={id:'uai',name:'Uai',price:15,disponivel:true};
const paused={id:'pausado',name:'Pausado',price:21,disponivel:false};
const oldItems=[{id:'uai',name:'Uai',cartId:'uai|| |regular',quantity:1,price:12,selectedAddons:[],observation:''},
{id:'pausado',name:'Pausado',cartId:'pausado|||regular',quantity:1,price:21,selectedAddons:[],observation:''}];
const original=JSON.stringify(oldItems);
const proposal=evaluate(oldItems,[active,paused],[],false,'','hybrid');
ok(Boolean(proposal) && proposal.next.length===1 && proposal.removedNames.includes('Pausado'), 'produto pausado aparece na revisao, sem ser excluido automaticamente');
ok(JSON.stringify(oldItems)===original,'avaliacao nao modifica o carrinho persistido');
ok(proposal.next[0].price===15, 'revisao informa novo preco, sem aceitar total velho silenciosamente');
ok(evaluate(oldItems,[active,paused],[],false,'API indisponivel','hybrid')===null, 'falha na API nao aplica valores fallback');
ok(evaluate(oldItems,[active,paused],[],false,'','fallback')===null, 'fallback local nao tem autoridade para reprecificar');
ok(evaluate(proposal.next,[active,paused],[],false,'','hybrid')===null,'depois de confirmar, revisao e idempotente');
console.log('\nDFL SITE V85 R4 — CARRINHO E CATALOGO: CONTRATOS E RUNTIME OK');
