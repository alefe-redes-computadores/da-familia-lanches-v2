// A homologação recebe a confirmação de Pix e envia o aceite sem chave DFL_BOT_ (que bloquearia a carga /hml).
const assert = require("node:assert/strict"), fs = require("node:fs"), ts = require("typescript");
const load = (file, req, env = {}) => {
  const js = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", "process", js)(req, mod, mod.exports, { env });
  return mod.exports;
};
const { hmlSeedGate } = load("src/lib/hmlSeed/policy.ts", () => ({}));
const hml = { DFL_HML_SEED_ENABLED: "1", NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION: "1", NEXT_PUBLIC_FIREBASE_PROJECT_ID: "dfl-finance" };
assert.equal(hmlSeedGate({ ...hml, DFL_BOT_PIX_SYNC_ENABLED: "false", DFL_BOT_ACCEPTANCE_SYNC_ENABLED: "0" }, "dfl-finance").allowed, true);
assert.equal(hmlSeedGate({ ...hml, DFL_BOT_PIX_SYNC_ENABLED: "true" }, "dfl-finance").allowed, false, "a proteção continua valendo");

const consume = (flag) => load("src/lib/integration/server/pixConfirmation.ts", () => ({}), flag ? { NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION: flag } : {})
  .consumePixConfirmation({}).then(() => "ok", (e) => String(e.message));
(async () => {
  // R22 (dono): receber o dinheiro não depende do robô, em nenhum ambiente.
  assert.doesNotMatch(await consume(""), /desativada/, "a recepção do pagamento vale sem chave");
  assert.doesNotMatch(await consume("1"), /desativada/);
  assert.match(fs.readFileSync("src/app/api/admin/orders/accept/route.ts", "utf8"), /DFL_BOT_ACCEPTANCE_SYNC_ENABLED==='1'\|\|process\.env\.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION==='1'/);
  console.log("OK homologação sem chave do robô");
})().catch((e) => { console.error(e); process.exit(1); });
