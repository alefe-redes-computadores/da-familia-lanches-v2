"use strict";
// Bão — perguntas de compra e pós-venda (parecer independente de 23/12): respondem como atendimento, nunca como busca no cardápio.
const assert=require("node:assert/strict");
const {loadTs}=require("./lib/ts-module-loader.cjs");
const s=loadTs("src/lib/baoService.ts"),c=loadTs("src/lib/baoConversation.ts"),m=loadTs("src/lib/baoSessionStorage.ts");
const kinds={
 "vocês aceitam visa vale?":"voucher","não tenho cartão físico":"no_card","dá pra pagar por aproximação?":"no_card","aceita cartão?":"payment",
 "quanto é a entrega? tem frete?":"delivery_fee","já fiz o pix":"pix_done","não estou recebendo mensagens":"no_messages",
 "quero fazer uma reclamação, veio frio":"complaint","adorei o lanche! sugiro colocar mais molho":"feedback","me cobraram errado":"charge_issue",
 "quero cancelar meu pedido":"cancel","preciso mudar o endereço":"change_order","o entregador não achou minha casa":"delivery_issue",
 "vocês fazem encomenda pra festa?":"catering","e aí, como funciona?":"how_it_works",
};
for(const [q,kind] of Object.entries(kinds)){assert.equal(s.classifyBaoService(q),kind,q);assert(s.resolveBaoService(q).guidance.length>20,q);}
// pedidos de comida continuam sendo busca
for(const q of ["quero um x-salada sem cebola","tem bacon no uai?","quero 2 combos","uai x trem","molho verde","com bacon","refrigerante","hamburguer sem cebola","pizza","lanche para 4 pessoas até 60 reais"])assert.equal(s.classifyBaoService(q),null,q);
// duas perguntas, duas respostas; e nada inventado sobre o que não está publicado
const both=s.resolveBaoService("vocês aceitam visa e vale?");
assert.match(both.guidance,/bandeiras/);assert.match(both.guidance,/vale-refeição/);assert.match(both.guidance,/confirme/);
for(const q of Object.keys(kinds)){const a=s.resolveBaoService(q);const text=[a.title,a.guidance,a.caution].join(" ");
 assert(!/filtro|candidat|eleg[ií]ve|crit[eé]rio|cat[aá]logo confirmado/i.test(text),"sem linguagem interna: "+q);
 assert(!/vamos estornar|estorno feito|reembolso garantido|pagamento confirmado!/i.test(text),"sem promessa: "+q);}
assert.match(s.resolveBaoService("já fiz o pix").caution,/Não faça outro Pix/);
assert.match(s.baoUnknownAnswer("pizza").title,/não achei “pizza”/);
assert(!/pizza/.test(s.baoUnknownAnswer(null).title));
// bebida sozinha é pedido de bebida; "com refrigerante" é acompanhamento
assert.equal(c.mergeBaoTurn(c.EMPTY_BAO_CONTEXT,"tem refrigerante?").drinksOnly,true);
assert.equal(c.mergeBaoTurn(c.EMPTY_BAO_CONTEXT,"lanche com refrigerante").drinksOnly,undefined);
assert.equal(c.mergeBaoTurn(c.EMPTY_BAO_CONTEXT,"lanche com refrigerante").withDrink,true);
// comparação: mantém os nomes, sem tratar "X-" como separador
assert.deepEqual(c.parseBaoCompareQuestion("qual a diferença do Uai pro Trem, mantendo sem cebola"),["uai","trem"]);
assert.equal(c.parseBaoCompareQuestion("cadê aquele lanche que eu gostava, o X-Tudão?"),null);
// conversa guardada: só para o mesmo dono (ou visitante que entrou), por tempo limitado
const turn={id:1,kind:"ask",text:"combos",ctx:c.EMPTY_BAO_CONTEXT,voice:""};
const raw=m.serializeBaoSession({turns:[turn],ordersAsked:true,bagMark:{a:1}},"u1",1000);
assert.deepEqual(Object.keys(m.restoreBaoSession(raw,"u1",2000)).sort(),["ordersAsked","turns"]);
assert.equal(m.restoreBaoSession(raw,"u2",2000),null,"outra conta não vê");
assert.equal(m.restoreBaoSession(raw,"guest",2000),null,"depois de sair, nada volta");
assert.equal(m.restoreBaoSession(raw,"u1",1000+(m.BAO_SESSION_MINUTES+1)*60000),null,"expira");
assert(m.restoreBaoSession(m.serializeBaoSession({turns:[turn]},"guest",1000),"u1",2000),"visitante que entra continua");
assert.equal(m.restoreBaoSession("{lixo","u1",2000),null);
assert.equal(m.serializeBaoSession({turns:[]},"u1",1),null);
console.log("Bão atendimento: intenções, honestidade, bebidas, comparação e conversa guardada.");
