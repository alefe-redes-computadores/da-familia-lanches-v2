const assert = require("node:assert/strict");
const fs = require("node:fs");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const { baoGaps, baoDemand, baoManagerFinding, combosWithPausedItem, comboOfferProblems, linksWithoutOffer } = loadTs("src/lib/baoGestor.ts");

const full = { eligible: 4, missingIngredients: 0, toConfirm: 0, missingRemovals: 0 };
assert.deepEqual(baoGaps({ hoursPublished: true, catalog: full }), []);
// Contradição do cardápio: só combo À VENDA com item pausado; combo pausado ou item ativo não gera aviso.
const comboShelf = [{ id: "uai", name: "Uai", disponivel: false }, { id: "c1", name: "Combo A", disponivel: true, bundleItems: [{ productId: "uai" }] }, { id: "c2", name: "Combo B", disponivel: false, bundleItems: [{ productId: "uai" }] }];
assert.deepEqual(combosWithPausedItem(comboShelf), ["Combo A"]);
assert.equal(baoGaps({ hoursPublished: true, catalog: full, pausedInCombos: ["Combo A"] })[0].key, "combos");
assert.deepEqual(baoGaps({ hoursPublished: true, catalog: full, pausedInCombos: null }), []);
// Sem leitura não há lacuna inventada; lido e incompleto, aponta.
assert.deepEqual(baoGaps({ hoursPublished: null, catalog: null }), []);
assert.deepEqual(linksWithoutOffer([{ label: "Some", productId: "x", status: "active" }, { label: "Ok", productId: "a", status: "active" }, { label: "Pausado", productId: "x", status: "paused" }, { label: "Vencido", productId: "x", status: "active", endsAt: "2020-01-01T00:00:00Z" }], [{ id: "a" }, { id: "x", disponivel: false }]), ["Some"]);
assert.deepEqual(baoGaps({ hoursPublished: true, catalog: full, channelsWithoutLink: ["iFood Premium"], brokenLinks: ["5 Uai"] }).map((g) => [g.key, g.tab]), [["links", "campanhas"], ["canais", "operacao"]]);
assert.deepEqual(baoGaps({ hoursPublished: true, catalog: full, channelsWithoutLink: null, brokenLinks: null }), []);
{
  const item = (id, price, extra = {}) => ({ id, name: id, price, category: "lanches", disponivel: true, ...extra });
  const bundle = [{ productId: "X-Bacon", quantity: 2 }];
  const found = comboOfferProblems([item("X-Bacon", 20), item("Combo Um", 35, { category: "combos", bundleItems: bundle, oldPrice: 50 }), item("Combo Dois", 38, { category: "combos", bundleItems: bundle })]);
  assert.deepEqual(found.inflated, ["Combo Um"]);
  assert.deepEqual(found.mismatched, ["Combo Um e Combo Dois"], "par contado uma vez");
  assert.deepEqual(found.unlinked, []);
  assert.deepEqual(baoGaps({ hoursPublished: true, catalog: full, offers: found }).map((g) => g.key), ["anterior", "iguais"]);
  assert.deepEqual(comboOfferProblems([item("X-Bacon", 20), item("Combo Um", 35, { category: "combos", bundleItems: bundle, oldPrice: 40 })]), { unlinked: [], inflated: [], mismatched: [] });
}
assert.deepEqual(baoGaps({ hoursPublished: false, catalog: { ...full, missingIngredients: 2 } }).map((g) => g.key), ["horarios", "ingredientes"]);

const orders = [
  { observacao: "Sem cebola", itens: [{ observation: "sem cebola" }] },
  { itens: [{ observation: "Sem  cebola!" }] },
  { observacao: "ligar no 31999998888", cancelReasonCode: "item_unavailable" },
  { observacao: "ligar no 31999998888" },
];
const demand = baoDemand(orders);
assert.equal(demand.considered, 4);
assert.deepEqual(demand.asks, [{ text: "Sem cebola", orders: 2 }], "conta por pedido e não repete telefone de cliente");
assert.equal(demand.unavailable, 1);
assert.match(baoManagerFinding([], demand).text, /1 pedido foi cancelado/);
assert.equal(baoManagerFinding([], { unavailable: 0 }), null, "sem nada a dizer, o Bão fica quieto");

const page = fs.readFileSync("src/app/admin/page.tsx", "utf8");
assert.match(page, /<BaoGestorCard/);
assert.doesNotMatch(fs.readFileSync("src/lib/baoGestor.ts", "utf8"), /fetch\(|firebase|setDoc|addDoc/);
// Bão nas demais áreas: só com evidência; sem ela, silêncio.
{
  const d = require("./lib/ts-module-loader.cjs").loadTs("src/lib/baoDomains.ts"), now = Date.UTC(2026, 11, 23), check = require("node:assert/strict");
  check.equal(d.baoCoupons({ welcomeOn: false, active: [], now }), null);
  check.match(d.baoCoupons({ welcomeOn: true, active: [], now }).title, /sem cupom valendo/);
  check.match(d.baoCoupons({ welcomeOn: true, active: [{ code: "A10", expiresAt: now + 86_400_000 }], now }).title, /A10 está no fim/);
  check.equal(d.baoCoupons({ welcomeOn: true, active: [{ code: "A10", expiresAt: null }], now }), null);
  check.equal(d.baoLoyalty({ active: true, discountType: "fixed", discountValue: 10, minOrder: 30 }), null);
  check.ok(d.baoLoyalty({ active: true, discountType: "fixed", discountValue: 30, minOrder: 30 }));
  check.equal(d.baoLoyalty({ active: false, discountType: "fixed", discountValue: 30, minOrder: 0 }), null);
  check.equal(d.baoDelivery({ zeros: 0, total: 9 }), null); check.match(d.baoDelivery({ zeros: 1, total: 9 }).title, /^1 bairro está/);
  check.equal(d.baoMessaging({ failed: 0 }), null); check.match(d.baoMessaging({ failed: 2 }).title, /^2 avisos não chegaram/);
  check.equal(d.baoPendingPix({ waiting: 0 }), null); check.match(d.baoPendingPix({ waiting: 1 }).title, /^1 pedido espera/);
}
// Qualidade: só desfechos contados, dentro da janela; nada de texto.
{
  const q = require("./lib/ts-module-loader.cjs").loadTs("src/lib/baoSignals.ts"), check = require("node:assert/strict");
  check.deepEqual(q.summarizeQuality({ "2026-12-01": { answered: 9 }, "2026-12-20": { answered: 2, unknown: 1, outra: 5 }, "2026-12-21": { helped: 1 } }, "2026-12-09"), { answered: 2, unknown: 1, handoff: 0, helped: 1, not_helped: 0 });
  check.equal(q.isBaoOutcome("qualquer texto"), false);
}
console.log("Bão Gestor: lacunas e pedidos repetidos só com dados já lidos.");

// Cadastro institucional incompleto vira um único apontamento; sem leitura, nada é afirmado.
assert.deepEqual(baoGaps({ hoursPublished: true, catalog: null, profile: null }), []);
assert.match(baoGaps({ hoursPublished: true, catalog: null, profile: ["Falta o CEP.", "Falta a descrição da loja."] })[0].detail, /Falta o CEP\. E mais 1 ponto\./);
