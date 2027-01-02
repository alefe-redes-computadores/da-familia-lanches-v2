// R23: relatório nunca culpa o Entregas pelo resumo do próprio Site e nunca mostra zero para valor desconhecido.
const fs = require("fs"), ts = require("typescript"), assert = require("node:assert/strict");
const load = (file) => { const mod = { exports: {} }; new Function("module", "exports", "require", ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(mod, mod.exports, () => ({})); return mod.exports; };
const { readEntregasSummary, centsLabel } = load("src/lib/entregasSummary.ts");
const read = readEntregasSummary({ ok: true, from: "2026-12-30", to: "2026-12-30", complete: false, totals: { feesCents: 500, dailyCents: null, changeCents: -1, collectedCents: { pix: 2099 } },
  drivers: [{ name: "Motoboy Teste", deliveries: 2, totalCents: 1000, settled: false }] });
assert.equal(read.totals.feesCents, 500); assert.equal(read.totals.dailyCents, null); assert.equal(read.totals.changeCents, null);
assert.equal(read.totals.collectedCents.dinheiro, null); assert.equal(read.drivers[0].totalCents, 1000); assert.equal(read.drivers[0].dailyCents, null);
assert.equal(centsLabel(null), "não informado"); assert.match(centsLabel(2099), /20,99/); assert.equal(readEntregasSummary({ ok: false }), null);
for (const [route, guard] of [["src/app/api/admin/reports/entregas/route.ts", "isAdminReader(claims)"], ["src/app/api/admin/reports/refresh/route.ts", "isAdminEmail(claims.email)"]]) {
  const code = fs.readFileSync(route, "utf8");
  assert.ok(code.indexOf(guard) > 0 && code.indexOf(guard) < code.lastIndexOf("try {"), `${route}: confere o acesso antes de agir`);
}
assert.match(fs.readFileSync("src/lib/baoDomains.ts", "utf8"), /resumo da loja ainda não foi montado/);
assert.match(fs.readFileSync("src/components/layout/RelatoriosAdmin.tsx", "utf8"), /api\/admin\/reports\/refresh/);
// "Tudo" é todo o histórico: sem recorte de dias nas vendas, no resumo montado nem na consulta ao Entregas.
const report = fs.readFileSync("src/components/layout/RelatoriosAdmin.tsx", "utf8"), hook = fs.readFileSync("src/hooks/useAnalyticsReportsV2.ts", "utf8");
assert.match(report, /all=\{period==="all"\}/); assert.doesNotMatch(report, /shift\((92|365)\)/); assert.match(report, /while\(cursor\)/);
assert.match(hook, /history==="all"\?getDocs\(collection\(db,"analytics_daily_v2"\)\)/); assert.doesNotMatch(hook, /366/);
assert.match(fs.readFileSync("src/app/api/admin/reports/entregas/route.ts", "utf8"), /all \? \{ all: true, to \}/);
assert.match(fs.readFileSync("src/app/api/admin/reports/refresh/route.ts", "utf8"), /nextCursor/);
console.log("OK relatórios e acertos");
