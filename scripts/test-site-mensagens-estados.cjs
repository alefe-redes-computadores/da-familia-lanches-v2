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

/* A instância comercial tem um só webhook: os recibos entram na resposta automática, sem trocar o endereço. */
(async () => {
  const token = "segredo-ficticio-de-laboratorio-123456", env = { DFL_MESSAGING_WORKER_TOKEN: token, DFL_EVOLUTION_INSTANCE: "dfl-clientes", DFL_EVOLUTION_API_URL: "https://provider.invalid", DFL_EVOLUTION_API_KEY: "lab" };
  const calls = [], sets = [];
  let handler, webhook;
  const db = { rpc: async (name, args) => { calls.push([name, args.p_provider_id, args.p_state]); return { data: true, error: null }; }, from: () => ({ select: () => ({ limit: async () => ({ error: null }) }) }) };
  const reply = (body) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
  const fetch = async (url, init = {}) => {
    if (String(url).includes("platform-reply-policy")) return reply({ ok: true, scheduleVerified: true, enabled: true, delaySeconds: 0, revision: 1, shift: "2026-12-26" });
    if (String(url).includes("/webhook/find/")) return reply(webhook);
    assert.ok(String(url).includes("/webhook/set/"), "nenhuma outra chamada ao provedor: " + url);
    webhook = JSON.parse(init.body).webhook; sets.push(webhook); return reply({});
  };
  const code = load("docs/integration/delivery-receipts/platforms-autoreply.ts.txt", { "npm:@supabase/supabase-js@2.75.0": { createClient: () => db } },
    { Deno: { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } }, crypto: webcrypto, fetch, EdgeRuntime: { waitUntil: () => { throw Error("envio inesperado"); } } });
  assert.ok(code.existingWebhookDecision);
  const sign = async (value) => { const key = await webcrypto.subtle.importKey("raw", new TextEncoder().encode(token), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return Buffer.from(await webcrypto.subtle.sign("HMAC", key, new TextEncoder().encode(value))).toString("hex"); };
  const hook = await sign("dfl-platforms-autoreply-webhook-v1");
  const post = async (body, headers = { "x-dfl-platform-hook": hook }) => { const r = await handler(new Request("https://lab.invalid/", { method: "POST", headers, body: JSON.stringify(body) })); return [r.status, (await r.json()).code]; };
  const update = (status, extra = {}) => ({ event: "messages.update", instance: "dfl-clientes", data: { keyId: "3EB0FICTICIO1", fromMe: true, status, ...extra } });
  const original = { enabled: true, url: "https://bwggczkzsqcdeayyysmx.supabase.co/functions/v1/dfl-platforms-autoreply", byEvents: false, base64: false, headers: { "x-dfl-platform-hook": hook }, events: ["MESSAGES_UPSERT", "SEND_MESSAGE"] };
  const setup = () => post({ action: "setup" }, { "x-dfl-messaging-worker-token": token });

  webhook = structuredClone(original);
  assert.deepEqual(await post(update("READ")), [200, "ignored"], "desligados: igual à função publicada");
  assert.deepEqual(await setup(), [200, "ready"]);
  assert.equal(sets.length, 0, "desligados: webhook intocado");
  env.DFL_BOT_RECEIPTS_ENABLED = "true";
  assert.equal((await post(update("READ"), { "x-dfl-platform-hook": "errado" }))[0], 401);
  for (const status of ["SERVER_ACK", "DELIVERY_ACK", "READ", "PENDING"]) assert.equal((await post(update(status)))[0], 200);
  assert.deepEqual(calls.map((c) => c[2]), ["server", "delivered", "read"], "pendente não é recibo");
  calls.length = 0;
  await post({ ...update("READ"), instance: "dfl-financeiro" });
  await post(update("READ", { fromMe: false }));
  assert.equal(calls.length, 0, "outra instância e mensagem recebida são ignoradas");
  assert.deepEqual(await setup(), [200, "ready"]);
  assert.deepEqual(sets[0], { ...original, events: ["MESSAGES_UPSERT", "SEND_MESSAGE", "MESSAGES_UPDATE"] }, "mesmo endereço e segredo; eventos preservados");
  await setup(); assert.equal(sets.length, 1, "não regrava");
  webhook = { ...original, url: "https://outro.invalid" };
  assert.deepEqual(await setup(), [409, "existing_webhook_preserved"]);
  assert.equal(sets.length, 1, "webhook de terceiros nunca é substituído");
  console.log("OK estados de comunicação: aceita, enviada, entregue e lida só com prova; recibos desligados e sem trocar o webhook");
})().catch((error) => { console.error(error); process.exit(1); });
