// Bão: vários critérios na mesma fala (tipo, ingrediente, restrição, limite, pessoas, ordem, explicação) e em sequência.
// As frases combinam critérios de formas diferentes; nenhuma é cadastrada no código.
"use strict";
const assert=require("node:assert/strict");
const {loadTs}=require("./lib/ts-module-loader.cjs");
const c=loadTs("src/lib/baoConversation.ts"),o=loadTs("src/lib/baoOffers.ts"),lex=loadTs("src/lib/catalogLexicon.ts"),plan=loadTs("src/lib/baoPlan.ts");
const P=(id,name,price,category,extra={})=>({id,name,price,category,disponivel:true,description:(extra.detailsItems||[]).join(", "),image:"",...extra});
const products=[
 P("uai","Uai",11,"tradicionais",{detailsItems:["Pão","Hambúrguer","Queijo","Cebola","Tomate"]}),
 P("trem","Trem",14,"tradicionais",{detailsItems:["Pão","Hambúrguer","Bacon","Ovo","Tomate"]}),
 P("bao","Sô",15,"tradicionais",{detailsItems:["Pão","Hambúrguer","Bacon","Queijo"]}),
 P("frango","Prosa",23,"artesanais",{detailsItems:["Pão","Hambúrguer artesanal","Filé de frango","Cebola"]}),
 P("peleja","Peleja",26,"artesanais",{detailsItems:["Pão","Hambúrguer artesanal","Bacon","Ovo"]}),
 P("casal","Combo Casal",36,"combos",{bundleItems:[{productId:"trem",quantity:2},{productId:"fanta",quantity:1}]}),
 P("turma","Combo Turma",48,"combos",{bundleItems:[{productId:"uai",quantity:6}]}),
 P("fam","Combo Família",90,"combos",{bundleItems:[{productId:"frango",quantity:4}]}),
 P("fanta","Fanta 1L",8,"bebidas"),
];
const lookup=new Map(products.map(p=>[p.id,p])),words=lex.catalogVocabulary(products);
const known=w=>words.has(w)||words.has(w.replace(/s$/,""))||lex.correctQuery(w,products).changed;
const talk=(...lines)=>lines.reduce((ctx,line)=>c.mergeBaoTurnWithKind(ctx,line,known).ctx,c.EMPTY_BAO_CONTEXT);
const offers=(...lines)=>o.baoOffers(talk(...lines),products,lookup);
const ids=(...lines)=>offers(...lines).map(x=>x.product.id);

// A frase do parecer: o mais barato, com bacon, com limite, e o motivo.
const asked="Quero o lanche mais barato com bacon, até R$ 15. Qual é e por quê?";
assert.deepEqual(talk(asked).terms,["bacon"]);assert.equal(talk(asked).budget,15);assert.equal(talk(asked).sort,"cheapest");
assert.deepEqual(ids(asked),["trem","bao"]);assert(c.isBaoWhy(asked));
const why=o.baoReason(talk(asked),offers(asked)).replace(/\u00a0/g," ");
assert.equal(why,"É o lanche com bacon de menor preço dentro de R$ 15,00 entre as opções encontradas.");
assert.equal(o.baoAlternative(talk(asked),offers(asked),lookup).offer.product.id,"bao");
assert.match(o.baoContents(lookup.get("trem"),lookup),/^Hambúrguer, bacon/);
assert.equal(plan.readBaoPlanTurn(plan.EMPTY_BAO_PLAN,asked,products).intent,null,"pedido de escolha não vira conta");
// Continuidade: acrescentar, mudar o limite e desfazer sem repetir o resto.
assert.deepEqual(ids(asked,"e sem ovo?"),["bao"]);
assert.equal(talk(asked,"pode subir pra 30 então").budget,30);assert.deepEqual(talk(asked,"pode subir pra 30 então").terms,["bacon"]);
const dropped=talk(asked,"na verdade tira o bacon, qual o mais barato?");
assert.deepEqual(dropped.terms,[]);assert.deepEqual(dropped.excluded,["bacon"]);assert.equal(o.baoOffers(dropped,products,lookup)[0].product.id,"uai");
const indifferent=talk(asked,"tanto faz o bacon, qual o mais barato?");
assert.deepEqual([indifferent.terms,indifferent.excluded],[[],[]]);
// Combinações inéditas, em linguagem de rua.
const g1="me indica o hambúrguer mais em conta que venha com bacon e não tenha tomate, tenho 20 reais";
assert.deepEqual([talk(g1).terms,talk(g1).excluded,talk(g1).budget],[["bacon"],["tomate"],20]);assert.deepEqual(ids(g1),["bao"]);
const g2="somos 3, o que dá pra levar gastando no máximo 70?";
assert.deepEqual([talk(g2).terms,talk(g2).people,talk(g2).budget],[[],3,70]);assert(offers(g2).length&&offers(g2).every(x=>x.estimatedProductTotal<=70));
const h1="qual combo sai mais barato por pessoa e por que?";
assert.deepEqual([talk(h1).terms,talk(h1).comboOnly,talk(h1).perPerson],[[],true,true]);assert.equal(ids(h1)[0],"turma");
assert(o.baoReason(talk(h1),offers(h1)).includes("por lanche"));
assert.equal(ids("qual o lanche mais caro com frango?")[0],"frango","o lanche é o avulso, não o combo");
const h3="tem algum com ovo e bacon abaixo de 30 pra duas pessoas? explica a diferença";
assert.deepEqual([talk(h3).terms.sort(),talk(h3).people,talk(h3).budget],[["bacon","ovo"],2,30]);assert.deepEqual(ids(h3),["trem"]);
assert(/Dá para pedir 2× .+ para 2\./.test(o.baoHeadline(talk(h3),offers(h3)[0])));
// Ingrediente que não existe continua sendo ingrediente: nada é inventado nem ignorado.
assert.deepEqual(ids("lanche com picanha até 30"),[]);
assert(talk("tem lanche com picanha?").terms.includes("picanha"));
// "Por quê?" solto explica a escolha que já estava na conversa.
assert.deepEqual(ids("lanche com bacon mais barato","por quê?"),ids("lanche com bacon mais barato"));
// Conta em andamento continua sendo conta.
const conta=plan.readBaoPlanTurn(plan.EMPTY_BAO_PLAN,"quanto fica 2 Trem e 1 Fanta?",products);
assert.equal(conta.plan.lines.length,2);
// Retirada liberada pela loja faz o item atender; sem liberação, a descrição nunca vira permissão.
{
  const menu=products.map(p=>p.id==="trem"?{...p,removableIngredients:[{id:"tomate",label:"Tomate"}]}:p);
  const look=new Map(menu.map(p=>[p.id,p]));
  const ask=talk("o lanche mais barato com bacon e sem tomate, tenho 20 reais");
  const found=o.baoOffers(ask,menu,look);
  assert.equal(found[0].product.id,"trem");assert.deepEqual(found[0].remove,["Tomate"]);
  assert.equal(found[0].product,look.get("trem"),"o item devolvido é o do cardápio, sem cópia alterada");
  assert.equal(o.baoHeadline(ask,found[0]),"Vai de Trem! É o mais em conta.");
  assert.match(o.baoLead(ask,found[0]),/Ele já vem com bacon e custa .*Pode ir sem tomate, sem pagar a mais\./);
  assert.equal(o.baoHeadline(ask,found[0],"formal"),"Sugiro o Trem. É o mais em conta.");
  assert.match(o.baoBudgetLine(ask,found[0]).replace(/\u00a0/g," "),/R\$ 6,00 abaixo do seu limite/);
  assert.equal(o.baoOffers(ask,products,lookup)[0].product.id,"bao","sem liberação, só o que não leva tomate");
  // "Molho de tomate" continua sendo tomate quando só a fatia foi liberada.
  const sauce=menu.map(p=>p.id==="trem"?{...p,description:"Bacon, ovo, tomate e molho de tomate"}:p);
  assert(!o.baoOffers(ask,sauce,new Map(sauce.map(p=>[p.id,p]))).some(x=>x.product.id==="trem"));
}
// Sete lanches não são sete pessoas: por lanche, e a pergunta de quantos vão comer; com pessoas ditas, vale o total do grupo.
{
  const open=talk(h1);assert.match(o.baoLead(open,offers(h1)[0]),/por lanche.*Quantas pessoas vão comer/s);
  const group=talk("somos 2, qual combo sai mais barato por pessoa?");
  const best=o.baoOffers(group,products,lookup);
  assert(best.every((x,i)=>!i||x.estimatedProductTotal>=best[i-1].estimatedProductTotal));
  assert.match(o.baoLead(group,best[0]),/por pessoa/);
}
// Mudança de assunto sem linguagem de máquina.
assert.equal(c.baoContinuityNote(talk("lanche sem cebola"),c.EMPTY_BAO_CONTEXT),"Agora não estou mais tirando cebola. Se ainda quiser sem, é só falar.");
assert.equal(c.baoContinuityNote(talk("lanche mais barato"),c.EMPTY_BAO_CONTEXT),undefined);
assert.equal(plan.readBaoPlanTurn(plan.EMPTY_BAO_PLAN,"quero um lanche com frango até 40",products).intent,null,"tipo com critério é sugestão");
assert(c.isBaoRanked("qual combo sai mais barato por pessoa?")&&!c.isBaoRanked("quanto fica por pessoa?"));
console.log("OK Bão critérios compostos");
