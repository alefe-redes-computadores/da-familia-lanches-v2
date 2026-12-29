/** Bloqueadores do HOLD bilateral (29/12/2026): retomada do checkout, cupom igual em toda parte,
 * rótulo de agendamento, momento do Pix no acompanhamento, cardápio/cupom atualizados e Bão. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const read = (file) => fs.readFileSync(file, "utf8");

// 1. O rascunho guarda o momento do Pix e a retomada devolve o agendamento marcado.
const draft = read("src/components/checkout/useCheckoutDraft.ts");
// R19 (dono, 29/12): o rascunho devolve a antecipação escolhida; sem ela vale o padrão (na entrega).
assert.match(draft, /setPixMoment\(draft\.method === "pix" && draft\.pixMoment === "antecipado" \? "antecipado" : "entrega"\)/);
assert.match(draft, /if \(draft\.scheduledFor\) setWantsSchedule\(true\)/, "agendamento retomado não vira pedido imediato");
assert.match(read("src/components/layout/AppShell.tsx"), /checkoutWasOpen\(\)/);

// 4. A linha de pagamento nunca chama Pix pendente de confirmado.
const { customerPaymentLine } = loadTs("src/lib/pixMoment.ts");
const later = customerPaymentLine("pix", "entrega", false, true);
assert.match(later, /retirada/i);
assert.doesNotMatch(later, /confirmado|pago/i);
assert.doesNotMatch(customerPaymentLine("pix", "antecipado", false, false), /confirmado/i);
assert.match(read("src/app/api/customer/guest-order-status/route.ts"), /pixMoment/);

// 5. Cupom mudado no painel purga a borda; a vitrine relê o valor do cadastro.
const promotions = read("src/app/api/public/promotions/route.ts");
assert.match(promotions, /EDGE_TAGS\.promotions/);
assert.match(promotions, /getAll/);
assert.match(read("src/app/api/admin/publicar-cardapio/route.ts"), /EDGE_TAGS\.promotions/);
for (const file of ["CouponsAdmin", "PublicPromotionsAdmin"]) assert.match(read(`src/components/admin/${file}.tsx`), /publicarMudancaNoSite\(\)/, file);

// 6. Bão: pergunta de composição com "me conta", horário junto de entrega, comparação sem ingredientes cortados.
const { parseBaoCompositionQuestion, baoBrandDrinkNote } = loadTs("src/lib/baoConversation.ts");
for (const [said, subject] of [["me conta o que vem no combo casal", "combo casal"], ["queria saber o que tem no Uai", "uai"], ["pode me dizer o que leva o apruma?", "apruma"]])
  assert.equal(parseBaoCompositionQuestion(said), subject, said);
const { splitBaoIntents } = loadTs("src/lib/baoMultiIntent.ts");
assert.equal(splitBaoIntents("que horas vocês abrem e entregam no Centro?").length, 2);
assert.equal(splitBaoIntents("quero um lanche e entrega").length, 1);
assert.match(baoBrandDrinkNote("um lanche e uma coca", [{ name: "Coca-Cola 200ml", price: 4, category: "bebidas" }]), /fora da conta/);
assert.doesNotMatch(read("src/components/ui/bao/BaoProduct.module.css"), /line-clamp/);

console.log("OK: bloqueadores do HOLD bilateral");

// Link de acompanhamento depois do retorno encerrado: sem pedido de nova tentativa, sobra o contato com a loja.
{
  const source = require("node:fs").readFileSync("src/components/tracking/PublicRedelivery.tsx", "utf8");
  require("node:assert/strict").match(source, /if \(view\) return <RedeliveryBox[\s\S]*return answered \? <a [^>]*data-contact="loja" href=\{businessWhatsAppUrl\(/);
  console.log("ok link encerrado oferece a loja");
}

// Vitrine pública: cupom futuro, vencido ou sem valor não aparece; a borda não passa da próxima virada.
{
  const assert = require("node:assert/strict");
  const { loadTs } = require("./lib/ts-module-loader.cjs");
  const { offerableNow } = loadTs("src/lib/couponWindow.ts");
  const { couponMillis } = loadTs("src/lib/couponPolicy.ts");
  const now = Date.parse("2026-12-29T15:00:00Z"), at = (iso) => couponMillis(iso);
  const coupon = (code, startsAt = null, expiresAt = null, value = 5) => ({ code, value, startsAt, expiresAt });
  const list = [coupon("LIVRE"), coupon("FUTURO", now + 7 * 86400000), coupon("VENCIDO", null, now - 1), coupon("ZERO", null, null, 0), coupon("ULTIMO", now - 1000, now),
    coupon("TEXTO", at("2026-12-29T13:00:00-03:00")), coupon("SEGUNDOS", null, couponMillis({ seconds: now / 1000 - 1 }))];
  assert.deepEqual(offerableNow(list, now, 120).items.map((item) => item.code), ["LIVRE", "ULTIMO"], "fim inclusivo; fuso e timestamp legado respeitados");
  assert.equal(offerableNow(list, now, 120).seconds, 0, "vence no próximo milissegundo: a borda não guarda");
  assert.equal(offerableNow([coupon("A", now + 30000)], now, 120).seconds, 30);
  assert.equal(offerableNow([coupon("A")], now, 120).seconds, 120, "sem virada, mantém a validade curta de sempre");
  const route = require("node:fs").readFileSync("src/app/api/public/promotions/route.ts", "utf8");
  assert.match(route, /offerableNow\(cached\.items, Date\.now\(\)/);
  assert.match(route, /couponMillis\(data\.startsAt \?\? data\.inicio\)/);
  console.log("ok vitrine só oferece cupom vigente");
}
