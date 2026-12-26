'use strict';
/** DC07/DC08: o servidor e a unica autoridade de cupom e frete gratis; o texto do carrinho nao promete antes da confirmacao. Sem rede. */
const fs=require('node:fs');const assert=require('node:assert/strict');
let n=0;const ok=(v,l)=>{assert.ok(v,'DC07/08: '+l);n++;console.log('OK DC07/08:',l)};
const src=f=>fs.readFileSync(f,'utf8');
const api=src('src/app/api/orders/route.ts');
// DC07: cupom so vale se o servidor confirma
const ctx=src('src/lib/server/couponTransaction.ts');
ok(/collection\("Cupons"\)\.doc\(code\)/.test(ctx)&&/COUPON_NOT_FOUND/.test(ctx)&&/evaluateCouponInTransaction/.test(api),'cupom e lido do banco no servidor');
// Autoridade única (couponPolicy): o servidor decide via quoteCoupon; ativo, mínimo, início e validade são verificados no módulo.
const policy=src('src/lib/couponPolicy.ts');
ok(/quoteCoupon\(rules, lines, subtotal/.test(ctx)&&/!rules\.active[\s\S]{0,400}rules\.startsAt > now[\s\S]{0,200}rules\.expiresAt < now[\s\S]{0,200}rules\.minOrder/.test(policy),'servidor confere ativo, minimo, inicio e validade');
ok(/discount = evaluation\.discount/.test(api)&&/cents\(discount\) !== cents\(Number\(discountInput\.expectedDiscount/.test(api),'desconto e recalculado; valor do aparelho so e conferido');
ok(/REWARD_INVALID/.test(api)&&/reward\.used === true/.test(api)&&/REWARD_AUTH_REQUIRED/.test(api),'recompensa exige login, nao usada e valida');
ok(/cents\(total\) !== cents\(Number\(incoming\.total\)\)/.test(api),'total tambem e recalculado');
// nada de desconto vindo do aparelho
const touched=['src/lib/commercialLinks.ts','src/components/product/CampaignLinkContext.tsx','src/app/p/[code]/page.tsx'];
for(const f of touched)ok(!/(cupom|coupon|desconto|discount|rewardId)/i.test(src(f).replace(/\/\/.*$/gm,'')),'link de campanha nao oferece nem aplica cupom: '+f);
ok(!/campaignOrigin[^\n]*(discount|desconto|coupon|cupom)/i.test(api),'origem da campanha nunca muda desconto');
// DC08: frete gratis decidido pelo servidor, por bairro
ok(/freeDeliveryThreshold\(settings, district\)/.test(api)&&/subtotal >= threshold\) fee = 0/.test(api)&&/DELIVERY_CHANGED/.test(api),'taxa zero so quando o servidor confirma o bairro e o minimo');
const cart=src('src/components/ui/CartModal.tsx');
// Atualizado (22/12): títulos em frase normal, sem caixa alta; mesma garantia de conteúdo.
ok(/confirmedCartSubtotal/.test(cart)&&/projectDeliveryBenefit\(confirmedSubtotal===null\?null:commercial/.test(cart)&&/Estimativa de entrega grátis/.test(cart)&&/valor final será conferido/.test(cart)&&/Depende do endereço/.test(cart),'carrinho estima apenas subtotal conferido e não promete antes de confirmar endereço');
ok(/selectSmartCartSuggestions/.test(cart)&&/catalogConfirmed&&!reconciliation/.test(cart)&&!/veja as sugestões abaixo/.test(cart),'sugestões gerais não são anunciadas como complemento garantido; cálculo exato coberto pelo runtime deliveryBenefit e commercialContextHelp');
ok(!/Você ganhou entrega grátis|entrega grátis garantida/i.test(cart),'sem promessa de gratuidade no carrinho');
console.log(`DC07/DC08 cupom e frete: ${n} contratos OK`);
