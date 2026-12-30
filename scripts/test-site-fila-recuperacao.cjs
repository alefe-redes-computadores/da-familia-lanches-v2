// Falha transitória de aviso é recuperada no próximo envio aceito: sem consulta periódica e sem repetir sem limite.
const assert = require("node:assert/strict"), fs = require("node:fs"), ts = require("typescript");
const source = ts.transpileModule(fs.readFileSync("src/lib/integration/server/relay.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

const event = (id) => ({ event_id: id, event_type: "order.updated", occurred_at: "2026-12-29T00:00:00.000Z", source_system: "dfl_site", entity_type: "order", entity_id: "p1", schema_version: 1, payload: {} });
function relay(env, response) {
  const calls = { batch: 0, sent: [], failed: [] }, later = [];
  const stubs = {
    "server-only": {}, "next/server": { after: (task) => later.push(task) },
    "../contracts": { isIntegrationEventEnvelope: () => true },
    "./config": { getRelayConfig: () => ({ enabled: env.enabled, targetUrl: "https://destino.invalid", signingSecret: "s", maxAttempts: 8, requestTimeoutMs: 1000 }), assertRelayRuntimeReady: (c) => c },
    "./outboxRepository": {
      claimOutboxEvent: async (id) => ({ record: { ...event(id), attempts: 1 } }),
      claimOutboxBatch: async () => { calls.batch += 1; return []; },
      markOutboxSent: async (item) => { calls.sent.push(item.record.event_id); return true; },
      markOutboxFailed: async (item) => { calls.failed.push(item.record.event_id); },
      markOutboxTransportAcknowledged: async () => true, readSentOutboxEvent: async () => null,
    },
    "./signature": { integrationSignature: () => "x" }, "./messagingProjection": { ensureCommercialMessagingIntent: async () => ({}) },
    "./messagingFastLane": { drainMessagingIntentFastLane: async () => ({}) }, "@/lib/analytics/server/projector": { projectOrderEvent: async () => null },
    "../../redelivery": { isRedeliveryRefusal: () => false }, "./redeliveryRefusal": { recordRedeliveryRefusal: async () => null },
    "./entregasSync": { recordEntregasSync: async () => {} }, "../../entregasOutcome": { entregasOutcome: () => ({ outcome: "received", reason: "" }) },
  };
  const mod = { exports: {} };
  const fetch = async (_url, init) => response(init.headers["x-dfl-event-id"]);
  new Function("require", "module", "exports", "fetch", "process", "console", source)((name) => { assert.ok(stubs[name], "módulo imprevisto " + name); return stubs[name]; }, mod, mod.exports, fetch, { env: {} }, { info() {}, warn() {}, error() {} });
  return { ...mod.exports, calls, later };
}
const accepted = (id) => ({ ok: true, status: 200, json: async () => ({ ok: true, accepted: true, already_processed: false }), headers: { get: () => id } });
const down = () => ({ ok: false, status: 503, headers: { get: () => "application/json" }, json: async () => ({}) });

(async () => {
  const up = relay({ enabled: true }, accepted);
  await up.drainIntegrationOutboxEvent("e1");
  assert.equal(up.later.length, 1, "envio aceito agenda a recuperação");
  assert.equal(up.calls.batch, 0, "recuperação nunca atrasa a resposta");
  await up.later[0]();
  assert.equal(up.calls.batch, 1);
  await up.drainIntegrationOutboxEvent("e2"); await up.later[1]();
  assert.equal(up.calls.batch, 1, "no máximo uma varredura por intervalo");
  assert.equal(await up.recoverDueOutbox(Date.now() + up.RECOVERY_INTERVAL_MS + 1) !== null, true);

  const broken = relay({ enabled: true }, down);
  await broken.drainIntegrationOutboxEvent("e3");
  assert.deepEqual(broken.calls.failed, ["e3"], "falha fica registrada para nova tentativa");
  assert.equal(broken.later.length, 0, "destino fora do ar não gera laço");

  const off = relay({ enabled: false }, accepted);
  assert.equal(await off.recoverDueOutbox(), null);
  assert.equal(off.calls.batch, 0);
  console.log("OK fila: recuperação por evento, sem laço e sem atrasar o cliente");
})().catch((e) => { console.error(e); process.exit(1); });
