const assert = require("node:assert/strict");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const tone = loadTs("src/lib/baoTone.ts");
const knowledge = loadTs("src/lib/baoKnowledge.ts");
const orders = loadTs("src/lib/baoOrderStatus.ts");

// Nenhuma frase de tom carrega número, valor, horário ou promessa: o fato não muda com a voz.
for (const key of ["found", "foundGroup", "empty", "received", "preparing", "readyPickup", "readyDelivery", "onTheWay"])
  for (const [name] of tone.BAO_TONES) for (const seed of [0, 1]) {
    const phrase = tone.baoPhrase(key, { tone: name, vary: true }, seed);
    assert.ok(phrase && !/\d|R\$|grátis|desconto|minutos|confirmad[oa] o pagamento/i.test(phrase), `${key}/${name}: ${phrase}`);
  }
assert.equal(tone.baoPhrase("preparing", { tone: "natural", vary: false }, 7), "A cozinha já está preparando seu pedido.");
assert.equal(tone.baoStatusKey("Saiu para Entrega", true), null);

// Cadastro: o padrão não é gravado; valor desconhecido volta ao natural; a cópia pública leva só o tom.
assert.equal(knowledge.normalizeBaoKnowledge({ voice: { tone: "grosso" } }).voice, undefined);
const saved = knowledge.normalizeBaoKnowledge({ voice: { tone: "formal", vary: false, extra: "x" } });
assert.deepEqual(JSON.parse(JSON.stringify(saved.voice)), { tone: "formal", vary: false });
assert.equal(knowledge.publicBaoKnowledge(saved).voice.tone, "formal");

// Resposta real: a etapa e o pagamento vêm do pedido; só a redação muda.
const source = { loading: false, stale: false, error: "", orders: [{ id: "HML00000001", status: "Em Produção", metodoPagamento: "pix", itens: [] }] };
const question = orders.parseBaoOrderQuestion("como está meu pedido?");
const plain = orders.describeBaoOrders(question, source);
const formal = orders.describeBaoOrders(question, source, { tone: "formal", vary: false });
assert.match(plain.lines[0], /A cozinha já está preparando seu pedido\./);
assert.match(formal.lines[0], /Seu pedido está em preparação\./);
assert.equal(formal.card.payment.title, plain.card.payment.title);
console.log("Bão voz: tom configurável sem alterar fatos.");
