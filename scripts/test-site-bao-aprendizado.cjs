"use strict";
// Bão: aprendizado contínuo, maturidade e priorização (MASTER-BA01–BA08 e BG01–BG03).
const assert = require("node:assert/strict");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const learn = loadTs("src/lib/baoLearning.ts"), signals = loadTs("src/lib/baoSignals.ts"), knowledge = loadTs("src/lib/baoKnowledge.ts"), products = loadTs("src/data/products.ts").products;

// Abreviação sem vogais com um único destino: pode aprender sozinho. Assunto com cadastro próprio: nunca.
const bcn = learn.interpretTerm("bcn", products);
assert.equal(bcn?.target, "bacon"); assert.equal(bcn.auto, true);
for (const said of ["pix", "vale refeicao", "horario", "taxa"]) assert.equal(learn.interpretTerm(said, products), null, said);
assert.equal(learn.interpretTerm("bacon", products), null, "o que já é achado não precisa de interpretação");
const base = { id: "t", category: "demanda", title: "", problem: "", need: "", subject: "", teach: ["alias"], source: "busca" };
const items = [{ ...base, term: "bcn", count: 3, status: "pendente" }, { ...base, term: "zzz", count: 9, status: "pendente" }];
assert.deepEqual(learn.autoLearnable(items, products, { aliases: [], answers: [] }), [{ term: "bcn", target: "bacon" }]);
assert.deepEqual(learn.autoLearnable([{ ...items[0], count: 2 }], products, { aliases: [], answers: [] }), [], "vista poucas vezes: só sugere");
assert.deepEqual(learn.autoLearnable(items, products, { aliases: [{ term: "bcn", target: "x", active: false }], answers: [] }), [], "desligado pelo gestor não volta sozinho");

// Pergunta única: aparece quando fala de algo que a loja conhece; engano ou dado solto não.
assert.equal(learn.relevantSingle("bacon", products), true);
assert.equal(learn.relevantSingle("aceita vale", products), true);
assert.equal(learn.relevantSingle("fulano de tal", products), false);

// Maturidade: contagens separadas, "x de y" em amostra pequena, sem tendência sem base; sem dados não é zero.
assert.equal(learn.baoMaturity(null, 0), null);
assert.equal(learn.baoMaturity(undefined, 0), null);
const quality = { answered: 3, unknown: 1, helped: 0, not_helped: 0, handoff: 0 };
const rows = learn.baoMaturity({ quality, qualityRecent: quality }, 2);
assert(rows.every((row) => row.trend === null), "amostra pequena não vira tendência");
assert(rows.some((row) => / de /.test(row.value ?? "")), "amostra pequena aparece como x de y");

// Efeito de um ensinamento: falha repetida ou produto fora do cardápio pede revisão.
const lesson = { term: "x tudao", type: "alias", value: "Uai", active: true };
assert.equal(learn.lessonEffect(lesson, { learned: { "x tudao": { ok: 5, miss: 1 } } }, products).review, null);
assert.match(learn.lessonEffect(lesson, { learned: { "x tudao": { ok: 0, miss: 3 } } }, products).review, /sem resolver/);
assert.match(learn.lessonEffect({ ...lesson, value: "produto que saiu" }, {}, products).review, /não está disponível/);

// O mesmo pedido escrito junto ou separado é uma oportunidade só, com as variações à vista.
const summary = signals.summarizeSignals([{ day: "2026-12-23", search: { "x tudao": 4, "xtudao": 2, "zzqq": 1 } }], "2026-12-18");
const found = knowledge.baoLearningItems({ signals: summary, gaps: [], products, payments: null, hoursPublished: null, ignored: [], knowledge: { aliases: [], answers: [] } }).filter((item) => item.term);
const tudao = found.filter((item) => /x ?tudao/.test(item.term));
assert.equal(tudao.length, 1); assert.equal(tudao[0].count, 6); assert.deepEqual(tudao[0].variants, ["xtudao"]);
assert(!found.some((item) => item.term === "zzqq"), "texto solto visto uma vez não vira oportunidade");
console.log("Bão aprendizado: interpretação, autoaprendizado seguro, maturidade, efeito e agrupamento.");
