const assert = require("node:assert/strict");
const fs = require("node:fs");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const r = loadTs("src/lib/redelivery.ts");

const failed = { status: "Saiu para Entrega", deliveryTrackingEvent: "delivery.failed", deliveryFailedAttemptId: "att-1", deliveryRedeliveryContract: "redelivery_request_v1", total: 40 };
// Sem a capacidade declarada pelo Entregas, sem falha ou com pedido encerrado, não há ação.
assert.equal(r.redeliveryView({ ...failed, deliveryRedeliveryContract: null }), null);
assert.equal(r.redeliveryView({ ...failed, deliveryTrackingEvent: "delivery.out_for_delivery" }), null);
assert.equal(r.redeliveryView({ ...failed, status: "Cancelado" }), null);
assert.equal(r.redeliveryView(failed).state, "offer");
assert.throws(() => r.requestRedelivery({ ...failed, status: "Finalizado" }, {}, "2026-12-23T12:00:00Z"), /UNAVAILABLE/);

const asked = r.requestRedelivery(failed, { note: " portão <azul> ", location: { lat: 999, lng: 0 } }, "2026-12-23T12:00:00Z");
assert.deepEqual([asked.version, asked.status, asked.feeState, asked.note, asked.location], [1, "requested", "none", "portão azul", undefined]);
let order = { ...failed, redelivery: asked };
assert.equal(r.redeliveryView(order).state, "waiting");
assert.equal(r.requestRedelivery(order, { reference: "padaria" }, "2026-12-23T12:01:00Z").version, 2);
// Jornada: solicitar com localização → fechar → reabrir → completar a referência: nada anterior se perde.
{
  const body = (value) => JSON.parse(JSON.stringify(value)); // como o corpo chega pela rede: omitido não vira vazio
  const first = r.requestRedelivery(failed, body({ note: "portão azul", location: { lat: -18.5, lng: -46.5 } }), "2026-12-23T13:00:00Z");
  const reopened = r.redeliveryView({ ...failed, redelivery: first });
  assert.deepEqual(reopened.sent, { note: "portão azul", reference: "", located: true });
  const second = r.requestRedelivery({ ...failed, redelivery: first }, body({ reference: "ao lado da padaria" }), "2026-12-23T13:05:00Z");
  assert.deepEqual([second.note, second.reference, second.location, second.version], ["portão azul", "ao lado da padaria", { lat: -18.5, lng: -46.5 }, 2]);
  const cleared = r.requestRedelivery({ ...failed, redelivery: second }, body({ note: "", location: null }), "2026-12-23T13:07:00Z");
  const sent = body(r.redeliveryRequestPayload(cleared));
  assert.deepEqual([sent.note, sent.reference, sent.location], ["", "ao lado da padaria", null], "remoção chega explícita ao Entregas");
  assert.equal(r.requestRedelivery({ ...failed, redelivery: { ...second, status: "declined" } }, body({}), "2026-12-23T13:08:00Z"), null, "repetir o que a loja já recusou não reabre");
  assert.equal("location" in r.requestRedelivery({ ...failed, redelivery: second }, body({ location: null }), "2026-12-23T13:06:00Z"), false, "remoção explícita da localização");
  // Contrato bilateral: remoção em `clear`; omissão e complemento não apagam; a remoção persiste até ser preenchido de novo.
  assert.deepEqual(sent.clear, ["note", "location"]);
  assert.equal("clear" in body(r.redeliveryRequestPayload(first)), false);
  assert.equal("reference" in body(r.redeliveryRequestPayload(first)), false, "nunca preenchido fica de fora: não apaga anotação da loja");
  assert.equal("clear" in body(r.redeliveryRequestPayload(second)), false);
  const more = r.requestRedelivery({ ...failed, redelivery: cleared }, body({ reference: "portaria" }), "2026-12-23T13:09:00Z");
  assert.deepEqual(more.cleared, ["note", "location"], "envio perdido não ressuscita o apagado");
  const back = r.requestRedelivery({ ...failed, redelivery: more }, body({ note: "voltei a escrever" }), "2026-12-23T13:10:00Z");
  assert.deepEqual(back.cleared, ["location"]);
}
assert.equal(r.requestRedelivery(order, {}, "2026-12-23T12:01:00Z"), null, "repetição idêntica não cria versão");
assert.equal(r.requestRedelivery(order, { note: asked.note }, "2026-12-23T12:01:00Z"), null);
assert.equal(r.requestRedelivery(order, { reference: "padaria" }, "2026-12-23T12:01:00Z").note, asked.note, "complemento preserva o recado");
assert.equal("note" in r.requestRedelivery(order, { note: "" }, "2026-12-23T12:01:00Z"), false, "remoção explícita");

const decide = (o, payload, at = "2026-12-23T12:05:00Z") => r.applyRedeliveryDecision(o, { attemptId: "att-1", version: 1, ...payload }, at);
assert.equal(decide(order, { attemptId: "outra", decision: "confirmed" }), null, "outra tentativa não altera");
assert.equal(decide(order, { version: 9, decision: "confirmed" }), null, "versão antiga não altera");
assert.throws(() => decide(order, { decision: "adjusted", feeCents: 0 }), /INVALID/);
const priced = decide(order, { decision: "adjusted", feeCents: 700 });
order = { ...failed, redelivery: priced };
assert.deepEqual(r.redeliveryView(order), { state: "fee_pending", version: 1, feeCents: 700 });
assert.match(r.redeliveryCopy(r.redeliveryView(order)).text, /7,00.*só sai se você aceitar/);
assert.throws(() => r.requestRedelivery(order, {}, "2026-12-23T12:06:00Z"), /UNAVAILABLE/, "cobrança proposta não é apagada por reenvio");
for (const wrong of [{ version: 1, feeCents: 1 }, { version: 2, feeCents: 700 }]) assert.throws(() => r.acceptRedeliveryFee(order, wrong, "x"), /CONFLICT/);
const accepted = r.acceptRedeliveryFee(order, { version: 1, feeCents: 700 }, "2026-12-23T12:07:00Z");
order = { ...failed, redelivery: accepted };
assert.equal(order.total, 40, "o valor do pedido não muda");
assert.equal(r.redeliveryView(order).state, "fee_accepted");
assert.equal(r.acceptRedeliveryFee(order, { version: 1, feeCents: 700 }, "x"), null, "segundo toque não repete");
assert.equal(decide(order, { decision: "adjusted", feeCents: 700 }, "2026-12-23T12:09:00Z"), null, "reenvio não desfaz o aceite");
// A loja dispensa a taxa: mesma versão, decisão nova.
assert.equal(decide({ ...failed, redelivery: priced }, { decision: "confirmed" }, "2026-12-23T12:08:00Z").feeState, "none");
assert.equal(decide({ ...failed, redelivery: priced }, { decision: "declined" }, "2026-12-23T12:00:00Z"), null, "decisão mais velha é ignorada");
// Nova falha (outra tentativa): o que foi combinado antes não vale mais.
assert.equal(r.redeliveryView({ ...order, deliveryFailedAttemptId: "att-2" }).state, "offer");

// Recusa definitiva do Entregas tira o "Solicitação recebida"; erro passageiro não.
assert.equal(r.isRedeliveryRefusal("Destino DFL Entregas respondeu HTTP 409: REDELIVERY_ATTEMPT_CONFLICT"), true);
assert.equal(r.isRedeliveryRefusal("Destino DFL Entregas respondeu HTTP 400: REDELIVERY_REQUEST_DISABLED"), true);
for (const passing of ["Destino DFL Entregas respondeu HTTP 503.", "Destino DFL Entregas respondeu HTTP 400: PAYLOAD_INVALID", "fetch failed"]) assert.equal(r.isRedeliveryRefusal(passing), false, passing);
const pending = { ...failed, redelivery: asked };
assert.equal(r.refuseRedelivery(pending, { attemptId: "att-1", version: 7 }), null, "recusa de envio antigo não derruba o novo");
const refused = r.refuseRedelivery(pending, { attemptId: "att-1", version: 1 });
assert.equal(r.redeliveryView({ ...failed, redelivery: refused }).state, "refused");
assert.match(r.redeliveryCopy({ state: "refused", version: 1, feeCents: null }).text, /Fale com a loja.*Nada foi cobrado/);

// Localização confirmada: só quando o Entregas manda, para quem enviou o ponto, e some num pedido novo.
{
  const withPoint = { ...failed, redelivery: { ...asked, location: { lat: -18.5, lng: -46.5 } } };
  const decide = (extra, at = "2026-12-24T22:00:00.000Z", order = withPoint) => r.applyRedeliveryDecision(order, { attemptId: "att-1", version: 1, decision: "confirmed", ...extra }, at);
  assert.equal(r.redeliveryView({ ...failed, redelivery: decide({}) }).locationConfirmed, undefined);
  const confirmed = decide({ locationConfirmedAt: "2026-12-24T22:00:00.000Z" });
  assert.equal(r.redeliveryView({ ...failed, redelivery: confirmed }).locationConfirmed, true);
  assert.equal(decide({ locationConfirmedAt: "ontem" }).locationConfirmedAt, null);
  assert.equal(decide({ locationConfirmedAt: "2026-12-24T22:00:00.000Z" }, undefined, pending).locationConfirmedAt, null, "sem ponto enviado não há o que confirmar");
  const later = decide({ locationConfirmedAt: "2026-12-24T22:05:00.000Z" }, "2026-12-24T22:05:00.000Z", { ...failed, redelivery: decide({}) });
  assert.equal(later.locationConfirmedAt, "2026-12-24T22:05:00.000Z");
  assert.equal(r.requestRedelivery({ ...failed, redelivery: { ...confirmed, status: "declined" } }, { note: "novo" }, "2026-12-24T23:00:00.000Z").locationConfirmedAt, undefined);
}

const read = (p) => fs.readFileSync(p, "utf8");
assert.match(read("src/lib/integration/server/relay.ts"), /isRedeliveryRefusal\(message\)[\s\S]{0,200}recordRedeliveryRefusal/);
assert.match(read("src/app/api/integration/events/route.ts"), /delivery\.redelivery_decided[\s\S]{0,120}consumeRedeliveryDecision/);
assert.match(read("src/app/api/customer/redelivery/route.ts"), /owns\(request[\s\S]{0,200}customerRedelivery/);
assert.match(read("src/app/acompanhar/api/session/route.ts"), /TRACKING_REVOKED/);
assert.doesNotMatch(read("src/components/tracking/TrackingExperience.tsx"), /O pedido já foi encerrado e o prazo/);
console.log("Nova tentativa: pedido, decisão e aceite seguem a falha atual, sem mudar o pedido.");

// Cancelamento comercial x encerramento operacional: o Admin avisa que cancelar encerra a venda.
{
  const { cancellationEffects } = loadTs("src/lib/cancellationEffects.ts");
  assert.ok(cancellationEffects(failed).some((line) => line.includes("encerra a venda")));
  assert.equal(cancellationEffects({ status: "Saiu para Entrega" }).some((line) => line.includes("venda")), false);
}

{ // Volta para a rua: a tela de acompanhamento diz o que ainda separar, só quando o Site sabe.
  const charge = (redelivery) => r.resumedRedeliveryCharge({ deliveryResumedAttemptId: "att-9", redelivery: redelivery && { attemptId: "att-9", status: "confirmed", ...redelivery } });
  assert.equal(charge({ feeState: "accepted", feeCents: 500 }), 500);
  assert.equal(charge({ feeState: "none", feeCents: null }), 0);
  assert.equal(charge({ feeState: "proposed", feeCents: 500 }), null, "taxa não aceita não é afirmada");
  assert.equal(charge({ status: "requested", feeState: "none" }), null);
  assert.equal(charge(undefined), null);
  assert.equal(r.resumedRedeliveryCharge({ deliveryResumedAttemptId: "outra", redelivery: { attemptId: "att-9", status: "confirmed", feeState: "none" } }), null);
}

{ // Taxa recebida: só sobre valor aceito, idempotente, e nunca volta a ser cobrada.
  const accepted = { attemptId: "att-1", version: 2, status: "confirmed", feeCents: 500, feeState: "accepted", requestedAt: "2026-12-23T13:00:00Z", decidedAt: "2026-12-23T13:05:00Z" };
  const base = { ...failed, redelivery: accepted };
  const event = { attemptId: "att-1", version: 2, feeCents: 500 };
  const paid = r.applyRedeliveryFeeSettlement(base, event, "2026-12-23T14:00:00Z");
  assert.equal(paid.feeState, "paid");
  const settled = { ...failed, redelivery: paid };
  assert.equal(r.redeliveryView(settled).state, "fee_paid");
  assert.match(r.redeliveryCopy(r.redeliveryView(settled)).title, /paga/);
  assert.equal(r.applyRedeliveryFeeSettlement(settled, event, "2026-12-23T14:01:00Z"), null, "repetição não muda");
  assert.equal(r.applyRedeliveryFeeSettlement(base, { ...event, version: 1 }, "2026-12-23T14:00:00Z"), null, "versão antiga");
  assert.throws(() => r.applyRedeliveryFeeSettlement(base, { ...event, feeCents: 400 }, "2026-12-23T14:00:00Z"), /SETTLEMENT_INVALID/);
  assert.throws(() => r.applyRedeliveryFeeSettlement({ ...failed, redelivery: { ...accepted, feeState: "proposed" } }, event, "2026-12-23T14:00:00Z"), /SETTLEMENT_INVALID/, "sem aceite não há quitação");
  assert.equal(r.applyRedeliveryDecision(settled, { attemptId: "att-1", version: 2, decision: "adjusted", feeCents: 900 }, "2026-12-23T15:00:00Z"), null, "paga não é reaberta");
  assert.equal(r.acceptRedeliveryFee(settled, { version: 2, feeCents: 500 }, "2026-12-23T15:00:00Z"), null);
  const resumed = { ...settled, deliveryResumedAttemptId: "att-1" };
  assert.equal(r.resumedRedeliveryCharge(resumed), 500);
  assert.equal(r.resumedRedeliveryPaid(resumed), true);
}

{ // Link público: só o pedido que o Entregas indicar, telefone confirmado e sem expor o que já foi informado.
  const pub = loadTs("src/lib/tracking/publicRedelivery.ts");
  const scope = { contract: "dfl.tracking.redelivery", version: 1, externalOrderId: "site_abc" };
  assert.equal(pub.redeliveryScopeOrderId(scope), "site_abc");
  for (const bad of [null, {}, { ...scope, contract: "x" }, { ...scope, version: 2 }, { ...scope, externalOrderId: "../x" }]) assert.equal(pub.redeliveryScopeOrderId(bad), null);
  assert.equal(pub.orderPhoneLast4({ customerSnapshot: { phoneE164: "+5534999991234" } }), "1234");
  assert.equal(pub.orderPhoneLast4({ userPhone: "(34) 99999-4321" }), "4321");
  assert.equal(pub.orderPhoneLast4({ userPhone: "12" }), null, "sem telefone não há confirmação possível");
  assert.deepEqual(Object.keys(pub.publicRedeliveryView({ state: "waiting", version: 1, feeCents: null, sent: { note: "n", reference: "r", located: true } })).sort(), ["feeCents", "state", "version"]);
  const route = fs.readFileSync("src/app/acompanhar/api/redelivery/route.ts", "utf8");
  assert.match(route, /DFL_SITE_TRACKING_REDELIVERY_ENABLED === "1"/, "desligado por padrão");
  assert.match(route, /isSafeTrackingRequest\(request, true\)/);
  assert.match(route, /PUBLIC_PHONE_TRIES/);
}

{ // O segredo de automação da homologação nunca sai fora dela nem para endereço que não seja da Vercel.
  const ts = require("typescript");
  const source = fs.readFileSync("src/lib/integration/server/relay.ts", "utf8");
  const start = source.indexOf("export function hmlAccessHeaders"), end = source.indexOf("async function sendEvent(");
  const mod = { exports: {} };
  new Function("module", "exports", ts.transpileModule(source.slice(start, end), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(mod, mod.exports);
  const env = { NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION: "1", DFL_ENTREGAS_HML_BYPASS_SECRET: "x" };
  const sent = (url, over = {}) => Object.keys(mod.exports.hmlAccessHeaders(url, { ...env, ...over })).length;
  assert.equal(sent("https://entregas-hml.vercel.app/api"), 1);
  assert.equal(sent("https://entregas-hml.vercel.app/api", { NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION: "" }), 0);
  assert.equal(sent("https://exemplo.com.br/api"), 0);
  assert.equal(sent("https://entregas-hml.vercel.app/api", { DFL_ENTREGAS_HML_BYPASS_SECRET: "" }), 0);
}

{ // Retorno e confirmação não são uma nova saída; o status comercial ainda é o da primeira tentativa.
  const t=loadTs("src/lib/deliveryTracking.ts");
  const requested=r.requestRedelivery(failed,{note:"HML R29"},"2027-01-01T19:31:30Z");
  const confirmed=r.applyRedeliveryDecision({...failed,redelivery:requested},{attemptId:"att-1",version:1,decision:"confirmed"},"2027-01-01T19:32:00Z");
  for(const redelivery of [requested,confirmed]){
    const o={...failed,tipoEntrega:"delivery",redelivery,pixConfirmed:true};
    assert.equal(t.deliveryTrackingBlocksProgress(o,t.deliveryTrackingPresentation(o)),true,"sem anunciar nova saída antes do evento efetivo");
  }
  const departed={...failed,tipoEntrega:"delivery",redelivery:confirmed,deliveryTrackingEvent:"delivery.out_for_delivery",deliveryResumedAttemptId:"att-1"};
  assert.equal(t.deliveryTrackingBlocksProgress(departed,t.deliveryTrackingPresentation(departed)),false,"nova saída real libera timeline");
  const completed={...departed,status:"Finalizado",deliveryTrackingEvent:"delivery.completed"};
  assert.equal(t.deliveryTrackingBlocksProgress(completed,t.deliveryTrackingPresentation(completed)),false,"conclusão continua visível");
  assert.equal(t.deliveryTrackingBlocksProgress({...departed,status:"Cancelado"},t.deliveryTrackingPresentation({...departed,status:"Cancelado"})),false,"cancelamento não fica oculto");
  const ui=fs.readFileSync("src/components/ui/OrdersModal.tsx","utf8");
  assert.match(ui,/blocksProgress=deliveryTrackingBlocksProgress\(order,tracking\)/);
  assert.equal((ui.match(/!blocksProgress/g)||[]).length,3,"status, timeline e aviso da rota usam o mesmo gate");
}

{ // G01: bloqueio efetivo de novas solicitações quando OFF mesmo com contrato prévio gravado.
  assert.equal(r.redeliveryRequestsEnabled({}), false, "OFF por padrão");
  assert.equal(r.redeliveryRequestsEnabled({ DFL_SITE_TRACKING_REDELIVERY_ENABLED: "0" }), false, "OFF com 0");
  assert.equal(r.redeliveryRequestsEnabled({ DFL_SITE_TRACKING_REDELIVERY_ENABLED: "1" }), true, "ON apenas com 1");
  const server = read("src/lib/integration/server/redelivery.ts");
  assert.match(server, /if \(request\.action === "request" && !redeliveryRequestsEnabled\(\)\)\s*\{\s*throw Error\("REDELIVERY_REQUEST_DISABLED"\);/, "autoridade server bloqueia request quando OFF");
  assert.match(server, /export async function consumeRedeliveryDecision/, "decisões e histórico preservados");
  const customerRoute = read("src/app/api/customer/redelivery/route.ts");
  assert.match(customerRoute, /if \(action\.action === "request" && !redeliveryRequestsEnabled\(\)\)\s*\{\s*return reply\(\{ ok: false, error: "REDELIVERY_REQUEST_DISABLED" \}, 409\);/, "rota cliente/convidado bloqueia request cedo com 409 quando OFF");
  assert.match(customerRoute, /code === "REDELIVERY_REQUEST_DISABLED"\).*409/, "erro mapeado para 409");
  const guestRoute = read("src/app/api/customer/guest-order-status/route.ts");
  assert.match(guestRoute, /rv\.state!=="offer"\|\|redeliveryRequestsEnabled\(\)/, "guest-order-status omite oferta nova quando OFF e preserva contratos existentes");
  const ordersUi = read("src/components/ui/OrdersModal.tsx");
  assert.match(ordersUi, /view\.state!=="offer"\|\|process\.env\.NEXT_PUBLIC_DFL_SITE_TRACKING_REDELIVERY_ENABLED==="1"/, "OrdersModal omite oferta nova quando OFF e preserva contratos existentes");
  console.log("G01 OK: novas solicitações bloqueadas quando OFF em todas as superfícies; contratos existentes preservados.");
}
