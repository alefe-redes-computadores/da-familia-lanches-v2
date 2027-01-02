const assert = require("node:assert/strict");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const f = loadTs("src/lib/baoFeedback.ts");
const s = loadTs("src/lib/baoSignals.ts");
const names = ["Uai", "Apruma", "Combo Casal Tradicional"];
const is = (text) => f.classifyBaoFeedback(text, names);
assert.deepEqual({ ...is("o Apruma estava maravilhoso!") }, { kind: "elogio", subject: "apruma" });
assert.equal(is("vocês podiam ter um combo para três pessoas").kind, "sugestao");
assert.equal(is("meu pedido demorou muito").kind, "reclamacao");
assert.equal(is("não gostei, chegou frio").kind, "reclamacao");
for (const said of ["quero um lanche muito bom", "tem algo muito bom?", "poderia me dizer o horário", "lanche sem cebola", "qual é o mais barato?", "quanto demora a entrega?", "ótimo, quero 2 lanches"])
  assert.equal(is(said), null, said);
// Guarda-se só tipo e item: nunca a frase.
const key = f.feedbackKey(is("meu nome é João e o Uai veio errado"));
assert.equal(key, "reclamacao:uai");
assert.ok(f.FEEDBACK_KEY.test(key) && f.FEEDBACK_KEY.test(f.feedbackKey(is("adorei"))));
assert.ok(!f.FEEDBACK_KEY.test("elogio:joao@x.com"));
const summary = s.summarizeSignals([{ day: "2026-12-25", feedback: { "elogio:apruma": 2, "lixo": 9 } }]);
assert.deepEqual(JSON.parse(JSON.stringify(summary.feedback)), [{ kind: "elogio", subject: "apruma", count: 2 }]);
console.log("Bão escuta: elogio, sugestão e reclamação sem guardar a frase.");
