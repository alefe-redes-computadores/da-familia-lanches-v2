#!/usr/bin/env node
/** R13: relatório nunca apaga pedido concluído; cancelamento sem motivo não ganha um; histórico com falha não vira "vazio". */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const read = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const load = (p) => { const m = { exports: {} }; new Function("module", "exports", "require", ts.transpileModule(read(p), { compilerOptions: { module: 1, target: 9 } }).outputText)(m, m.exports, require); return m.exports; };

const { mergeReportDays } = load("src/lib/reportDays.ts");
const day = (dateKey, sales, revenue, origins) => ({ dateKey, sales, revenue, subtotal: revenue, deliveryFees: 0, discounts: 0, delivery: sales, pickup: 0, scheduled: 0, immediate: sales, logisticsCompleted: 0, payments: {}, products: {}, origins });
// Resumo só com entregas avulsas sem valor (Entregas) não esconde os pedidos concluídos do Site.
let r = mergeReportDays([day("2026-12-26", 2, 0, { manual: 2 })], [day("2026-12-26", 2, 134.88, { site: 2 })]);
assert.deepEqual([r.days[0].sales, r.days[0].revenue, r.partialDates.length], [4, 134.88, 0]);
// Resumo completo do Site não é contado duas vezes.
r = mergeReportDays([day("2026-12-26", 2, 134.88, { site: 2 })], [day("2026-12-26", 2, 134.88, { site: 2 })]);
assert.deepEqual([r.days[0].sales, r.days[0].revenue], [2, 134.88]);
// Resumo atrasado só do Site: vale o que foi carregado. Dia sem resumo entra.
r = mergeReportDays([day("2026-12-26", 1, 10, { site: 1 })], [day("2026-12-26", 2, 30, { site: 2 }), day("2026-12-25", 1, 5, { site: 1 })]);
assert.deepEqual(r.days.map((d) => [d.dateKey, d.sales, d.revenue]), [["2026-12-26", 2, 30], ["2026-12-25", 1, 5]]);
// Mistura com resumo atrasado: não dá para somar sem duplicar, então avisa.
r = mergeReportDays([day("2026-12-26", 3, 50, { site: 1, manual: 2 })], [day("2026-12-26", 2, 30, { site: 2 })]);
assert.deepEqual([r.days[0].revenue, r.partialDates], [50, ["2026-12-26"]]);

const { cancellationDisplay } = load("src/lib/orderCancellation.ts");
assert.equal(cancellationDisplay({ cancelPublicMessage: " Acabou o pão. " }).text, "Acabou o pão.");
assert.equal(cancellationDisplay({ cancelReasonCode: "high_demand" }).label, "Motivo do cancelamento");
assert.equal(cancellationDisplay({}).label, "Motivo não informado");
assert.doesNotMatch(cancellationDisplay({}).text, /equipe|Infelizmente/);
assert.doesNotMatch(cancellationDisplay({}, "store").text, /fale com a loja/);

assert.match(read("src/app/admin/page.tsx"), /historyError \? "Histórico não carregado\."/);
assert.match(read("src/components/layout/RelatoriosAdmin.tsx"), /Não é o dinheiro já recebido/);
console.log("OK verdade operacional");

// Totais do pedido aberto: só valores gravados, e só quando fecham.
{
  const assert = require("node:assert/strict");
  // Evolução: a conta do pedido nasce da composição gravada (orderComposition), em centavos.
  const { composeOrder } = require("./lib/ts-module-loader.cjs").loadTs("src/lib/orderComposition.ts");
  const fechado = composeOrder({ itens: [{ name: "X", quantity: 1, price: 33.99 }], taxaEntrega: 5, total: 38.99 });
  assert.deepEqual([fechado.productsCents, fechado.delivery, fechado.totalCents, fechado.unexplainedCents], [3399, { kind: "charged", cents: 500 }, 3899, 0]);
  assert.equal(composeOrder({ itens: [{ name: "X", quantity: 1, price: 40 }], taxaEntrega: 0, desconto: 4, total: 36 }).unexplainedCents, 0);
  assert.equal(composeOrder({ itens: [{ name: "X", quantity: 1, price: 40 }], taxaEntrega: 0, total: 65.97 }).unexplainedCents, 2597, "conta que não fecha é dita, nunca completada");
  assert.equal(composeOrder({ subtotal: 40 }).totalCents, null, "sem total gravado não se inventa total");
  console.log("OK totais do pedido");
}
