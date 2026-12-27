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
assert.equal(m.restoreBaoSession(raw,"u1",1000+(m.BAO_ACCOUNT_MINUTES+1)*60000),null,"expira");
assert(m.restoreBaoSession(raw,"u1",1000+(m.BAO_GUEST_MINUTES+60)*60000),"conta guarda por 24 h");
assert.equal(m.restoreBaoSession(m.serializeBaoSession({turns:[turn]},"guest",1000),"guest",1000+(m.BAO_GUEST_MINUTES+1)*60000),null,"visitante expira em 2 h");
const sensitive=m.serializeBaoSession({turns:[{...turn,text:"meu número é (34) 9 9999-8888 e joao@exemplo.com, cpf 123.456.789-09"}]},"u1",1000);
assert(!/9999|exemplo\.com|456\.789/.test(sensitive),"dado pessoal digitado não fica no aparelho");
assert(m.serializeBaoSession({turns:[{...turn,text:"lanche até 30 reais para 4 pessoas"}]},"u1",1).includes("até 30 reais para 4"));
// sacola por conta
const own=loadTs("src/lib/cartOwnership.ts"),mem=new Map(),area={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)};
const item={cartId:"uai||",quantity:2,price:15};
assert.equal(own.parkCart("u1",[item],1000,area),true);
assert.deepEqual(own.takeParkedCart("u2",2000,area),[],"outra conta não recebe a sacola");
assert.deepEqual(own.takeParkedCart("u1",2000,area),[item]);
assert.deepEqual(own.takeParkedCart("u1",2000,area),[],"devolvida uma vez");
own.parkCart("u1",[item],1000,area);assert.deepEqual(own.takeParkedCart("u1",1000+(own.CART_PARK_HOURS+1)*3600000,area),[],"vencida não volta");
assert(m.restoreBaoSession(m.serializeBaoSession({turns:[turn]},"guest",1000),"u1",2000),"visitante que entra continua");
assert.equal(m.restoreBaoSession("{lixo","u1",2000),null);
assert.equal(m.serializeBaoSession({turns:[]},"u1",1),null);
// Minimização: endereço, nome e chave digitados não ficam no aparelho; o endereço da loja nas respostas fica.
const private1=m.serializeBaoSession({turns:[{...turn,text:"meu nome é Maria Souza, moro na Rua das Flores, 120 e a chave é 1b4e28ba-2fa1-11d2-883f-0016d3cca427"}]},"u1",1000);
assert(!/Maria|Flores|1b4e28ba/.test(private1),"dados pessoais fora do aparelho");
// Continuidade natural: abreviação, correção e referência não apagam o que já foi dito nem viram ingrediente.
{
  const c=loadTs("src/lib/baoConversation.ts"),f=loadTs("src/lib/baoFollowUp.ts");
  const said=(prev,text)=>c.mergeBaoTurnWithKind(prev,f.normalizeBaoSpeech(text));
  let ctx={...c.EMPTY_BAO_CONTEXT,people:3,budget:60,excluded:["cebola"],withDrink:true};
  const fixed=said(ctx,"na vdd somos 5").ctx;
  assert.deepEqual([fixed.people,fixed.budget,fixed.excluded,fixed.withDrink,fixed.terms],[5,60,["cebola"],true,[]],"correção mantém o resto");
  assert.deepEqual(said(ctx,"muda pra 2 pessoas").ctx.terms,[]);assert.equal(said(ctx,"muda pra 2 pessoas").ctx.people,2);
  assert.deepEqual(said(ctx,"pode ser com bacon").ctx.terms,["bacon"]);assert.equal(said(ctx,"pode ser com bacon").ctx.budget,60);
  assert.equal(said(ctx,"quero outra coisa pra comer").ctx.people,3);assert.equal(said(ctx,"começar de novo").ctx.people,null);
  assert.equal(f.parseBaoFollowUp("quanto é").ask,"price");
  assert.equal(f.parseBaoFollowUp("esse tem bacon?").term,"bacon");
  assert.equal(f.parseBaoFollowUp("tira o limite").type,"dropBudget");
  assert.equal(f.parseBaoFollowUp("o mais caro").type,"expensive");
  assert.equal(f.parseBaoFollowUp("sim").type,"yes");assert.equal(f.parseBaoFollowUp("nao").type,"no");
  assert.equal(f.parseBaoFollowUp("to com fome").type,"lost");assert.equal(f.parseBaoFollowUp(f.normalizeBaoSpeech("n sei oq pedir")).type,"lost");
  assert.equal(f.parseBaoFollowUp("lanche com bacon"),null);
  assert.equal(f.parseBaoPick("quero o Uai"),"uai");assert.equal(f.parseBaoPick("quero 2 uai"),null);
  assert.match(f.normalizeBaoSpeech("lanxe de franco"),/^lanche/);
}
// CX25/CX29: usos, descontos e participantes saem só dos pedidos informados; cancelado não conta.
{
  const insights=loadTs("src/lib/adminInsights.ts"),now=Date.parse("2026-12-24T12:00:00Z");
  const orders=[{id:"1",status:"Finalizado",cupom:"bemvindo10",desconto:4,userId:"a",createdAt:now},{id:"2",status:"Cancelado",cupom:"BEMVINDO10",desconto:4,userId:"b",createdAt:now},{id:"3",status:"Finalizado",rewardId:"r",cupom:"F5",desconto:10,userId:"a",createdAt:now}];
  const usage=insights.couponUsageSummary(orders,now);
  assert.deepEqual(usage.byCode.get("BEMVINDO10"),{uses:1,discount:4});assert.equal(usage.byCode.has("F5"),false);assert.equal(usage.monthUses,1);
  assert.deepEqual(insights.loyaltyNumbers(orders),{participants:1,redeemed:1,granted:10});
}
// Fala curta: desistir de ingrediente, achar caro e perguntar como personalizar.
{
  const follow=loadTs("src/lib/baoFollowUp.ts");
  assert.equal(follow.normalizeBaoSpeech("quero tirar o tomate"),"sem tomate");
  assert.equal(follow.normalizeBaoSpeech("muito caro"),"mais barato");
  assert.equal(follow.normalizeBaoSpeech("tira o limite"),"tira o limite");
  assert.equal(follow.normalizeBaoSpeech("Dá pra tirar a cebola do Lanche Bacon?"),"Dá pra tirar a cebola do Lanche Bacon?");
  assert.equal(loadTs("src/lib/dflAssistGuidance.ts").resolveDFLAssistHelp("como faço pra personalizar").title,"Para personalizar");
}
// Autoridade dinâmica: mudar o cadastro muda a resposta, sem editar a Central; sem leitura, nada é presumido.
{
  const service=loadTs("src/lib/baoService.ts"),pf=loadTs("src/lib/paymentFacts.ts"),kn=loadTs("src/lib/baoKnowledge.ts");
  const ok=pf.normalizePaymentFacts({}),noPix=pf.normalizePaymentFacts({disabledMethods:["pix"]});
  assert.match(service.resolveBaoService("quais formas de pagamento?",undefined,ok).guidance,/Pix/);
  assert.doesNotMatch(service.resolveBaoService("quais formas de pagamento?",undefined,noPix).guidance,/com Pix/);
  for(const question of ["quais formas de pagamento?","posso pagar na entrega?","aceita visa?","tenho troco?"]) assert.doesNotMatch(service.resolveBaoService(question,undefined,null).guidance,/Pix, dinheiro ou cartão|em dinheiro ou cartão/,question);
  assert.match(service.resolveBaoService("vocês entregam?",{address:"",pickupOnly:true},ok).guidance,/só para retirada/);
  assert.equal(service.baoOfficialFirst("aceita pix?",{address:false,deliveryTime:false}),true);
  assert.equal(service.baoOfficialFirst("fazem encomenda para festa?",{address:false,deliveryTime:false}),false);
  const rule={active:true,title:"Fidelidade Da Família",everyOrders:5,discountType:"fixed",discountValue:10,minOrder:0,expiresDays:30};
  assert.match(service.resolveBaoLoyalty("como funciona a fidelidade?",rule).guidance,/A cada 5 pedidos/);
  assert.match(service.resolveBaoLoyalty("tem fidelidade?",{...rule,everyOrders:8}).guidance,/A cada 8 pedidos/);
  assert.match(service.resolveBaoLoyalty("tem fidelidade?",{...rule,active:false}).guidance,/não há programa/);
  assert.match(service.resolveBaoLoyalty("tem fidelidade?",null).guidance,/Não consegui conferir/);
  assert.deepEqual(kn.normalizeBaoKnowledge({answers:[{term:"trem",answer:"O Trem sai por R$ 9,00"},{term:"bitela",answer:"A Bitela acabou"},{term:"estacionamento",answer:"Tem vaga na frente da loja."}]}).answers.map(a=>a.term),["estacionamento"]);
}
// Gestor: assunto, evidência e ação, sem chamar de venda perdida.
{
  const signals=loadTs("src/lib/baoSignals.ts"),gestor=loadTs("src/lib/baoGestor.ts");
  const summary=signals.summarizeSignals([{day:"2026-12-10",topic:{ingredients_asked:11,ingredients_unknown:11},party:{p4:2}},{day:"2026-12-23",topic:{ingredients_asked:5,ingredients_unknown:4,payment_asked:12,payment_ordered:7,payment_unknown:2},party:{p4:16}}],"2026-12-17");
  const cards=gestor.baoEvidence(summary,[2,5]);
  assert.deepEqual(cards.map(c=>c.id),["party:4","better:ingredients","barrier:ingredients"],"no máximo três, pela maior necessidade");
  assert.equal(cards[0].figure,"18");assert.equal(cards[1].figure,"−64%");
  assert.match(cards[2].text,/não quer dizer venda perdida/);
  assert.deepEqual(gestor.baoEvidence(summary,[4]).map(c=>c.id),["better:ingredients","barrier:ingredients","barrier:payment"]);
  assert.deepEqual(gestor.baoEvidence(null,[4]),[]);
  assert.equal(signals.baoTopicOf("aceita vale refeição?"),"payment");
  assert.ok(signals.TOPIC_KEY.test("delivery_ordered"));assert.ok(!signals.PARTY_KEY.test("p99"));
}
// Continuidade: rascunho e posição de leitura voltam; rascunho com dado pessoal não é gravado.
const kept=m.restoreBaoSession(m.serializeBaoSession({turns:[],draft:"quero sem cebola",scroll:{top:40,count:0}},"u1",1000),"u1",2000);
assert.equal(kept.draft,"quero sem cebola","rascunho sem mensagens");
assert.equal(m.restoreBaoSession(m.serializeBaoSession({turns:[turn],draft:"quero sem cebola",scroll:{top:40,count:1}},"u1",1000),"u1",2000).scroll.top,40,"posição de leitura");
assert.equal(m.serializeBaoSession({turns:[],draft:"meu número é 34999998888"},"u1",1),null,"rascunho com telefone fica só na página");
assert.equal(m.restoreBaoSession(m.serializeBaoSession({turns:[turn],draft:"oi"},"u1",1000),"u2",2000),null,"outra conta não recebe o rascunho");
// Comparação com nome que não é item: explica, mostra parecidos, guarda a restrição e não vaza palavra da pergunta.
{
  const conv = loadTs("src/lib/baoConversation.ts");
  const asked = conv.parseBaoCompareQuestion("qual a diferença entre x salada e x bacon sem cebola?");
  assert.deepEqual(asked, ["x salada", "x bacon"]);
  const answer = conv.baoCompareUnknown(asked, [[{ id: "a", name: "Uai" }, { id: "b", name: "Trem" }], [{ id: "b", name: "Trem" }]], ["cebola"]);
  assert.match(answer.text, /“x salada”.*nomes como aparecem.*Anotei: sem cebola\./);
  assert.deepEqual(answer.rows.map((row) => row.id), ["a", "b"]);
  const ctx = conv.mergeBaoTurn(conv.EMPTY_BAO_CONTEXT, "qual a diferença entre x salada e x bacon sem cebola?");
  assert.ok(!ctx.terms.some((word) => /diferenca|entre|compar/.test(word)), ctx.terms.join());
}
console.log("Bão atendimento: intenções, honestidade, bebidas, comparação e conversa guardada.");
// Busca da vitrine: jeito de falar que não está no cadastro (parecer de 23/12)
const cs=loadTs("src/lib/catalogSearch.ts"),prods=loadTs("src/data/products.ts").products;
const names=q=>cs.rankCatalogProducts(prods,q).map(p=>p.name);
assert(names("refrigerante").length>=5&&cs.rankCatalogProducts(prods,"refri").every(p=>p.category==="bebidas"));
assert(names("x salda").includes("Uai")&&names("x-salada").includes("Uai"),"x-salada acha lanche com alface e tomate");
assert(cs.rankCatalogProducts(prods,"cachorro quente").every(p=>p.category!=="tradicionais"&&p.category!=="artesanais"),"cachorro-quente não traz hambúrguer");
assert(names("lanche com bacon").includes("Uai"));
for(const q of ["pizza","natal","cupom","lanche com abacaxi"])assert.equal(names(q).length,0,q+": não inventa resultado");
assert.match(cs.searchNotAProduct("cupom"),/finalizar/);assert.equal(cs.searchNotAProduct("pizza"),null);

// Parecer unificado do Muse (23/12/2026): preço, tempo de entrega, troco e pagamento na entrega.
{
  const assert2 = require("node:assert/strict");
  const { loadTs: load } = require("./lib/ts-module-loader.cjs");
  const conv = load("src/lib/baoConversation.ts"), service = load("src/lib/baoService.ts"), help = load("src/lib/one/businessHelp.ts");
  for (const [said, subject] of [["quanto custa o bão?", "bao"], ["Qual o preço do Trem?", "trem"], ["o uai quanto custa", "uai"], ["quanto é o x tudo hoje", "x tudo"]]) assert2.equal(conv.parseBaoPriceQuestion(said), subject, said);
  for (const said of ["qual o valor do frete?", "quanto fica a entrega", "combo até 40 reais", "quero um bão"]) assert2.equal(conv.parseBaoPriceQuestion(said), null, said);
  // O preço é sempre o do item recebido (cardápio confirmado), nunca um número do código.
  for (const price of [12, 13.5]) assert2.match(conv.baoPriceAnswer([{ id: "bao", name: "Bão", price }]).text, new RegExp(`R\\$\\s?${price.toFixed(2).replace(".", ",")}`));
  assert2.equal(service.classifyBaoService("quanto tempo demora a entrega?"), "delivery_time");
  assert2.equal(service.classifyBaoService("troco pra 50"), "cash_change");
  assert2.equal(service.classifyBaoService("posso pagar na entrega?"), "pay_on_delivery");
  // Nada de metadado de busca na resposta ao cliente.
  assert2.doesNotMatch(conv.describeBaoContext(conv.mergeBaoTurn(conv.EMPTY_BAO_CONTEXT, "quanto custa pizza")), /informado|quanto|custa/);
  const open = help.resolveBusinessHelp("Está aberto agora?", { confirmed: true, publicFactsConfirmed: false, isOpen: true, mode: "auto" }, Date.now());
  assert2.match(open.title, /não confirmado/); assert2.match(open.guidance, /aceitando pedidos agora/);
  assert2.doesNotMatch(help.resolveBusinessHelp("Está aberto agora?", { confirmed: false, isOpen: true }, Date.now()).guidance, /aceitando/);
}

// Busca e Bão compartilham a escrita: sugestão só quando há erro, sem trocar sozinho nem "corrigir" jeito de falar.
assert.deepEqual(cs.didYouMean(prods,"x salda"),{query:"x salada",label:"X-Salada"});
assert.equal(cs.didYouMean(prods,"bacno").query,"bacon");
for(const q of ["x tudo","xtudo","xsalada","x salada","refri","pizza","cupom"])assert.equal(cs.didYouMean(prods,q),null,q);
assert.equal(cs.rankCatalogProducts(prods,"xsalada").length,cs.rankCatalogProducts(prods,"x salada").length,"palavra grudada");
// verbos e ligações não são ingrediente (os atalhos "Mais baratos" e "Para compartilhar" davam busca vazia)
for(const q of ["quais são os lanches mais baratos?","quero um combo para compartilhar","tem combo para dividir com a galera?"])
 assert.deepEqual(c.mergeBaoTurn(c.EMPTY_BAO_CONTEXT,q).terms,[],q);
assert.equal(c.mergeBaoTurn(c.EMPTY_BAO_CONTEXT,"quais são os lanches mais baratos?").sort,"cheapest");
assert.equal(c.mergeBaoTurn(c.EMPTY_BAO_CONTEXT,"quero um combo para compartilhar").comboOnly,true);
assert.deepEqual(c.mergeBaoTurn(c.EMPTY_BAO_CONTEXT,"quero lanche com bacon").terms,["bacon"]);
console.log("OK palavras de ligação");
// "lanches mais baratos" é a lista de lanches por preço, nunca bebida
assert.equal(c.parseBaoListQuestion("quais são os lanches mais baratos?"),"lanche");
assert.equal(c.parseBaoListQuestion("quais são os lanches mais baratos com bacon"),null);

// "sem cebola e coca": a coca é pedida, não retirada; "com tudo" não é ingrediente.
for(const q of ["x-tudo sem cebola e coca","hamburguer sem cebola e uma coca","lanche sem cebola e uma coca"]){
 const turn=c.mergeBaoTurn(c.EMPTY_BAO_CONTEXT,q);
 assert.deepEqual(turn.excluded,["cebola"],q);
 assert(!turn.terms.some(w=>/coca|tudo|todo/.test(w)),q+" "+turn.terms);
}
assert.deepEqual(c.mergeBaoTurn(c.EMPTY_BAO_CONTEXT,"sem bacon e ovo").excluded,["bacon","ovo"]);
assert.deepEqual(c.mergeBaoTurn(c.EMPTY_BAO_CONTEXT,"lanche sem coca").excluded.filter(w=>w==="cebola"),[]);
assert(!c.mergeBaoTurn(c.EMPTY_BAO_CONTEXT,"quero um hamburguer com tudo e uma coca").terms.some(w=>/tudo|todo|coca/.test(w)));
const drinks=[{name:"Coca-Cola 200ml",price:4,category:"bebidas"},{name:"Fanta 1L",price:9,category:"bebidas"}];
assert.match(c.baoBrandDrinkNote("x-tudo sem cebola e coca",drinks),/Coca-Cola 200ml, R\$\s?4,00/);
assert.match(c.baoBrandDrinkNote("um lanche e uma coca",[drinks[1]]),/Coca-Cola não está disponível/);
assert.equal(c.baoBrandDrinkNote("tem coca?",drinks),null);
console.log("ok pedido composto");

const offers=loadTs("src/lib/baoOffers.ts");
const lanche=(id,name,price,items)=>({id,name,price,category:"tradicionais",disponivel:true,detailsItems:items,description:items.join(", ")});
const full=[lanche("a","Bão",11,["Pão","Hambúrguer","Presunto"]),lanche("b","Trem",14,["Pão","Hambúrguer","Salsicha","Bacon","Milho","Alface"])];
const loaded=c.mergeBaoTurn(c.EMPTY_BAO_CONTEXT,"quero um x-tudo");
assert.equal(loaded.loaded,true);
assert.equal(offers.baoOffers(loaded,full,new Map(full.map(p=>[p.id,p])))[0].product.name,"Trem","com tudo = o mais completo, não o mais barato");
assert.equal(c.mergeBaoTurn(c.EMPTY_BAO_CONTEXT,"hamburguer com todo e uma coca").loaded,true);
console.log("ok mais completo");
