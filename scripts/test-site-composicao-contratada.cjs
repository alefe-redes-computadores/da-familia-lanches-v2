/* Autoridade única da composição contratada: dinheiro em centavos, distribuição só quando registrada,
 * porção cobrada nunca escondida e nada inventado em pedido antigo. */
const assert = require("node:assert/strict");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const combo = loadTs("src/lib/comboRemovals.ts");
const { composeItem, composeOrder, addonPhrase } = loadTs("src/lib/orderComposition.ts");

const units = [1, 2, 3, 4].map((unit) => ({ unit, productId: "armaria", name: "Armaria", removable: [] }));
const burger = { id: "h", name: "Hambúrguer 56g", price: 2.99 };
const additions = (keys) => units.flatMap((u) => { const added = keys.filter((k) => k.startsWith(`${u.unit}:+`)).map((k) => k.slice(k.indexOf("+") + 1)); return added.length ? [{ unit: u.unit, added }] : []; });
const item = (quantityOfAddon, keys, extra = {}) => ({ name: "Combo Armaria", quantity: 1, price: (6799 + 299 * quantityOfAddon) / 100,
  selectedAddons: Array.from({ length: quantityOfAddon }, () => burger), unitAdditions: additions(keys),
  components: [{ id: "armaria", name: "Armaria", category: "lanches", quantity: 4 }, { id: "kuat-2l", name: "Kuat 2L", category: "bebidas", quantity: 1 }], ...extra });

// Uma porção escolhida e depois "nos 4 lanches": completa sem cobrar a mais do que foi escolhido.
let keys = combo.placeLoosePortions(units, [], "h", 4);
assert.deepEqual(keys, ["1:+h", "2:+h", "3:+h", "4:+h"]);
let view = composeItem(item(4, keys));
assert.equal(view.baseUnitCents, 6799); assert.equal(view.addons[0].lineCents, 1196); assert.equal(view.lineCents, 7995);
assert.deepEqual([view.sandwiches, view.drinks, view.addons[0].distribution.mode, view.addons[0].distribution.text], [4, 1, "per_unit", "1 em cada lanche"]);
assert.equal(addonPhrase(view.addons[0]), "4× Hambúrguer 56g (1 em cada lanche)");

// Duas por lanche é aceito pelo servidor e dito na cozinha.
keys = combo.placeLoosePortions(units, keys, "h", 8);
const placed = combo.normalizeUnitAdditions(units, additions(keys), Array.from({ length: 8 }, () => burger));
assert.equal(placed.length, 4); assert.equal(combo.normalizeUnitAdditions(units, additions(keys), [burger]), null, "nunca coloca além do comprado");
assert.equal(combo.describeUnitChoices(units, [], placed, [burger]), "Lanches 1, 2, 3 e 4 (Armaria): com 2× hambúrguer 56g");
assert.equal(composeItem(item(8, keys)).addons[0].distribution.text, "2 em cada lanche");

// Diminuir a compra tira do lanche que tem mais, e zerar não deixa colocação sobrando.
assert.equal(composeItem(item(4, combo.trimPlacedPortions(keys, "h", 4))).addons[0].distribution.text, "1 em cada lanche");
assert.deepEqual(combo.trimPlacedPortions(keys, "h", 0), []);

// Sem registro de lanche não se afirma distribuição; parcial diz o que falta.
assert.equal(composeItem(item(4, [])).addons[0].distribution, null);
assert.equal(composeItem(item(3, ["2:+h"])).addons[0].distribution.text, "lanche 2; 2 sem lanche definido");
assert.equal(composeItem(item(4, ["1:+h", "1:+h", "1:+h", "1:+h"])).addons[0].distribution.mode, "by_unit");

assert.equal(composeItem(item(2, ["2:+h", "2:+h"])).addons[0].distribution.text, "2 no lanche 2");
// Adicional antigo gravado só como texto também é somado numa linha, sem inventar preço.
assert.deepEqual(composeItem({ name: "Combo antigo", price: 30, selectedAddons: ["Bacon", "Bacon"] }).addons.map((a) => [a.name, a.quantity, a.unitCents]), [["Bacon", 2, null]]);

const { getOrderItems } = loadTs("src/lib/orderCompat.ts");
assert.deepEqual(composeItem(getOrderItems({ itens: [{ nome: "Combo antigo", quantidade: 1, preco: 30, selectedAddons: ["Bacon", "Bacon"] }] })[0]).addons.map((a) => [a.quantity, a.unitCents]), [[2, null]]);

// Pedido antigo: sem preço de adicional não se separa base nem se fabrica valor; diferença é dita.
const old = composeOrder({ itens: [{ name: "Combo", quantity: 1, price: 30, selectedAddons: ["Bacon"] }], total: 38.99, taxaEntrega: 5 });
assert.deepEqual([old.items[0].baseUnitCents, old.items[0].addons[0].lineCents, old.productsCents, old.unexplainedCents], [null, null, null, 399]);
assert.equal(composeOrder({ itens: [{ name: "Combo", price: 30 }], total: 30 }).delivery.kind, "unknown");

// O exemplo da referência: 68,00 + 4 × 2,99 − 5,00 = 74,96.
const gold = composeOrder({ itens: [item(4, combo.placeLoosePortions(units, [], "h", 4), { price: 79.96 })], taxaEntrega: 0, desconto: 5, total: 74.96, tipoEntrega: "delivery" });
assert.deepEqual([gold.productsCents, gold.addonsCents, gold.delivery.kind, gold.discountCents, gold.totalCents, gold.unexplainedCents], [6800, 1196, "free", 500, 7496, 0]);

// Integração: a composição por lanche é estruturada; o recado em texto é só a projeção.
const { orderItemsSnapshot } = loadTs("src/lib/integration/orderEvents.ts");
const { unitComposition } = loadTs("src/lib/orderComposition.ts");
const contract = (line) => orderItemsSnapshot([{ id: "combo", compositionSnapshotVersion: 2, ...line }])[0];
const bought = item(4, combo.placeLoosePortions(units, [], "h", 4));
const sent = contract({ ...bought, unitAdditions: bought.unitAdditions.map((u) => ({ ...u, productId: "armaria" })) });
assert.equal(sent.selectedAddons.length, 4, "porções já expandidas: quem consome não multiplica de novo");
assert.equal(sent.composition.sandwichesPerCombo, 4);
assert.deepEqual(sent.composition.units.map((u) => [u.unit, u.name, u.added.map((a) => [a.quantity, a.unitPriceCents])]), [1, 2, 3, 4].map((n) => [n, "Armaria", [[1, 299]]]));
assert.deepEqual(sent.composition.unassigned, []);
// Personalização individual não vira divisão uniforme; o que não tem lanche é dito como tal.
const uneven = contract(item(4, ["2:+h", "2:+h"]));
assert.deepEqual([uneven.composition.units.map((u) => [u.unit, u.added[0].quantity]), uneven.composition.unassigned.map((a) => a.quantity)], [[[2, 2]], [2]]);
assert.deepEqual(contract(item(4, [])).composition, { version: 1, sandwichesPerCombo: 4, units: [], unassigned: [{ id: "h", name: "Hambúrguer 56g", quantity: 4, unitPriceCents: 299 }] });
// Dois combos: a composição vale para cada um, sem somar de novo.
const two = contract(item(4, combo.placeLoosePortions(units, [], "h", 4), { quantity: 2, components: [{ id: "armaria", name: "Armaria", category: "lanches", quantity: 8 }] }));
assert.deepEqual([two.quantity, two.composition.sandwichesPerCombo, two.composition.units.length], [2, 4, 4]);
// Retirada leva o nome gravado na compra.
const removed = unitComposition({ ...item(0, []), unitRemovals: [{ unit: 3, productId: "armaria", removed: ["cebola"], removedLabels: ["Cebola"] }] });
assert.deepEqual(removed.units, [{ unit: 3, productId: "armaria", name: "Armaria", added: [], removed: [{ id: "cebola", label: "Cebola" }] }]);
// Pedido antigo, sem composição gravada, não ganha nenhuma.
assert.equal("composition" in orderItemsSnapshot([{ id: "combo", ...item(4, []) }])[0], false);
console.log("OK composição contratada e distribuição por lanche");
