// "Chave copiada" e "já paguei" chegam ao Entregas sem ligar o robô; nada é marcado como pago.
const assert = require("node:assert/strict"), fs = require("node:fs"), crypto = require("node:crypto"), ts = require("typescript");
const source = ts.transpileModule(fs.readFileSync("src/app/api/customer/pix-key-copied/route.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const sha = (v) => crypto.createHash("sha256").update(v).digest("hex");
const key = "chave-ficticia-0001", uid = "guest_" + sha(key).slice(0, 24), id = "site_" + sha(uid + ":" + key).slice(0, 40);

async function run(env, informed) {
  const docs = new Map([["Pedidos/" + id, { metodoPagamento: "pix", checkoutChannel: "site", userId: uid, customerMode: "guest", clientRequestId: key }]]);
  const ref = (path) => ({ path });
  const db = { collection: (c) => ({ doc: (d) => ref(c + "/" + d) }), runTransaction: async (fn) => fn({
    get: async (r) => ({ exists: docs.has(r.path), data: () => docs.get(r.path) }),
    update: (r, v) => docs.set(r.path, { ...docs.get(r.path), ...v }), create: (r, v) => docs.set(r.path, v) }) };
  const stubs = {
    "node:crypto": crypto,
    "next/server": { after: () => {}, NextResponse: { json: (body, init) => ({ body, status: init.status }) } },
    "@/lib/integration/server/adminAuth": { adminAuth: {} }, "@/lib/integration/server/admin": { adminDb: db },
    "@/lib/integration/contracts": { buildIntegrationEvent: (e) => e, buildOutboxRecord: (e) => e },
    "@/lib/integration/server/relay": { drainIntegrationOutboxEvent: async () => null },
    "@/lib/integration/pixCustomerPolicy": { isPixOrder: (o) => o.metodoPagamento === "pix", pixPaid: (o) => o.isPaid === true, validPixCopyAt: (v) => typeof v === "string" },
  };
  const mod = { exports: {} };
  new Function("require", "module", "exports", "process", source)((name) => stubs[name], mod, mod.exports, { env });
  const res = await mod.exports.POST({ text: async () => JSON.stringify({ orderId: id, trackingKey: key, ...(informed ? { informed: true } : {}) }), headers: { get: () => null } });
  assert.equal(res.status, 200);
  assert.notEqual(docs.get("Pedidos/" + id).isPaid, true, "aviso não pode marcar pago");
  return [...docs.entries()].filter(([path]) => path.startsWith("integration_outbox/")).map(([, v]) => v.event_type);
}

(async () => {
  assert.deepEqual(await run({}, false), [], "sem chave nenhuma, nada sai");
  assert.deepEqual(await run({ DFL_SITE_PIX_INFORMED_EVENT_ENABLED: "true" }, false), ["order.pix_key_copied"], "chave copiada chega ao Entregas com o robô desligado");
  assert.deepEqual(await run({ DFL_SITE_PIX_INFORMED_EVENT_ENABLED: "true" }, true), ["order.pix_payment_informed"]);
  assert.deepEqual(await run({ DFL_BOT_PIX_CONFIRMATION_V2_ENABLED: "true" }, false), ["order.pix_key_copied"], "comportamento anterior preservado");
  // A mensagem ao cliente continua presa à sua própria chave.
  assert.match(fs.readFileSync("src/lib/integration/server/messagingProjection.ts", "utf8"), /DFL_BOT_PIX_COPIED_ENABLED!=="true"\)return \{created:false/);
  console.log("OK aviso do Pix ao Entregas sem ligar o robô");
})().catch((e) => { console.error(e); process.exit(1); });
