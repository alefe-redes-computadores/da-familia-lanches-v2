const assert = require("node:assert/strict");
const fs = require("node:fs");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const s = loadTs("src/lib/baoSignals.ts");
const g = loadTs("src/lib/baoGestor.ts");

// Nada com cara de dado pessoal é guardado.
assert.equal(s.signalTerm("Açaí"), "acai");
for (const value of ["34 99999-0000", "joao@x.invalid", "rua das flores 12", "meu nome é maria da silva", "rua das flores", "meu zap", "bairro centro", "ab", ""]) assert.equal(s.signalTerm(value), "", value);
const summary = s.summarizeSignals([{ search: { acai: 2, maria: 1 }, refusal: { PRICE_CHANGED: 1, XPTO: 9 } }, { search: { acai: 1 } }]);
assert.deepEqual(summary.searches, [{ term: "acai", count: 3 }], "visto uma vez só não aparece");
assert.deepEqual(summary.refusals.map((item) => item.code), ["PRICE_CHANGED"]);
assert.equal(s.refusalKey("COUPON_EXPIRED"), "COUPON_INVALID");
assert.equal(g.baoManagerFinding([], { unavailable: 0 }, { refusals: [], searches: [{ term: "acai", count: 3 }] }).title, "Procuraram e não acharam");
assert.equal(g.baoManagerFinding([], { unavailable: 0 }, null), null);
const order = { itens: [{ name: "X-Tudo" }, { name: "Fanta 1L" }, { name: "Combo Uai" }] };
assert.deepEqual(g.baoPairs([order, order, order]), [{ names: ["Fanta 1L", "X-Tudo"], orders: 3 }]);
assert.deepEqual(g.baoPairs([order, order]), [], "coincidência não é oportunidade");

// Coleção sem regra própria: navegador não lê nem grava.
for (const file of ["firestore.rules", "firestore.hml.rules"]) assert.doesNotMatch(fs.readFileSync(file, "utf8"), /bao_signals/);
assert.match(fs.readFileSync("src/app/api/admin/bao-signals/route.ts", "utf8"), /isAdminReader/);
assert.match(fs.readFileSync("src/app/privacidade/page.tsx", "utf8"), /apagadas depois de 14 dias/);
// Não se promete anonimato que o código não garante; o descarte existe de verdade.
assert.doesNotMatch(fs.readFileSync("src/app/privacidade/page.tsx", "utf8"), /sem identificar ninguém|anônim/i);
assert.equal(s.SIGNAL_RETENTION_DAYS, 14);
assert.match(fs.readFileSync("src/lib/server/baoSignals.ts", "utf8"), /batch\.delete/);
console.log("Bão Gestor: sinais minimizados com descarte, recusas, itens que saem juntos.");
