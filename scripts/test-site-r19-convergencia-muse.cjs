/** Parecer do Muse no par 4db01e4 × 722a457: troco calculado, agendado atrasado para o cliente, aviso de convidado
 * atualizado fora de "Meus pedidos", limite do Bão removível e uma versão só em todo lugar. */
const assert = require("node:assert/strict"), fs = require("node:fs"), { loadTs } = require("./lib/ts-module-loader.cjs");

const money = loadTs("src/lib/money.ts"), plain = (text) => text.replace(/\u00a0/g, " ");
assert.equal(money.changeDue("100,00", 66.97), 33.03);
assert.equal(plain(money.changeLine("100", 66.97)), "Troco para R$ 100,00 · troco de R$ 33,03");
assert.equal(money.changeLine("66,97", 66.97), "Valor exato, sem troco");
for (const [asked, total] of [["50", 66.97], ["", 66.97], ["abc", 66.97], ["100", 0], [null, 10]]) assert.equal(money.changeLine(asked, total), "", `${asked}/${total}`);

const view = loadTs("src/lib/publicOrderProjection.ts");
const past = new Date(Date.now() - 9 * 3600000).toISOString(), ahead = new Date(Date.now() + 3600000).toISOString();
assert.equal(view.sitePublicStage("Agendado", false, past), "scheduled_late");
assert.equal(view.sitePublicStage("Agendado", true, past), "scheduled_late");
assert.equal(view.sitePublicStage("Agendado", false, ahead), "scheduled");
assert.equal(view.sitePublicStage("Agendado", false, undefined), "scheduled");
assert.equal(view.sitePublicStage("Em Produção", false, past), "preparing", "quem já começou não está atrasado por agendamento");
assert.match(view.publicOrderPresentation("scheduled_late", "delivery").description, /já passou/);

const bao = loadTs("src/lib/baoConversation.ts");
const say = (turns) => turns.reduce((ctx, text) => bao.mergeBaoTurn(ctx, text), bao.EMPTY_BAO_CONTEXT);
const first = ["somos 4, combo até 80"];
assert.deepEqual([say(first).budget, say(first).comboOnly], [80, true]);
assert.equal(say([...first, "sem limite"]).budget, null);
assert.equal(say([...first, "sem limite"]).people, 4, "tirar o limite não apaga o resto");
assert.equal(say([...first, "sem combo"]).comboOnly, false);
assert.equal(say([...first, "sem combo"]).budget, 80);
const source = (path) => fs.readFileSync(path, "utf8");
// O aviso da página inicial consulta a loja pela mesma leitura de "Meus pedidos".
for (const path of ["src/app/HomeView.tsx", "src/components/ui/OrdersModal.tsx"]) assert.match(source(path), /refreshGuestOrder\(order\)/, path);
assert.match(source("src/lib/buildInfo.ts"), /slice\(0, 12\)/, "selo na tela com os mesmos 12 caracteres de /api/health");
// Tela antiga depois do encerramento: a oferta sai e o cliente fala com a loja.
const box=fs.readFileSync("src/components/ui/RedeliveryBox.tsx","utf8");
assert.match(box,/publicLink && response\.status === 404\) \{ setEnded\(true\)/);assert.match(box,/A loja encerrou essa tentativa/);
// Reenvio desligado no ambiente não pode aparecer como falha da conferência.
const recovery=fs.readFileSync("src/components/layout/SiteMessagingRecovery.tsx","utf8"),route=fs.readFileSync("src/app/api/admin/orders/messaging-recovery/route.ts","utf8");
assert.match(route,/code:'OFF'/);assert.match(recovery,/code==="OFF"/);assert.match(recovery,/desligado neste ambiente/);
// Decisão do dono (30/12): a loja pode começar um agendado antes do horário; só o vencido trava.
const gaps = loadTs("src/lib/preparationGaps.ts");
const early = { status: "Agendado", scheduledFor: ahead, tipoEntrega: "pickup", itens: [{ name: "Refrigerante", quantity: 1, price: 8 }] };
assert.deepEqual(gaps.stageGate(early, "Em Produção").blocked.filter((gap) => /agendad|Horário/i.test(gap)), []);
assert.ok(gaps.stageGate({ ...early, scheduledFor: new Date(Date.now() - 72 * 3600000).toISOString() }, "Em Produção").blocked.some((gap) => /já passou/.test(gap)));
// Par 62140699 × 810295f: com a tentativa confirmada, o aviso não manda pedir outra.
const track = loadTs("src/lib/deliveryTracking.ts");
const failed = { status: "Saiu para Entrega", tipoEntrega: "delivery", deliveryTrackingEvent: "delivery.failed", deliveryRedeliveryContract: "redelivery_request_v1", deliveryFailedAttemptId: "a1" };
assert.match(track.deliveryTrackingPresentation(failed).description, /Peça uma nova tentativa/);
for (const [status, feeState, title] of [["requested", "none", "Aguardando a loja"], ["confirmed", "none", "Nova tentativa confirmada"], ["confirmed", "proposed", "A loja espera sua resposta"], ["declined", "none", "Fale com a loja"]]) {
  const shown = track.deliveryTrackingPresentation({ ...failed, redelivery: { attemptId: "a1", version: 1, status, feeState, feeCents: feeState === "none" ? null : 500 } });
  assert.equal(shown.title, title); assert.doesNotMatch(shown.description, /Peça uma nova tentativa/);
}
console.log("ok site-r19-convergencia-muse");
// Reenvio pelo Admin: só quem administra, pelo mesmo envio, sem reativar falhas definitivas.
const resend = source("src/app/api/admin/orders/relay-pending/route.ts");
assert.ok(resend.indexOf("status: 401") < resend.indexOf("await drainIntegrationOutbox()"), "autenticação antes do reenvio");
assert.match(source("src/components/admin/OperationHealthAdmin.tsx"), /orders\/relay-pending/);
