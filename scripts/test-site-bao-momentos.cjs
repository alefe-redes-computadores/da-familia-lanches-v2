"use strict";
// Bão — inteligência comercial contextual (determinística): comportamento, não presença de arquivo.
const assert=require("node:assert/strict"),fs=require("node:fs");
const {loadTs}=require("./lib/ts-module-loader.cjs");
const m=loadTs("src/lib/baoMoments.ts");
const pix=(over={})=>({sourceSystem:"dfl_site",metodoPagamento:"pix",pixMoment:"antecipado",status:"Pendente",...over});
// 1) Pix pendente só quando é pedido Pix do Site, não pago e não finalizado/cancelado
assert.equal(m.isPixPaymentPending(pix()),true,"pedido recebido não é pagamento confirmado");
// R19 (dono, 29/12): sem antecipação pedida o Pix é na entrega — nada a cobrar agora.
assert.equal(m.isPixPaymentPending(pix({pixMoment:undefined})),false,"escolher Pix não é pendência");
assert.equal(m.isPixPaymentPending(pix({isPaid:true})),false,"pago não é pendente");
assert.equal(m.isPixPaymentPending(pix({paymentStatus:"confirmado"})),false,"status de pagamento confirmado");
assert.equal(m.isPixPaymentPending(pix({status:"Cancelado"})),false,"cancelado não cobra Pix");
assert.equal(m.isPixPaymentPending(pix({status:"Finalizado"})),false,"finalizado não é pendente");
assert.equal(m.isPixPaymentPending(pix({metodoPagamento:"dinheiro"})),false,"outro meio não vira Pix");
assert.equal(m.isPixPaymentPending(pix({sourceSystem:"outro"})),false,"só pedidos do Site");
// 2) convidado: só quando o aparelho registrou pixConfirmed=false
assert.equal(m.isGuestPixPending({status:"Pendente",pixConfirmed:false,pixMoment:"antecipado"}),true);
// R19 (dono, 29/12): sem antecipação pedida é na entrega, então não há pendência nem convite segurado.
assert.equal(m.isGuestPixPending({status:"Pendente",pixConfirmed:false}),false);
assert.equal(m.isGuestPixPending({status:"Pendente",pixConfirmed:false,pixMoment:"entrega"}),false);
assert.equal(m.isGuestPixPending({status:"Pendente"}),false,"sem informação não presume Pix pendente");
assert.equal(m.isGuestPixPending({status:"Cancelado",pixConfirmed:false,pixMoment:"antecipado"}),false);
// 3) o convite de instalação não compete com o pagamento
assert.deepEqual(m.baoInstallDecision({pixPending:true}),{offer:false,reason:"pix_pending"});
assert.equal(m.baoInstallDecision({pixPending:false}).offer,true);
// 4) uso real nas telas (manifestações proporcionais; sem segunda fonte de verdade)
const rd=f=>fs.readFileSync(f,"utf8");
assert(rd("src/components/ui/OrderSuccessModal.tsx").includes("hold={isPix}"),"confirmação Pix segura o convite de instalação");
assert(rd("src/app/HomeView.tsx").includes("isPixPaymentPending")&&rd("src/app/HomeView.tsx").includes("isGuestPixPending"),"home segura o convite com Pix pendente");
assert(rd("src/components/ui/ActiveOrderBanner.tsx").includes("BAO_PIX_PENDING_LINE"),"banner mostra a linha 'Falta só o Pix'");
assert(rd("src/components/home/CustomerPwaInvite.tsx").includes("Uma dica do Bão")&&rd("src/components/home/CustomerPwaInvite.tsx").includes("hold&&!permanent"),"convite como dica do Bão e com espera");
const lib=rd("src/lib/baoMoments.ts");
assert(!/fetch\(|openai|anthropic|firebase/i.test(lib),"momentos determinísticos: sem IA generativa, rede ou novo banco");
assert(lib.includes("pixCustomerPolicy"),"autoridade de pagamento reaproveitada");
console.log("Bão momentos contextuais: comportamento verificado (Pix pendente, convite em espera, isolamento de estados).");
