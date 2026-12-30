/* R22: baixa de Pix na entrega vale como recebido; o aviso de progresso sai com o desfecho; a conferência tem prazo. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const load = (file) => { const m = { exports: {} }; new Function("module", "exports", "require", ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: 1, target: 9 } }).outputText)(m, m.exports, require); return m.exports; };

const { pixReceivedOnDelivery } = load("src/lib/pixMoment.ts");
const order = { metodoPagamento: "pix", total: 19 };
assert.equal(pixReceivedOnDelivery(order, "Finalizado", false), true, "baixa confirma o Pix na entrega");
for (const [o, next, paid] of [[{ ...order, pixMoment: "antecipado" }, "Finalizado", false], [order, "Saiu para Entrega", false], [order, "Cancelado", false], [order, "Finalizado", true], [{ metodoPagamento: "dinheiro", total: 19 }, "Finalizado", false]])
  assert.equal(pixReceivedOnDelivery(o, next, paid), false, `não confirma: ${next} ${JSON.stringify(o)} ${paid}`);
const route = fs.readFileSync("src/app/api/admin/orders/stage/route.ts", "utf8");
assert.match(route, /pixReceivedOnDelivery\(complete,next,pixPaid\(order\)\)/);
assert.match(route, /event_type:'order\.payment_confirmed'/);

// Pedido já pago recebe o aviso do Entregas como processado, sem depender de chave do robô.
assert.match(fs.readFileSync("src/lib/integration/server/pixConfirmation.ts", "utf8"), /\n  if\(\(o\.isPaid===true[^\n]*&&existing\)\{/);

// O recebimento nunca depende de chave do robô (dono, R22): só o aviso ao cliente tem trava.
assert.doesNotMatch(fs.readFileSync("src/lib/integration/server/pixConfirmation.ts", "utf8"), /DFL_BOT_PIX_SYNC_ENABLED/);
assert.doesNotMatch(fs.readFileSync("src/app/api/admin/orders/confirm-pix/route.ts", "utf8"), /error:'Sincronização Pix/);
assert.match(route, /const pixRef=received\?adminDb/);

// Todo desfecho da mudança de etapa substitui o aviso "Confirmando na nuvem" (mesma chave).
const page = fs.readFileSync("src/app/admin/page.tsx", "utf8");
const flow = page.slice(page.indexOf("const statusFeedbackKey"), page.indexOf("window.clearTimeout(slowConfirmationTimer);"));
assert.equal(flow.split("showFeedback({").length, flow.split("key: statusFeedbackKey").length, "há aviso sem a chave da operação");

(async () => {
  const { sendAdminAction } = load("src/lib/adminOrderRequest.ts");
  const started = Date.now();
  await assert.rejects(sendAdminAction({ path: "/x", body: "{}", timeoutMs: 50, expected: "Pronto", confirmTimeoutMs: 80,
    token: async () => "t", send: async () => { throw new Error("rede"); }, confirm: () => new Promise(() => {}) }), /não consta gravada/);
  assert.ok(Date.now() - started < 1000, "a conferência presa tem prazo");
  console.log("OK bloqueadores R22");
})().catch((error) => { console.error(error); process.exit(1); });
