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

// A distribuição nasce na tela do combo (autoridade comboPlacement), nunca de um rateio posterior.
const placement = loadTs("src/lib/comboPlacement.ts");
const each = (count) => placement.setEveryUnit(units, { ids: [], keys: [] }, "h", count, 20).keys;
// Uma porção escolhida e depois "nos 4 lanches": completa sem cobrar a mais do que foi escolhido.
let keys = each(1);
assert.deepEqual(keys, ["1:+h", "2:+h", "3:+h", "4:+h"]);
let view = composeItem(item(4, keys));
assert.equal(view.baseUnitCents, 6799); assert.equal(view.addons[0].lineCents, 1196); assert.equal(view.lineCents, 7995);
assert.deepEqual([view.sandwiches, view.drinks, view.addons[0].distribution.mode, view.addons[0].distribution.text], [4, 1, "per_unit", "1 em cada lanche"]);
assert.equal(addonPhrase(view.addons[0]), "4× Hambúrguer 56g (1 em cada lanche)");

// Duas por lanche é aceito pelo servidor e dito na cozinha.
keys = each(2);
const placed = combo.normalizeUnitAdditions(units, additions(keys), Array.from({ length: 8 }, () => burger));
assert.equal(placed.length, 4); assert.equal(combo.normalizeUnitAdditions(units, additions(keys), [burger]), null, "nunca coloca além do comprado");
assert.equal(combo.describeUnitChoices(units, [], placed, [burger]), "Lanches 1, 2, 3 e 4 (Armaria): com 2× hambúrguer 56g");
assert.equal(composeItem(item(8, keys)).addons[0].distribution.text, "2 em cada lanche");

// Diminuir a compra tira do lanche que tem mais, e zerar não deixa colocação sobrando.
assert.equal(composeItem(item(4, each(1))).addons[0].distribution.text, "1 em cada lanche");
assert.deepEqual(each(0), []);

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
const gold = composeOrder({ itens: [item(4, each(1), { price: 79.96 })], taxaEntrega: 0, desconto: 5, total: 74.96, tipoEntrega: "delivery" });
assert.deepEqual([gold.productsCents, gold.addonsCents, gold.delivery.kind, gold.discountCents, gold.totalCents, gold.unexplainedCents], [6800, 1196, "free", 500, 7496, 0]);

// Integração: a composição por lanche é estruturada; o recado em texto é só a projeção.
const { orderItemsSnapshot } = loadTs("src/lib/integration/orderEvents.ts");
const { unitComposition } = loadTs("src/lib/orderComposition.ts");
const contract = (line) => orderItemsSnapshot([{ id: "combo", compositionSnapshotVersion: 2, ...line }])[0];
const bought = item(4, each(1));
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
const two = contract(item(4, each(1), { quantity: 2, components: [{ id: "armaria", name: "Armaria", category: "lanches", quantity: 8 }] }));
assert.deepEqual([two.quantity, two.composition.sandwichesPerCombo, two.composition.units.length], [2, 4, 4]);
// Retirada leva o nome gravado na compra.
const removed = unitComposition({ ...item(0, []), unitRemovals: [{ unit: 3, productId: "armaria", removed: ["cebola"], removedLabels: ["Cebola"] }] });
assert.deepEqual(removed.units, [{ unit: 3, productId: "armaria", name: "Armaria", added: [], removed: [{ id: "cebola", label: "Cebola" }] }]);
// Pedido antigo, sem composição gravada, não ganha nenhuma.
assert.equal("composition" in orderItemsSnapshot([{ id: "combo", ...item(4, []) }])[0], false);
console.log("OK composição contratada e distribuição por lanche");

// Preparo (desenho GOLD): iguais agrupados, diferenças por lanche, o resto "sem alterações" e sem repetir no recado.
{
  const oc = loadTs("src/lib/orderComposition.ts");
  const base = { name: "Combo 4 Uai", quantity: 1, price: 58.97, selectedAddons: [{ id: "b", name: "Bacon", price: 2.99 }, { id: "b", name: "Bacon", price: 2.99 }],
    components: [{ id: "uai", name: "Uai", category: "tradicionais", quantity: 4 }] };
  const mixed = { ...base, unitAdditions: [{ unit: 2, productId: "uai", added: ["b", "b"] }], unitRemovals: [{ unit: 3, productId: "uai", removed: ["c"], removedLabels: ["Cebola"] }],
    observation: "Lanche 2 (Uai): com 2× bacon. Lanche 3 (Uai): sem cebola. Bem passado" };
  const view = oc.composeItem(mixed);
  assert.deepEqual(view.preparation.map(oc.preparationPhrase), ["Lanche 2 · Uai: + 2× Bacon", "Lanche 3 · Uai: sem cebola", "Lanches 1 e 4 sem alterações"]);
  assert.equal(view.note, "Bem passado", "só o que o cliente escreveu");
  assert.deepEqual(oc.kitchenLines(mixed), ["Lanche 2 · Uai: + 2× Bacon", "Lanche 3 · Uai: sem cebola"]);
  const all = { ...base, selectedAddons: Array(4).fill(base.selectedAddons[0]), unitAdditions: [1, 2, 3, 4].map((unit) => ({ unit, productId: "uai", added: ["b"] })), observation: "Lanches 1, 2, 3 e 4 (Uai): com bacon" };
  assert.deepEqual([oc.composeItem(all).preparation.map(oc.preparationPhrase), oc.composeItem(all).note], [["Todos os 4 lanches: + Bacon em cada"], ""]);
  // Porção sem lanche não é atribuída; recado sobre lanche sem registro fica.
  const partial = { ...base, unitAdditions: [{ unit: 1, productId: "uai", added: ["b"] }], observation: "Lanche 4: com cuidado, embalar separado" };
  assert.deepEqual(oc.kitchenLines(partial), ["Lanche 1 · Uai: + Bacon", "Sem lanche definido: + Bacon"]);
  assert.equal(oc.composeItem(partial).note, "Lanche 4: com cuidado, embalar separado");
  // Pedido antigo: nada muda nem é presumido.
  const old = oc.composeItem({ ...base, observation: "Lanche 2: sem cebola" });
  assert.deepEqual([old.preparation, old.note], [[], "Lanche 2: sem cebola"]);
  console.log("ok preparo por lanche sem repetição");
}

// P0 (Muse, 3da2be3): registro incompleto não vai para a cozinha em silêncio.
{
  const gapsOf = loadTs("src/lib/preparationGaps.ts").preparationGaps;
  assert.deepEqual(gapsOf({ tipoEntrega: "pickup", itens: [{ name: "Combo Família", quantity: 1, price: 79.9 }] }), ["Combo Família: composição não registrada"]);
  assert.deepEqual(gapsOf({ tipoEntrega: "delivery", itens: [{ name: "Uai", quantity: 1, price: 10 }] }), ["Endereço de entrega não registrado"]);
  assert.deepEqual(gapsOf({ tipoEntrega: "delivery", endereco: "Rua A, 1", itens: [{ name: "Uai", quantity: 2, price: 10 }] }), []);
  const combo = { name: "Combo 4 Uai", quantity: 1, price: 72.98, components: [{ id: "uai", name: "Uai", quantity: 4 }], selectedAddons: [{ id: "b", name: "Bacon", price: 2.99 }] };
  assert.deepEqual(gapsOf({ tipoEntrega: "pickup", itens: [combo] }), ["Combo 4 Uai: adicional sem lanche definido (Bacon)"]);
  assert.deepEqual(gapsOf({ tipoEntrega: "pickup", itens: [{ ...combo, unitAdditions: [{ unit: 2, productId: "uai", added: ["b"] }] }] }), []);
  console.log("ok registro incompleto é apontado antes do preparo");
}

// Origem (27/12): repetir um pedido leva o combo com o lanche de cada porção, ou pede para montar de novo.
{
  const { planOrderRepeat } = loadTs("src/lib/orderRepeatPlan.ts");
  const uai = { id: "uai", name: "Uai", category: "lanches", price: 10, disponivel: true };
  const box = { id: "c4", name: "Combo 2 Uai", category: "combos", price: 20, disponivel: true, bundleItems: [{ productId: "uai", quantity: 2 }] };
  const addons = [{ id: "b", name: "Bacon", price: 3, disponivel: true }];
  const line = { id: "c4", name: "Combo 2 Uai", quantity: 1, price: 23, selectedAddons: [{ id: "b", name: "Bacon", price: 3 }], unitAdditions: [{ unit: 2, productId: "uai", added: ["b"] }], observation: "Lanche 2 (Uai): com bacon" };
  const again = planOrderRepeat({ itens: [line] }, [box, uai], addons);
  assert.deepEqual(again.items[0].unitAdditions, [{ unit: 2, added: ["b"] }]);
  const { unitAdditions, ...old } = line;
  const legacy = planOrderRepeat({ itens: [old] }, [box, uai], addons);
  assert.equal(legacy.items.length, 0);
  assert.match(legacy.omitted[0], /monte de novo/);
  console.log("ok repetir pedido preserva o lanche de cada porção");
}

// Destino (27/12): fila e resumo do Admin dizem o que vem no combo, com a bebida.
{
  const { contentsLine } = loadTs("src/lib/orderComposition.ts");
  assert.equal(contentsLine({ components: [{ name: "Uai", quantity: 5 }, { name: "Kuat 2L", quantity: 1 }] }), "5× Uai · 1× Kuat 2L");
  assert.equal(contentsLine({ name: "Uai" }), "");
  assert.equal(require("node:fs").readFileSync("src/components/layout/OrderCard.tsx", "utf8").match(/<small>\{contentsLine\(item\)\}<\/small>/g).length, 2);
  console.log("ok conteúdo do combo visível na fila e no resumo");
}

// Persistência (27/12): reabrir antes de o cardápio chegar não apaga o adicional nem o lanche dele.
{
  const { reconcileDraft } = loadTs("src/lib/productDraft.ts");
  const draft = { id: "c", addonIds: ["b"], removed: ["2:+b"], observation: "", quantity: 1 };
  const box = { id: "c", bundleItems: [{ productId: "uai", quantity: 2 }] };
  assert.deepEqual(reconcileDraft(draft, box, null, 8).draft, draft);
  assert.deepEqual(reconcileDraft(draft, box, new Set(), 8).draft.addonIds, []);
  console.log("ok rascunho sobrevive ao cardápio que ainda não chegou");
}

// Agendamento (27/12): quantidade de vagas só aparece quando há reserva real; limite cadastrado sozinho não vira escassez.
(async () => {
  const { getOrderScheduleSlots } = loadTs("src/lib/orderScheduling.ts");
  const real = globalThis.fetch;
  const slot = (time, left, reserved) => ({ value: `2030-01-02T${time}:00-03:00`, date: "2030-01-02", time, left, reserved, disabled: left === 0 });
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: true, slots: [slot("18:00", 3, 0), slot("18:30", 1, 2), slot("19:00", 0, 3)] }) });
  const labels = (await getOrderScheduleSlots()).map((item) => item.label);
  globalThis.fetch = real;
  assert.doesNotMatch(labels[0], /vaga/);
  assert.match(labels[1], /última vaga$/);
  assert.match(labels[2], /Lotado$/);
  console.log("ok horário livre não anuncia vagas");
})().catch((error) => { console.error(error); process.exit(1); });

// Combos com o mesmo nome se distinguem na fila, na ficha e na impressão.
{
  const { distinctName } = loadTs("src/lib/orderComposition.ts");
  assert.equal(distinctName(["Combo 4 Uai", "Uai", "Combo 4 Uai"], 2), "Combo 4 Uai (2 de 2)");
  assert.equal(distinctName(["Uai"], 0), "Uai");
  console.log("ok linhas iguais numeradas");
}

// Pedido parado há dias não grita como urgência nova.
{
  const { buildAdminNotices } = loadTs("src/lib/adminNoticeList.ts");
  const now = Date.parse("2026-12-27T20:00:00Z");
  const at = (hours) => new Date(now - hours * 3600000).toISOString();
  const list = buildAdminNotices([{ id: "velho", status: "Pendente", createdAt: at(72) }, { id: "novo", status: "Pendente", createdAt: at(0) }], now);
  assert.equal(list.length, 2);
  assert.equal(list[1].orderId, "velho");
  assert.equal(list[1].kind, "atencao");
  assert.match(list[1].detail, /finalize ou cancele/);
  console.log("ok aviso parado separado da urgência");
}
