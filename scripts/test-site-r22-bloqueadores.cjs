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

// HML: a compra de teste anterior à marca é explicada; depois dela, falta de marca continua sendo alerta.
{
  const js = ts.transpileModule(fs.readFileSync("src/lib/hmlSeed/policy.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", js)(() => ({}), mod, mod.exports);
  const { foreignOrigin, HML_ORDER_MARK_SINCE: since } = mod.exports, uids = new Set(["t"]);
  const at = (millis, extra = {}) => foreignOrigin("Pedidos", "abc123", { userId: "t", sourceSystem: "dfl_site", data: { toMillis: () => millis }, ...extra }, uids);
  assert.equal(at(since - 60000).beforeMark, true);
  assert.ok(at(since - 60000).createdAt, "a data do pedido aparece no painel");
  assert.equal(at(since + 60000).beforeMark, false);
  assert.equal(at(since - 60000, { userId: "outro" }).beforeMark, false);
  assert.equal(at(since - 60000, { sourceSystem: undefined }).beforeMark, false);
}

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

  // Acesso preso: nada é enviado, a promessa termina e a tela pode ser liberada.
  let sent = 0;
  const gravado = async () => null;
  await assert.rejects(sendAdminAction({ path: "/x", body: "{}", timeoutMs: 50, tokenTimeoutMs: 30, confirmTimeoutMs: 30, expected: "Pronto",
    token: () => new Promise(() => {}), send: async () => { sent += 1; throw new Error(); }, confirm: gravado }), /não consta gravada/);
  assert.equal(sent, 0, "sem acesso não há envio");
  // Resposta perdida com gravação feita: a conferência reconhece, sem terceiro envio.
  const ack = await sendAdminAction({ path: "/x", body: "{}", timeoutMs: 50, expected: "Pronto", token: async () => "t",
    send: async () => { sent += 1; throw new Error("rede"); }, confirm: async () => "Pronto" });
  assert.equal(ack.data.status, "Pronto");
  assert.equal(sent, 2);
  // Toda espera antes e durante a gravação tem prazo.
  assert.match(page, /within\(prepareOrderSummaryTransition\(/);
  assert.match(fs.readFileSync("src/lib/orderRepository.ts", "utf8"), /within\(runTransaction\(/);
  console.log("OK bloqueadores R22");
})().catch((error) => { console.error(error); process.exit(1); });
