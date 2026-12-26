// Bão: categoria, preço, ingredientes, restrições, pessoas e contexto valem juntos, em perguntas diretas e em sequência.
"use strict";
const assert=require("node:assert/strict");
const {loadTs}=require("./lib/ts-module-loader.cjs");
const c=loadTs("src/lib/baoConversation.ts"),o=loadTs("src/lib/baoOffers.ts");
const P=(id,name,price,category,extra={})=>({id,name,price,category,disponivel:true,description:(extra.detailsItems||[]).join(", "),image:"",...extra});
const products=[
 P("uai","Uai",13,"tradicionais",{detailsItems:["Pão","Hambúrguer","Queijo","Cebola"]}),
 P("trem","Trem",14,"tradicionais",{detailsItems:["Pão","Hambúrguer","Bacon","Queijo"]}),
 P("peleja","Peleja",26,"artesanais",{detailsItems:["Pão","Hambúrguer artesanal","Bacon","Cebola"]}),
 P("prosa","Prosa",24,"artesanais",{detailsItems:["Pão","Hambúrguer artesanal","Queijo"]}),
 P("esgotado","Sumido",5,"tradicionais",{disponivel:false,detailsItems:["Pão","Bacon"]}),
 P("casal","Combo Casal",35,"combos",{bundleItems:[{productId:"trem",quantity:2},{productId:"fanta",quantity:1}]}),
 P("fam","Combo Família",60,"combos",{bundleItems:[{productId:"uai",quantity:4}]}),
 P("fanta","Fanta 1L",8,"bebidas"),P("coca","Coca 200ml",4,"bebidas"),P("fritas","Batata Frita",10,"porcoes",{detailsItems:["Batata"]}),
];
const lookup=new Map(products.map(p=>[p.id,p]));
const talk=(...lines)=>lines.reduce((ctx,line)=>c.mergeBaoTurn(ctx,line),c.EMPTY_BAO_CONTEXT);
const ids=(...lines)=>o.baoOffers(talk(...lines),products,lookup).map(x=>x.product.id);
const noDrinkOrSide=list=>assert(list.length&&!list.some(id=>["coca","fanta","fritas","esgotado"].includes(id)),list.join());
// categoria + preço
noDrinkOrSide(ids("quais são os lanches mais baratos?"));assert.equal(ids("quais são os lanches mais baratos?")[0],"uai");
assert.equal(ids("qual a bebida mais barata?")[0],"coca");
// "O lanche" de uma pessoa é o avulso (R13): o combo não ocupa o lugar dele; com mais gente, o combo volta a valer.
assert.equal(ids("qual o lanche mais caro?")[0],"peleja");assert(ids("lanche mais caro para 4 pessoas").includes("fam"));
// categoria + linha + preço
assert.deepEqual(ids("lanche artesanal mais barato"),["prosa","peleja"]);
// categoria + ingrediente + preço + limite
assert.equal(ids("qual o lanche com bacon mais barato?")[0],"trem");
assert.deepEqual(ids("lanche com bacon até 20 reais"),["trem"]);
// restrição preservada no refinamento
assert(!ids("lanche sem cebola","mais baratos").includes("uai"));noDrinkOrSide(ids("lanche sem cebola","mais baratos"));
// referência implícita: o assunto continua
assert.equal(ids("quais lanches têm bacon?","e o mais barato?")[0],"trem");
noDrinkOrSide(ids("quero um lanche","até 20 reais","o mais barato"));
// pessoas + orçamento + assunto
noDrinkOrSide(ids("lanche para 4 pessoas até 70 reais"));
// trocar de assunto de verdade
assert.equal(talk("lanches artesanais","tem refrigerante?").sandwichOnly,undefined);assert.equal(talk("lanches artesanais","tem refrigerante?").line,undefined);
// "e bebida?" é juntar bebida ao pedido, sem perder o assunto
assert.equal(talk("quero um lanche","e bebida?").withDrink,true);assert.equal(talk("quero um lanche","e bebida?").sandwichOnly,true);
assert.equal(ids("lanches mais baratos","tem refrigerante?")[0],"coca");
// pergunta composta não cai no atalho simples
assert.equal(c.isBaoRanked("qual lanche com bacon é mais barato?"),true);assert.equal(c.isBaoRanked("quais lanches têm bacon?"),false);
assert.match(c.describeBaoContext(talk("lanche artesanal mais barato")),/lanches artesanais · do mais barato/);
assert.deepEqual(c.parseBaoCompareQuestion("qual é mais em conta, o uai ou o trem?"),["uai","trem"]);
assert.equal(talk("quero um combo para compartilhar","lanches até 15 reais").comboOnly,false);
assert.equal(talk("quero combos","até 40 reais").comboOnly,true);
console.log("Bão composição: categoria, preço, ingredientes, restrições, pessoas e contexto preservados.");
