const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

// O estado informado do repasse Site → Entregas é o mesmo que o repasse usa.
const code = ts.transpileModule(fs.readFileSync("src/lib/integration/server/config.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const load = (env) => {
  const exports = {};
  new Function("exports", "require", "process", code)(exports, () => ({}), { env });
  return exports;
};
const ready = { DFL_ENTREGAS_INTEGRATION_URL: "https://entregas.invalid", DFL_INTEGRATION_SIGNING_SECRET: "x" };
for (const [env, expected] of [
  [{}, false],
  [ready, true],
  [{ ...ready, DFL_INTEGRATION_RELAY_ENABLED: "false" }, false],
  [{ ...ready, DFL_INTEGRATION_RELAY_ENABLED: "true" }, true],
  [{ DFL_INTEGRATION_RELAY_ENABLED: "1" }, true],
]) {
  const config = load(env);
  assert.equal(config.isRelayEnabled(), expected, JSON.stringify(env));
  assert.equal(config.getRelayConfig().enabled, expected, JSON.stringify(env));
}
for (const route of ["src/app/api/health/route.ts", "src/app/api/admin/messaging-readiness/route.ts"]) {
  const source = fs.readFileSync(route, "utf8");
  assert.ok(source.includes("isRelayEnabled()") && !source.includes("process.env.DFL_INTEGRATION_RELAY_ENABLED"), route);
}
// O mesmo status pode ocorrer duas vezes (reinserção/retorno). O ACK de uma
// etapa antiga não pode substituir a evidência da ocorrência atual.
(async () => {
  const source = ts.transpileModule(fs.readFileSync("src/lib/integration/server/entregasSync.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  let current = { status: "Pronto", statusUpdatedAt: "2026-12-31T20:05:00.000Z" };
  const writes = [];
  const adminDb = { collection: () => ({ doc: () => ({}) }), runTransaction: async (fn) => fn({
    get: async () => ({ exists: true, data: () => current }),
    update: (_, patch) => { writes.push(patch); current = { ...current, ...patch }; },
  }) };
  const exports = {};
  new Function("exports", "require", source)(exports, (name) => name === "./admin" ? { adminDb } : name === "../../orderCompat" ? { orderDateToMillis: (value) => Date.parse(value) || 0 } : {});
  await exports.recordEntregasSync("fixture", "Pronto", "old", "applied", "", "2026-12-31T20:01:00.000Z");
  assert.equal(writes.length, 0, "resposta da primeira passagem não cobre a segunda");
  await exports.recordEntregasSync("fixture", "Pronto", "new", "pending", "", "2026-12-31T20:05:00.000Z");
  assert.equal(writes.length, 1);
  assert.equal(current.entregasSync.eventId, "new");
  await exports.recordEntregasSync("fixture", "Pronto", "new", "applied", "", "2026-12-31T20:05:00.000Z");
  assert.equal(current.entregasSync.outcome, "applied");
  await exports.recordEntregasSync("fixture", "Pronto", "old", "received", "", "2026-12-31T20:01:00.000Z");
  assert.equal(writes.length, 2);
  console.log("OK repasse: mesma etapa, ocorrência correta e ACK tardio ignorado");
})().catch((e) => { console.error(e); process.exitCode = 1; });
console.log("OK estado do repasse informado é o efetivo");
