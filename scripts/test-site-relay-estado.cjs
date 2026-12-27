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
console.log("OK estado do repasse informado é o efetivo");
