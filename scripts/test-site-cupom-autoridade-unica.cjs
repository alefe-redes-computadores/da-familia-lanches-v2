require("./lib/feature-source.cjs");
// Autoridade única de cupom: paridade com o cálculo antigo, BEMVINDO10 (primeira compra, não cumulativo, itens elegíveis).
const fs=require('fs'),assert=require('assert'),ts=require('typescript'),vm=require('vm');
const P=require('./lib/ts-module-loader.cjs').loadTs('src/lib/couponPolicy.ts');
const ms=v=>typeof v==='number'?v:null,NOW=Date.UTC(2026,11,21);
const L=(id,unit,qty,promotional=false,category='tradicionais')=>({productId:id,unitPrice:unit,quantity:qty,promotional,category});
const cust={loggedIn:true,priorOrders:0,couponUsesByCustomer:0,couponUsesTotal:0};
// 1) Paridade: cupom antigo = min(subtotal, valor|percentual), ignorando promoção.
const old=P.parseCouponRules('X',{ativo:true,tipo:'percent',valor:10},ms);
assert.equal(P.isAdvancedCoupon(old),false);
const lines=[L('a',13,2),L('b',59.99,1,true,'combos')],sub=13*2+59.99;
let q=P.quoteCoupon(old,lines,sub,{...cust,loggedIn:false},NOW);assert(q.ok);assert.equal(Math.round(q.discount*100),Math.round(sub*10));
const fixed=P.parseCouponRules('F',{ativo:true,tipo:'fixed',valor:500},ms);
assert.equal(P.quoteCoupon(fixed,lines,sub,cust,NOW).discount,Math.round(sub*100)/100,'fixo limitado ao subtotal');
// 2) BEMVINDO10: primeira compra, não cumulativo com promocionais, só itens elegíveis em carrinho misto.
const bv=P.parseCouponRules('BEMVINDO10',{ativo:true,tipo:'percent',valor:10,primeiraCompra:true,stackWithPromotions:false},ms);
assert.equal(P.isAdvancedCoupon(bv),true);assert.equal(bv.perCustomerLimit,1);
q=P.quoteCoupon(bv,lines,sub,cust,NOW);assert(q.ok);
assert.equal(Math.round(q.eligible*100),2600);assert.equal(Math.round(q.discount*100),260,'10% só sobre R$ 26,00');assert(Math.abs(q.excludedPromotional-59.99)<1e-9);
assert.equal(P.quoteCoupon(bv,[L('b',59.99,1,true,'combos')],59.99,cust,NOW).reason,'no-eligible-items','só promocionais: sem desconto');
assert.equal(P.quoteCoupon(bv,lines,sub,{...cust,priorOrders:1},NOW).reason,'not-first-purchase');
assert.equal(P.quoteCoupon(bv,lines,sub,{...cust,loggedIn:false},NOW).reason,'login-required','visitante não prova primeira compra');
assert.equal(P.quoteCoupon(bv,lines,sub,{...cust,couponUsesByCustomer:1},NOW).reason,'not-first-purchase','uso anterior (corrida) bloqueia');
// 3) Limites, validade, mínimo, filtros. Nada inventado: sem regra = sem restrição.
const lim=P.parseCouponRules('L',{ativo:true,tipo:'fixed',valor:5,limiteTotal:2,limitePorCliente:1},ms);
assert.equal(P.quoteCoupon(lim,lines,sub,{...cust,couponUsesTotal:2},NOW).reason,'limit-reached');
assert.equal(P.quoteCoupon(lim,lines,sub,{...cust,couponUsesByCustomer:1},NOW).reason,'customer-limit-reached');
assert.equal(P.quoteCoupon(P.parseCouponRules('E',{ativo:true,tipo:'fixed',valor:5,validade:NOW-1},ms),lines,sub,cust,NOW).reason,'expired');
assert.equal(P.quoteCoupon(P.parseCouponRules('M',{ativo:true,tipo:'fixed',valor:5,minOrder:500},ms),lines,sub,cust,NOW).reason,'min-order');
const cat=P.parseCouponRules('C',{ativo:true,tipo:'percent',valor:10,categoriasElegiveis:['bebidas']},ms);
assert.equal(P.quoteCoupon(cat,[L('a',13,2),L('d',9,1,false,'bebidas')],35,cust,NOW).discount,0.9);
// 4) Definição de promocional (sem política extra).
assert.equal(P.isPromotionalProduct({price:59.99,oldPrice:82}),true);assert.equal(P.isPromotionalProduct({price:13}),false);
assert.equal(P.isPromotionalProduct({price:13,category:'promocoes'}),true);assert.equal(P.isPromotionalProduct({price:13},true),true);
// 5) Ligações: servidor decide na transação, grava uso no mesmo commit, prévia e Admin usam a mesma política.
const r=f=>fs.readFileSync(f,'utf8'),api=r('src/app/api/orders/route.ts'),quote=r('src/app/api/coupons/quote/route.ts'),chk=r('src/components/ui/CheckoutModal.tsx'),adm=r('src/components/admin/CouponsAdmin.tsx');
const ctx=r('src/lib/server/couponTransaction.ts');
assert(/evaluateCouponInTransaction\(tx, adminDb/.test(api)&&/quoteCoupon\(rules, lines, subtotal/.test(ctx)&&/CupomUsos/.test(ctx),'pedido usa a política e marca uso por cliente');
assert(api.indexOf('evaluateCouponInTransaction(')<api.indexOf('tx.create(orderRef, canonicalOrder)')&&ctx.indexOf('tx.get(markerRef)')<ctx.indexOf('export function commitCouponUsage'),'leituras antes das escritas na transação');
assert(/commitCouponUsage\(tx, couponUsage, orderRef\.id\)/.test(api)&&/usos: FieldValue\.increment\(1\)/.test(ctx)&&/couponSnapshot/.test(api),'uso e valores históricos gravados com o pedido');
assert(!/function couponData/.test(api),'sem segunda cópia do cálculo no servidor');
assert(/quoteCoupon\(rules, lines, subtotal/.test(quote)&&/hmlSynthetic !== true/.test(quote)&&/hmlSynthetic !== true/.test(ctx),'prévia = mesma política; sintéticos HML não contam como compra anterior');
assert(chk.includes('/api/coupons/quote')&&chk.includes('isAdvancedCoupon(rules)'),'checkout consulta o servidor nas regras avançadas');
assert(adm.includes('firstPurchaseOnly')&&adm.includes('stackWithPromotions')&&adm.includes('perCustomerLimit'),'Admin configura as regras por cupom');
const ins=r('src/components/ui/CartPromotionInsight.tsx'),pp=r('src/lib/publicPromotions.ts'),pa=r('src/components/admin/PublicPromotionsAdmin.tsx');
assert(/isPromotionalProduct/.test(ins)&&/eligibleBase/.test(ins)&&/firstPurchaseOnly/.test(ins),'anúncio do carrinho usa a mesma elegibilidade (itens promocionais e primeira compra)');
assert(/couponDiscount\(coupon, eligibleBase \? Math\.min\(subtotal, eligibleBase\(coupon\)\) : subtotal\)/.test(pp)&&/eligibleBase\(coupon\) > 0/.test(pp),'desconto anunciado nunca incide sobre o subtotal cheio quando há regra');
assert(/firstPurchaseOnly/.test(pa)&&/stackWithPromotions/.test(pa),'vitrine pública publica as regras do cupom');
// R16-S04: desconto sobre base menor que o subtotal é explicado (cenário 66,97 x 6,60).
const mista=[{productId:'x',unitPrice:65.97,quantity:1,promotional:false},{productId:'u',unitPrice:1,quantity:1,promotional:true}];
const r04=P.quoteCoupon(bv,mista,66.97,{loggedIn:true,priorOrders:0,couponUsesByCustomer:0,couponUsesTotal:0},Date.now());
assert.equal(r04.ok,true);assert.equal(r04.discount,6.6);assert.equal(r04.eligible,65.97);
assert.equal(P.couponBaseNote(r04.eligible,66.97),'Calculado sobre R$ 65,97. Os outros R$ 1,00 da sacola não entram neste cupom.');
assert.equal(P.couponBaseNote(66.97,66.97),'');assert.equal(P.couponBaseNote(null,66.97),'');
assert(chk.includes('couponBaseNote')&&r('src/components/checkout/CheckoutView.tsx').includes('discountBaseNote'),'o resumo do checkout mostra a base usada');
assert(!/code\.toUpperCase\(\)!=="BEMVINDO10"\)return total/.test(ins),'não acumular com promoção vem só do cadastro do cupom');
console.log('ok cupom autoridade unica');
