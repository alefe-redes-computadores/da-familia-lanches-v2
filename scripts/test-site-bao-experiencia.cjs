// Matriz de conversas realistas: cada fala precisa de uma resposta útil (dado concreto ou ação), não só de alguma resposta.
const assert = require("node:assert/strict");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const x = loadTs("src/lib/baoExperience.ts");
const service = loadTs("src/lib/baoService.ts");
const channelsLib = loadTs("src/lib/officialChannels.ts");
const profileLib = loadTs("src/lib/storeProfile.ts");
const payments = loadTs("src/lib/paymentFacts.ts");

const profile = profileLib.normalizeStoreProfile({ name: "Da Família Lanches", street: "Rua Um, 10", district: "Centro", city: "Patos de Minas", state: "MG", reference: "ao lado da praça", description: "Lanche de família desde sempre." });
const channels = channelsLib.normalizeOfficialChannels({ channels: { whatsapp: { url: "https://wa.me/5534911112222" }, instagram: { url: "https://www.instagram.com/loja_teste/" }, keeta: { temporarilyUnavailable: true, note: "voltamos amanhã" } } });
const facts = payments.normalizePaymentFacts({ facts: [{ category: "voucher", name: "Alelo", status: "refused" }], disabledMethods: [] });
const one = (text) => x.resolveBaoPrepay(text, facts) ?? x.resolveBaoInstitutional(text, profile, channels) ?? service.resolveBaoService(x.baoSpeech(text), { address: profileLib.storeAddressLine(profile) }, facts);
const ask = (text) => x.composeBaoAnswers(text, one);
const says = (text, ...patterns) => { const found = ask(text); assert.ok(found, "sem resposta: " + text); const all = [found.title, found.guidance, found.caution, found.copy?.value, found.box?.text, found.after, ...(found.links ?? []).map((l) => l.label + " " + l.href), ...(found.cards ?? []).map((c) => c.label + " " + c.hint + " " + c.href)].join(" "); for (const p of patterns) assert.match(all, p, text); return found; };

// Institucional: dado concreto + ação.
says("qual o zap de vcs?", /\(34\) 91111-2222/, /Abrir WhatsApp/);
says("passa o numero", /91111-2222/);
says("qual o instragam de vocês", /@loja_teste/, /instagram\.com/);
says("onde vcs ficam?", /Rua Um, 10/, /ao lado da praça/, /Abrir no mapa/);
says("qual o endereço da loja", /Copiar|Rua Um/);
says("vocês estão no ifood?", /iFood Consultar a loja na plataforma/, /Não consigo conferir/);
says("tem keeta?", /indisponível por enquanto \(voltamos amanhã\)/);
says("quem são vocês", /Lanche de família/);
assert.equal(x.resolveBaoInstitutional("meu pedido não chegou e ninguém responde no whatsapp", profile, channels), null, "problema não vira contato");
assert.equal(x.resolveBaoInstitutional("x salada de 99 reais", profile, channels), null);

// Pagamento antecipado: só o que existe.
const prepay = says("Escolhi cartão na entrega, mas não vou estar em casa. Posso pagar antes?", /Pix/, /Não tenho confirmação de pagamento por link/, /não altero o pedido/i);
assert.equal(prepay.also, "orders");
assert.doesNotMatch(x.resolveBaoPrepay("posso pagar antes?", { facts: [], deliveryTime: "", disabledMethods: ["pix"] }).box.text, /escolha Pix/);
assert.match(x.resolveBaoPrepay("tem link de pagamento?", payments.normalizePaymentFacts({ facts: [{ category: "modality", name: "Link de pagamento", status: "accepted" }] })).box.text, /Aceitamos Link de pagamento/);

assert.match(x.resolveBaoPrepay("posso pagar antes?", facts, { code: "AB12CD", payment: "Forma escolhida: Cartão." }).guidance, /pedido AB12CD: Forma escolhida: Cartão/);
says("aceita alelo?", /Não aceitamos Alelo/, /pagar com Pix, dinheiro ou cartão/);
const menu = [{ name: "X-Bacon", category: "l", price: 20, disponivel: false }, { name: "X-Salada", category: "l", price: 19, disponivel: true }, { name: "Coca", category: "b", price: 8 }];
assert.match(x.resolveBaoPaused("tem x-bacon hoje?", menu).guidance, /X-Salada \(R\$\s?19,00\)/);
assert.equal(x.resolveBaoPaused("tem x-salada?", menu), null);

// Canal novo criado no Admin: existe, muda de nome, pausa, desativa e some, sem publicar nada.
const make = (entry) => channelsLib.normalizeOfficialChannels({ channels: entry ? { "x-zapfood": entry } : {} });
const zap = { label: "ZapFood", kind: "platform", url: "https://zapfood.example/loja" };
const about = (entry, q = "vocês estão no zapfood?") => x.resolveBaoInstitutional(q, profile, make(entry));
assert.equal(about(zap).cards[0].href, "https://zapfood.example/loja");
assert.equal(about({ ...zap, label: "Zap Food Mais" }, "tem zap food mais?").cards[0].label, "Zap Food Mais");
assert.match(about({ ...zap, temporarilyUnavailable: true }).guidance, /indisponível por enquanto/);
assert.match(about({ ...zap, enabled: false }).guidance, /não estamos no ZapFood/);
assert.match(about(null).guidance, /Não tenho zapfood entre os canais/);
assert.equal(make({ ...zap, url: "javascript:alert(1)" }).find((c) => c.id === "x-zapfood").url, null);
const both2 = x.resolveBaoInstitutional("vocês têm iFood e Instagram?", profile, channels);
assert.deepEqual([...new Set(both2.cards.map((c) => c.label))].sort(), ["Instagram", "iFood"]);
// Cada natureza fala do que é: expediente só onde se faz pedido.
assert.match(both2.guidance, /Para pedir: iFood\. Não consigo conferir/);
assert.match(both2.guidance, /Instagram: novidades e promoções\./);
for (const kind of ["social", "communication", "support"]) {
  const reply = about({ ...zap, kind, purpose: "Cupons da semana." });
  assert.doesNotMatch(reply.guidance, /aberto|Para pedir/, kind);
  assert.match(reply.guidance, /ZapFood: cupons da semana\./, kind);
}
assert.match(about(zap).guidance, /Não consigo conferir daqui se está aberto/);
assert.equal(make({ label: "ZapFood", url: zap.url, kind: "outra" }).find((c) => c.id === "x-zapfood").kind, "communication", "natureza desconhecida não vira app de pedidos");
assert.equal(about({ ...zap, kind: "communication" }).cards[0].hint, "Avisos da loja");

assert.equal(ask("vocês aceitam alelo e onde fica a loja?").action, "none", "dúvidas resolvidas não chamam a equipe");

// Fala regional, abreviada, composta e longa.
says("vcs aceita alelo?", /Não aceitamos Alelo/);
const two = says("vocês aceitam alelo e onde vocês ficam?", /Não aceitamos Alelo/, /Rua Um, 10/);
assert.equal(two.title, "Sobre o que você perguntou");
says("aceita alelo? qual o zap de vcs?", /Alelo/, /91111-2222/);
says("oi boa noite, tudo bem com vocês por aí? queria saber uma coisinha antes de pedir hoje: qual é o instagram da loja?", /@loja_teste/);
says("meu lanche veio errado", /equipe/i);
says("cobraram duas vezes", /cobrança/i);
says("preciso cancelar", /Meus Pedidos/);
says("o entregador nao me achou", /Meus Pedidos|equipe/);

// A equipe recebe o contexto, sem enviar nada sozinha.
assert.equal(x.handoffText("Olá!", "veio faltando a coca", "AB12CD34"), "Olá! Pedido AB12CD34. Minha pergunta: “veio faltando a coca”");
console.log("Bão: matriz de conversas (institucional, pagamento, pós-venda, composta e regional) com resposta útil.");
