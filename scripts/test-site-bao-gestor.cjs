const assert = require("node:assert/strict");
const fs = require("node:fs");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const { baoGaps, baoDemand, baoManagerFinding } = loadTs("src/lib/baoGestor.ts");

const full = { eligible: 4, missingIngredients: 0, toConfirm: 0, missingRemovals: 0 };
assert.deepEqual(baoGaps({ hoursPublished: true, catalog: full }), []);
// Sem leitura não há lacuna inventada; lido e incompleto, aponta.
assert.deepEqual(baoGaps({ hoursPublished: null, catalog: null }), []);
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
console.log("Bão Gestor: lacunas e pedidos repetidos só com dados já lidos.");

// Cadastro institucional incompleto vira um único apontamento; sem leitura, nada é afirmado.
assert.deepEqual(baoGaps({ hoursPublished: true, catalog: null, profile: null }), []);
assert.match(baoGaps({ hoursPublished: true, catalog: null, profile: ["Falta o CEP.", "Falta a descrição da loja."] })[0].detail, /Falta o CEP\. E mais 1 ponto\./);
