"use strict";
// CX23: pedidos falados sobre o combo mudam os lanches certos, pela mesma regra do cardápio.
const assert = require("node:assert/strict");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const { readComboSpeech } = loadTs("src/lib/comboSpeech.ts");
const unit = (n, name, id) => ({ unit: n, productId: id, name, removable: [{ id: "cebola", label: "Cebola" }, { id: "tomate", label: "Tomate" }] });
const five = [1, 2, 3, 4, 5].map((n) => unit(n, n <= 2 ? "Uai" : n <= 4 ? "Trem" : "Cadim", n <= 2 ? "uai" : n <= 4 ? "trem" : "cadim"));
const addons = [{ id: "b", name: "Bacon" }, { id: "o", name: "Ovo" }, { id: "h", name: "Hambúrguer 56g" }];
const empty = { ids: [], keys: [] };
const say = (text, start = empty, last) => readComboSpeech(text, five, addons, start, 30, last);
const keys = (result) => [...result.choice.keys].sort();

assert.deepEqual(keys(say("Bacon em dois dos cinco lanches")), ["1:+b", "2:+b"]);
assert.deepEqual(keys(say("Duas porções de bacon no segundo lanche")), ["2:+b", "2:+b"]);
assert.deepEqual(keys(say("Sem cebola no terceiro")), ["3:cebola"]);
assert.deepEqual(keys(say("Coloca ovo em todos")), [1, 2, 3, 4, 5].map((n) => `${n}:+o`));
assert.deepEqual(keys(say("bacon só nos Trem")), ["3:+b", "4:+b"]);
assert.deepEqual(keys(say("2 hambúrgueres no último")), ["5:+h", "5:+h"]);
const all = say("coloca bacon em todos");
const others = say("sem tomate no primeiro e deixa os outros normais", all.choice);
assert.deepEqual(keys(others), ["1:+b", "1:tomate"]);
assert.equal(others.choice.ids.length, 1, "porção tirada deixa de ser cobrada");
const last = say("tira o bacon daquele último", all.choice, [5]);
assert.deepEqual(keys(last), ["1:+b", "2:+b", "3:+b", "4:+b"]);
assert.equal(last.choice.ids.length, 4);
// Sem lanche, sem item ou além do limite: pergunta, não adivinha.
for (const text of ["coloca bacon", "capricha no molho especial"]) { const r = say(text); assert.equal(r.choice.keys.length, 0); assert.ok(r.problems.length, text); }
assert.equal(readComboSpeech("bacon em todos", five, addons, empty, 3).choice.keys.length, 0);
// "Sem cebola" é da receita mesmo com adicional de cebola; tirar o que ninguém leva é dito, não fingido.
const onion = [...addons, { id: "c", name: "Cebola caramelizada" }];
assert.deepEqual(readComboSpeech("sem cebola no terceiro", five, onion, empty, 30).choice.keys, ["3:cebola"]);
const two = say("bacon em dois lanches");
assert.deepEqual(keys(say("tira o bacon daquele último", two.choice, [3])), ["1:+b"]);
const none = say("tira o bacon do quinto", two.choice);
assert.equal(none.done.length, 0);
assert.match(none.problems[0], /não leva bacon/);
const plainUnits = five.map((u) => ({ ...u, removable: [] }));
const fixed = readComboSpeech("sem bacon no segundo", plainUnits, addons, empty, 30);
assert.equal(fixed.done.length, 0);
assert.match(fixed.problems[0], /não lista bacon como retirada/);
console.log("OK pedidos falados no combo (CX23)");

// Jeito de falar não derruba a busca (Bão Gestor e cardápio usam a mesma leitura).
{
  const { rankCatalogProducts } = loadTs("src/lib/catalogSearch.ts");
  const products = loadTs("src/data/products.ts").products;
  for (const [said, name] of [["tem uai?", "Uai"], ["qro um trem", "Trem"], ["me ve um uai ai", "Uai"], ["quero o peleija", "Peleja"]])
    assert.ok(rankCatalogProducts(products, said).some((product) => product.name.includes(name)), said);
  assert.equal(rankCatalogProducts(products, "pizza de domingo").length, 0);
  console.log("OK fala informal na busca");
}

// Conversa informal com o Bão: chamamento, gíria de dinheiro, meia porção, referência ao que está na tela.
{
  const { normalizeBaoSpeech, parseBaoFollowUp } = loadTs("src/lib/baoFollowUp.ts");
  const { classifyBaoService } = loadTs("src/lib/baoService.ts");
  assert.equal(normalizeBaoSpeech("eae, tem uai?"), "tem uai?");
  assert.equal(normalizeBaoSpeech("até 80 conto"), "até 80 reais");
  assert.equal(normalizeBaoSpeech("qnt é o frete"), "quanto é o frete");
  assert.equal(normalizeBaoSpeech("sem salada"), "sem alface e sem tomate");
  assert.equal(normalizeBaoSpeech("mano qro um trem c/ cheddar"), "quero um trem com cheddar");
  assert.equal(normalizeBaoSpeech("oi"), "oi");
  for (const [said, kind] of [["quero metade do bacon", "half_portion"], ["da pra fazer meio a meio?", "half_portion"], ["vocês entrega no centro?", "delivery_fee"], ["quanto é o frete", "delivery_fee"], ["da pra pagar no cartao?", "payment"], ["tem pix?", "payment"], ["posso pagar na entrega?", "pay_on_delivery"]])
    assert.equal(classifyBaoService(said), kind, said);
  assert.equal(parseBaoFollowUp("qual é mais em conta desses dois").type, "cheapest");
  assert.deepEqual(parseBaoFollowUp("sem cebola nele"), { type: "without", term: "cebola" });
  assert.equal(parseBaoFollowUp("bota na sacola").ask, "take");
  assert.equal(parseBaoFollowUp("to com uma fome danada").type, "lost");
  console.log("OK conversa informal");
}
