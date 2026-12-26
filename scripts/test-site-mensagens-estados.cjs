/** Estados de comunicação: só o que tem prova. Sem rede, sem banco e sem envio. */
const fs = require("fs"), assert = require("assert"), ts = require("typescript"), { webcrypto } = require("crypto");
const load = (file, deps = {}, globals = {}) => {
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function("module", "exports", "require", ...Object.keys(globals), code)(mod, mod.exports, (id) => { if (id in deps) return deps[id]; throw Error("dependência não simulada: " + id); }, ...Object.values(globals));
  return mod.exports;
};
const { communicationState } = load("src/lib/messaging/communicationState.ts");
const of = (state, extra = {}) => communicationState({ state, providerAccepted: state === "sent", ...extra }).label;
assert.equal(of("pending"), "Enfileirada");
assert.equal(of("sent"), "Aceita pelo serviço", "aceite não é envio nem entrega");
assert.equal(of("sent", { receipt: "server" }), "Enviada");
assert.equal(of("sent", { receipt: "delivered" }), "Entregue");
assert.equal(of("sent", { receipt: "read" }), "Lida");
assert.equal(of("sent", { receipt: "error" }), "Falha de comunicação");
assert.equal(of("sent", { providerAccepted: false, receipt: "read" }), "Sem comprovação");
assert.equal(of("dead_letter"), "Falha de comunicação");
assert.equal(of("failed", { failureCode: "SKIPPED_ORDER_CANCELLED" }), "Não enviada");

const policy = load("src/lib/messaging/r34AuditPolicy.ts");
const query = { source: "site", orderId: "pedido-ficticio-1", eventType: "all" };
const row = { eventType: "delivery.redelivery_decided", state: "sent", fingerprint: "0".repeat(16), createdAt: null, sentAt: null, providerAccepted: true, failureCode: null };
const audit = (records) => ({ contract: "dfl.messaging.audit.v1", version: 1, ok: true, source: "site", orderId: query.orderId, eventType: "all", checkedAt: "2026-12-26T12:00:00.000Z", records, sampleLimited: false, customerDeliveryVerified: false });
assert.ok(policy.r34ValidAuditReply(audit([row]), query), "a auditoria publicada continua aceita");
assert.ok(policy.r34ValidAuditReply(audit([{ ...row, receipt: "delivered" }]), query));
assert.ok(!policy.r34ValidAuditReply(audit([{ ...row, receipt: "seen" }]), query));
assert.ok(!policy.r34ValidAuditReply(audit([{ ...row, phone: "x" }]), query));

(async () => {
  const env = { DFL_BOT_RECEIPT_WEBHOOK_TOKEN: "t".repeat(32), DFL_EVOLUTION_INSTANCE: "comercial" }, calls = [];
  let handler;
  load("docs/integration/delivery-receipts/receipts.ts.txt",
    { "https://esm.sh/@supabase/supabase-js@2": { createClient: () => ({ rpc: async (name, args) => { calls.push([name, args.p_provider_id, args.p_state]); return { data: true, error: null }; } }) } },
    { Deno: { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } }, crypto: webcrypto });
  const post = async (body, token = env.DFL_BOT_RECEIPT_WEBHOOK_TOKEN) => handler(new Request("http://lab.invalid/", { method: "POST", headers: { "x-dfl-receipt-token": token }, body: JSON.stringify(body) }));
  const update = (status, extra = {}) => ({ event: "messages.update", instance: "comercial", data: { keyId: "3EB0FICTICIO1", fromMe: true, status, ...extra } });
  assert.equal((await post(update("READ"))).status, 403, "desligada por padrão");
  env.DFL_BOT_RECEIPTS_ENABLED = "true";
  assert.equal((await post(update("READ"), "errado")).status, 401);
  for (const status of ["SERVER_ACK", "DELIVERY_ACK", "READ", "PENDING"]) assert.equal((await post(update(status))).status, 200);
  assert.deepEqual(calls.map((c) => c[2]), ["server", "delivered", "read"], "pendente não é recibo");
  calls.length = 0;
  await post({ ...update("READ"), instance: "financeira" });
  await post(update("READ", { fromMe: false }));
  await post({ ...update("READ"), event: "messages.upsert" });
  assert.equal(calls.length, 0, "outra instância, mensagem recebida e outro evento são ignorados");
  console.log("OK estados de comunicação: aceita, enviada, entregue e lida só com prova; recibos desligados");
})().catch((error) => { console.error(error); process.exit(1); });
