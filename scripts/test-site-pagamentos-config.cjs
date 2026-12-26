require("./lib/feature-source.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const p = loadTs("src/lib/paymentFacts.ts");
const { resolveBaoService } = loadTs("src/lib/baoService.ts");
const ask = (text, facts) => resolveBaoService(text, undefined, facts)?.guidance ?? "";

const empty = p.normalizePaymentFacts(null);
assert.deepEqual(p.enabledMethods(empty), ["pix", "cartao", "dinheiro"], "sem decisão registrada, os três valem");
assert.match(ask("aceita visa?", empty), /não está publicada|confirme/i);
assert.doesNotMatch(ask("aceita visa?", empty), /Não aceitamos/, "não informado nunca vira recusado");

const facts = p.normalizePaymentFacts({ facts: [
  { category: "brand", name: "Visa", status: "accepted" }, { category: "brand", name: "Elo", status: "refused" },
  { category: "voucher", name: "Sodexo", status: "disabled" }, { category: "voucher", name: "Alelo", status: "accepted", note: "Só na retirada" },
  { category: "brand", name: "visa", status: "refused" }, { category: "x", name: "ruim", status: "accepted" },
] });
assert.equal(facts.facts.length, 4, "repetido e inválido ficam de fora");
assert.match(ask("vocês aceitam visa?", facts), /Aceitamos Visa/);
assert.match(ask("aceita elo?", facts), /Não aceitamos Elo/);
assert.match(ask("aceita alelo?", facts), /Aceitamos Alelo\. Só na retirada\./);
assert.doesNotMatch(ask("aceita sodexo?", facts), /(Aceitamos|Não aceitamos) Sodexo/, "desativado é o mesmo que não informado");
assert.match(ask("aceita mastercard?", facts), /não tenho informação/);
assert.match(ask("aceita visa e vale?", facts), /Aceitamos Visa.*Alelo/);
// Sem leitura confirmada, não afirma nem nega.
assert.match(ask("aceita visa?", null), /Não consegui conferir/);
// O fato muda e a resposta muda, sem novo código.
const changed = p.normalizePaymentFacts({ facts: [{ category: "brand", name: "Visa", status: "refused" }] });
assert.match(ask("vocês aceitam visa?", changed), /Não aceitamos Visa/);

const noCash = p.normalizePaymentFacts({ disabledMethods: ["dinheiro"] });
assert.deepEqual(p.enabledMethods(noCash), ["pix", "cartao"]);
for (const question of ["como posso pagar?", "tem troco para 100?", "posso pagar na entrega?", "estou sem cartão"]) assert.doesNotMatch(ask(question, noCash), /Pix, dinheiro|em dinheiro ou|Pix ou dinheiro/, question);
assert.match(ask("tem troco para 100?", noCash), /não aceita dinheiro/);
assert.equal(p.normalizePaymentFacts({ disabledMethods: ["pix", "cartao", "dinheiro"] }).disabledMethods.length, 0);

const read = (file) => fs.readFileSync(file, "utf8");
assert.match(read("src/app/api/orders/route.ts"), /disabledMethods\.includes[\s\S]{0,80}PAYMENT_DISABLED/, "o servidor recusa o meio desligado");
assert.match(read("src/components/layout/DFLAssistOffers.tsx"), /const helpFor = \(turn: Turn\) => \{ const answer = liveHelp\(turn\);[\s\S]*const answer = helpFor\(turn\);/, "conversa recuperada relê as autoridades");
const { baoGaps } = loadTs("src/lib/baoGestor.ts");
const gaps = (cardOff) => baoGaps({ hoursPublished: true, catalog: null, payments: { brands: 1, vouchers: 1, cardOff, acceptedCards: 1 } }).map((gap) => gap.key);
assert.deepEqual(gaps(true), ["contradicao"]);
assert.deepEqual(gaps(false), []);
const route = read("src/app/api/public/store/route.ts");
assert.doesNotMatch(route, /testAllowedEmails|\.\.\.settings|data\(\) \}/, "a leitura pública usa lista fechada de campos");
assert.match(route, /no-store/);
console.log("Pagamentos: cadastro dinâmico; não informado, recusado e desativado continuam distintos.");
