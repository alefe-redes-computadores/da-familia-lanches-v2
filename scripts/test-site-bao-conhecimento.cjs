const assert = require("node:assert/strict");
const fs = require("node:fs");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const k = loadTs("src/lib/baoKnowledge.ts");

const product = (id, name, extra = {}) => ({ id, name, category: "lanches", price: 20, description: "", disponivel: true, ...extra });
const products = [product("1", "X-Salada"), product("2", "Combo Bitela"), product("3", "Açaí 500", { disponivel: false })];
const empty = k.EMPTY_BAO_KNOWLEDGE;

// Só o administrador ensina; assunto com cadastro próprio nunca vira resposta solta.
const saved = k.normalizeBaoKnowledge({ aliases: [{ term: "Turbinado", target: "Combo Bitela" }, { term: "ab", target: "x" }], answers: [{ term: "estacionamento", answer: "Temos <b>vaga</b>." }, { term: "pix", answer: "Aceitamos" }, { term: "horario", answer: "Sempre aberto" }] });
assert.deepEqual(saved.aliases.map((a) => a.term), ["turbinado"]);
assert.deepEqual(saved.answers.map((a) => a.term), ["estacionamento"], "pagamento e horário ficam nos cadastros");
assert.doesNotMatch(saved.answers[0].answer, /[<>]/);
assert.equal(k.applyAliases("quero um turbinado", saved), "quero um combo bitela");
assert.equal(k.applyAliases("Quero AÇAÍ", saved), "Quero AÇAÍ", "sem apelido, nada muda");
assert.ok(k.findAnswer("tem estacionamento?", saved));
const off = { aliases: saved.aliases.map((a) => ({ ...a, active: false })), answers: saved.answers.map((a) => ({ ...a, active: false })) };
assert.equal(k.findAnswer("tem estacionamento?", off), null, "desligar revoga");
assert.equal(k.applyAliases("turbinado", off), "turbinado");

assert.equal(k.unknownPaymentTerm("vocês aceitam Alelo?", { facts: [], deliveryTime: "", disabledMethods: [] }), "alelo");
assert.equal(k.unknownPaymentTerm("vocês aceitam Alelo?", null), null, "sem leitura não há lacuna");

const signals = { days: 3, refusals: [], searches: [{ term: "pizza", count: 2 }, { term: "acai", count: 3 }, { term: "turbinado", count: 4 }, { term: "combos", count: 2 }, { term: "combo", count: 2 }], unanswered: [{ term: "alelo", count: 5 }, { term: "estacionamento", count: 3 }] };
const build = (knowledge, payments, list = products) => k.baoLearningItems({ gaps: [], signals, products: list, payments, hoursPublished: true, knowledge, ignored: ["pizza"] });
const items = build(empty, { facts: [], deliveryTime: "", disabledMethods: [] });
const by = (term) => items.find((item) => item.term === term);
assert.equal(items.filter((item) => /combo/.test(item.term)).length, 1, "plural não duplica registro");
assert.equal(items.find((item) => /combo/.test(item.term)).count, 4);
assert.deepEqual([by("alelo").category, by("alelo").status], ["pagamentos", "pendente"]);
assert.deepEqual([by("estacionamento").category, by("estacionamento").teach], ["loja", ["answer"]]);
assert.match(by("acai").problem, /pausado/, "indisponível é diferente de não vender");
assert.equal(by("pizza").status, "ignorado");
// Reavaliação: quando a fonte oficial muda, a mesma lacuna passa a respondida.
const after = build(saved, { facts: [{ id: "voucher:alelo", category: "voucher", name: "Alelo", status: "refused", note: "" }], deliveryTime: "", disabledMethods: [] });
for (const term of ["alelo", "estacionamento", "turbinado"]) assert.equal(after.find((item) => item.term === term).status, "respondido", term);
assert.match(after.find((item) => item.term === "alelo").problem, /Não aceitamos/);
assert.ok(build(empty, null, null).every((item) => item.status !== "respondido"), "sem fonte lida nada é dado como respondido");

assert.equal(k.baoCoverage({ hoursPublished: null, profileGaps: 0, payments: null, catalog: null }), null, "parcial nunca vira percentual");

// Gravação só do administrador; termos ignorados são privados e vencem com o mesmo prazo.
const route = fs.readFileSync("src/app/api/admin/bao-signals/route.ts", "utf8");
assert.match(route, /isAdminEmail\(claims\.email\)/);
assert.match(route, /store_private\/baoIgnored/);
assert.match(fs.readFileSync("firestore.rules", "utf8"), /match \/settings\/\{documentId\} \{ allow read: if true; allow write: if isAdmin\(\); \}/);
// Privacidade: a cópia pública não leva desligados, origem nem data; dado pessoal é recusado.
const full = k.normalizeBaoKnowledge({ aliases: [{ term: "turbinado", target: "Combo Bitela", origin: "demanda", at: "2026-12-23" }, { term: "velho", target: "Uai", active: false }], answers: [{ term: "estacionamento", answer: "Temos vaga na porta." }] });
const shown = k.publicBaoKnowledge(full);
assert.deepEqual(shown.aliases, [{ term: "turbinado", target: "Combo Bitela" }]);
assert.doesNotMatch(JSON.stringify(shown), /origin|demanda|2026|velho/);
for (const bad of ["ligue 34 99999-8888", "fulano@exemplo.com", "cpf 123.456.789-09"]) assert.equal(k.knowledgeHasPersonalData({ aliases: [], answers: [{ term: "x y z", answer: bad, active: true }] }), true, bad);
assert.equal(k.knowledgeHasPersonalData(full), false);
const knowledgeRoute = require("node:fs").readFileSync("src/app/api/admin/bao-knowledge/route.ts", "utf8");
assert.match(knowledgeRoute, /isAdminEmail/); assert.match(knowledgeRoute, /isAdminReader/);
assert.doesNotMatch(require("node:fs").readFileSync("src/components/admin/BaoGestorCard.tsx", "utf8"), /setDoc\(/, "o painel não grava direto no cadastro público");
console.log("Conhecimento do Bão: aprende com cadastro, reavalia, revoga e não inventa.");
