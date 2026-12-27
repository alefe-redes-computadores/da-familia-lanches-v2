// Simulação do Bão: um por pessoa dentro do orçamento, troca por fala, retomada revalidada e isolada por dono.
"use strict";
const assert=require("node:assert/strict");
const {loadTs}=require("./lib/ts-module-loader.cjs");
const s=loadTs("src/lib/baoSimulation.ts"),p=loadTs("src/lib/baoPlan.ts");
const P=(id,name,price,extra={})=>({id,name,price,category:"tradicionais",disponivel:true,description:"",image:"",...extra});
const products=[P("uai","Uai",13),P("trem","Trem",14),P("cadim","Cadim",17),P("dupla","Combo Dupla",23.9,{category:"combos",bundleItems:[{productId:"uai",quantity:1},{productId:"trem",quantity:1}]})];
const singles=products.slice(0,3);

const plan=s.composeBaoGroupPlan(singles,2,40);
assert.deepEqual(plan.lines.map(l=>[l.productId,l.quantity]),[["uai",1],["trem",1]]);
assert.equal(p.quoteBaoPlan(plan,products).subtotal,27);
assert.deepEqual(s.composeBaoGroupPlan(singles,2,26).lines.map(l=>[l.productId,l.quantity]),[["uai",2]],"sem folga, repete o mais em conta");
assert.equal(s.composeBaoGroupPlan(singles,2,25),null,"não cabe: não monta");
assert.equal(s.composeBaoGroupPlan(singles,1,40),null);

const swapped=p.readBaoPlanTurn(plan,"e se trocar o Trem pelo Cadim?",products);
assert.equal(swapped.intent,"correction");
assert.deepEqual(swapped.plan.lines.map(l=>l.productId).sort(),["cadim","uai"]);
assert.equal(p.quoteBaoPlan(swapped.plan,products).subtotal,30);

const now=Date.parse("2026-12-26T15:00:00Z"),day=86_400_000;
const raw=s.serializeBaoSimulation(plan,products,"ana",now);
assert(!/Uai|Trem/.test(raw),"guarda só identificadores, quantidades e valores");
assert(s.restoreBaoSimulation(raw,"ana",now+day));
assert.equal(s.restoreBaoSimulation(raw,"beto",now+day),null,"outro cliente não recebe");
assert.equal(s.restoreBaoSimulation(raw,"ana",now+8*day),null,"vence em 7 dias");
assert.equal(s.restoreBaoSimulation("{\"v\":1}","ana",now),null);
assert.equal(s.baoSimulationAge(now,now+day),"Ontem");

const today=[P("uai","Uai",14),P("trem","Trem",14,{disponivel:false}),...products.slice(2)];
const back=s.revalidateBaoSimulation(s.restoreBaoSimulation(raw,"ana",now+day),today);
assert.deepEqual(back.plan.lines.map(l=>l.productId),["uai"]);
assert.match(back.changes.join(" "),/Uai passou de .*13,00 para .*14,00/);
assert.match(back.changes.join(" "),/Trem não está disponível agora/);
const better=s.revalidateBaoSimulation(s.restoreBaoSimulation(raw,"ana",now+day),products);
assert.equal(better.offer.product.id,"dupla");assert.equal(better.offer.saving,3.1);
assert.deepEqual(better.plan.lines.map(l=>l.productId),["uai","trem"],"a escolha anterior não muda sozinha");
console.log("ok bao-simulacao");

// Sugestões: saem do estado, executam a mudança, recalculam e não repetem o que já foi usado.
const g=loadTs("src/lib/baoSuggestions.ts");
const menu=[P("uai","Uai",13,{detailsItems:["Pão","Hambúrguer","Bacon","Tomate"],removableIngredients:[{label:"Tomate"}]}),P("trem","Trem",14),P("coca","Coca-Cola 200 ml",4,{category:"bebidas"}),P("cola1l","Coca-Cola 1 L",9,{category:"bebidas"})];
const addonsFor=product=>product.category==="bebidas"?[]:[{id:"ovo",name:"Ovo",price:1.99},{id:"bacon",name:"Bacon",price:3},{id:"off",name:"Cheddar",price:1,disponivel:false}];
let state={lines:[{productId:"uai",quantity:1,without:[]}],mode:null,budget:20,people:null},used=[];
const labels=()=>g.suggestBaoNext({plan:state,products:menu,addonsFor,alternative:menu[1],used}).map(x=>x.label);
const tap=label=>{const found=g.suggestBaoNext({plan:state,products:menu,addonsFor,alternative:menu[1],used}).find(x=>x.label===label);assert(found,label+" em "+labels());used.push(label);state=found.plan;return p.quoteBaoPlan(state,menu,addonsFor);};
assert.equal(labels()[0],"Acrescentar ovo","bacon já vem e cheddar está em falta");
assert.equal(tap("Acrescentar ovo").subtotal,14.99);
assert(labels().includes("Retirar tomate")&&labels().includes("Voltar à opção original"),String(labels()));
tap("Retirar tomate");
const drink=labels().find(x=>x.startsWith("Ver bebida até"));assert(drink,String(labels()));
assert.equal(tap(drink).subtotal,18.99);
assert.equal(tap("Manter sem a bebida").subtotal,14.99);
assert(!labels().includes("Acrescentar ovo")&&!labels().includes("Retirar tomate"),"não repete o que já foi usado");

const custom=g.readBaoCustomize("gostei do primeiro, mas coloca ovo e tira o tomate",{lines:[],mode:null,budget:20,people:null},[menu[0],menu[1]],addonsFor);
assert.deepEqual(custom.lines,[{productId:"uai",quantity:1,without:["tomate"],extra:["Ovo"]}]);
assert.equal(p.quoteBaoPlan(custom,menu,addonsFor).subtotal,14.99);
assert.equal(g.readBaoCustomize("quero um lanche com ovo",{lines:[],mode:null,budget:null,people:null},[menu[0]],addonsFor),null);
const two={lines:[{productId:"uai",quantity:1,without:[]},{productId:"trem",quantity:1,without:[]}],mode:null,budget:40,people:2};
assert.deepEqual(g.baoDrinkChoices(two,menu,addonsFor).map(x=>[x.label,p.quoteBaoPlan(x.plan,menu,addonsFor).subtotal]),[["Uma bebida para cada",35],["Uma para compartilhar",36]]);
console.log("ok bao-sugestoes");

// Comparação com critérios (contrato BaoResponse): sai do cadastro, para qualquer produto.
const r=loadTs("src/lib/baoResponse.ts");
const tres=[P("uai","Uai",13,{detailsItems:["Pão","Bacon","Presunto"]}),P("trem","Trem",14,{detailsItems:["Pão","Bacon","Salsicha"]}),P("cadim","Cadim",17,{detailsItems:["Pão","Frango"]})];
const worth=r.composeBaoWorth(tres,{budget:20,people:null});
assert.deepEqual(worth.comparison.criteria.map(c=>c.label),["Economia","Com bacon","Com presunto"]);
assert.deepEqual(worth.comparison.criteria[0].items.map(i=>[i.name,i.price,i.leftover,i.tag??""]),[["Uai",13,7,"Mais econômico"],["Trem",14,6,""],["Cadim",17,3,""]]);
assert.equal(worth.comparison.criteria[1].verdict,"Com bacon, o Uai é o mais em conta.");
for(const q of ["qual desses lanches vale mais a pena?","qual compensa mais","qual deles é melhor?"]) assert(r.isBaoWorthQuestion(q),q);
for(const q of ["qual o lanche mais barato?","tem lanche com bacon?"]) assert(!r.isBaoWorthQuestion(q),q);
console.log("ok bao-resposta");

// Pedir conselho nunca vira ingrediente procurado.
const conv=loadTs("src/lib/baoConversation.ts");
const start={people:null,budget:null,comboOnly:false,withDrink:false,terms:[],excluded:[]};
for(const q of ["quais lanches vocês indicam?","o que vocês recomendam?","qual desses vocês escolheriam?"]){assert.deepEqual(conv.mergeBaoTurnWithKind(start,q).ctx.terms,[],q);}
console.log("ok bao-conselho");

// Bebida escolhida dentro da resposta: antes, acréscimo, novo total e sobra pela mesma conta.
const base={lines:[{productId:"uai",quantity:1,without:[]},{productId:"trem",quantity:1,without:[]}],mode:null,budget:40,people:2};
for(const [choice,total] of [[undefined,36],["each",35],["none",27]]){const d=r.composeBaoDrinks(base,menu,addonsFor,choice);
  assert.equal(d.money.lines.at(-1).value,total);assert.equal(d.money.leftover.value,40-total);assert.equal(p.quoteBaoPlan(d.options.find(o=>o.key===d.selected).plan,menu,addonsFor).subtotal,total);}
console.log("ok bao-bebida");

// AX54–AX56: catálogo vivo — pausa, troca de preço, reativação e continuidade monetária.
const vivo=[P("bao","Bão",11),P("uai","Uai",13),P("trem","Trem",14),P("fanta","Fanta 1L",8,{category:"bebidas"}),P("coca","Coca-Cola 200ml",4,{category:"bebidas"})];
const par={lines:[{productId:"bao",quantity:1,without:[]},{productId:"uai",quantity:1,without:[]}],mode:null,budget:40,people:2};
const trocado={...par,lines:[par.lines[0],{productId:"trem",quantity:1,without:[]}]};
assert.equal(p.quoteBaoPlan(par,vivo,addonsFor).subtotal,24);
assert.equal(r.composeBaoDrinks(trocado,vivo,addonsFor).money.lines[0].value,25,"a bebida parte do total depois da troca");
const pausa=(id,mud={disponivel:false})=>vivo.map(x=>x.id===id?{...x,...mud}:x);
assert(!r.composeBaoDrinks(par,pausa("coca"),addonsFor).options.some(o=>o.productId==="coca"),"pausada antes: não oferece");
const perdeu=r.composeBaoDrinks(par,pausa("fanta"),addonsFor,"share","fanta");
assert.equal(perdeu.selected,"none","não substitui a escolha em silêncio");assert(perdeu.conclusion.startsWith("Fanta 1L não está disponível"));
assert.equal(r.composeBaoDrinks(par,vivo,addonsFor,"share","fanta").selected,"share","reativada volta a valer");
assert.equal(r.composeBaoDrinks(par,pausa("fanta",{price:9}),addonsFor,"share","fanta").money.lines.at(-1).value,33,"preço novo entra na conta");
const semUai=p.quoteBaoPlan(par,pausa("uai"),addonsFor);
assert.deepEqual([semUai.subtotal,semUai.unavailable],[11,["Uai"]]);
console.log("ok bao-catalogo-vivo");

// Grupo: combo entra quando é mais barato que avulsos; nunca quando encarece; restante completado em centavos.
{
  const avulsos=[{id:"a",name:"A",price:15,category:"tradicionais",disponivel:true},{id:"b",name:"B",price:18,category:"tradicionais",disponivel:true}];
  const barato={product:{id:"c4",name:"Combo 4",price:52,category:"combos",disponivel:true},portions:4};
  const caro={product:{id:"c2",name:"Combo 2",price:40,category:"combos",disponivel:true},portions:2};
  const linhas=(plan)=>plan&&plan.lines.map((l)=>[l.productId,l.quantity]);
  require("node:assert/strict").deepEqual(linhas(s.composeBaoGroupPlan(avulsos,5,70,[barato,caro])),[["c4",1],["a",1]]);
  require("node:assert/strict").deepEqual(linhas(s.composeBaoGroupPlan(avulsos,8,110,[barato])),[["c4",2]]);
  require("node:assert/strict").ok(!linhas(s.composeBaoGroupPlan(avulsos,2,40,[caro])).some(([id])=>id==="c2"),"combo mais caro não entra");
  require("node:assert/strict").equal(s.composeBaoGroupPlan(avulsos,5,60,[barato]),null,"orçamento continua valendo");
  console.log("OK grupo com combos e avulsos");
}

{
  const { extractDFLIntent } = require("./lib/ts-module-loader.cjs").loadTs("src/lib/dflAssistRecommendations.ts");
  const assert = require("node:assert/strict");
  for (const said of ["somos 7 e tenho 130 reais, monta pra gente", "monte para a gente com 90 reais, somos 4"]) assert.deepEqual(extractDFLIntent(said).terms.filter((t) => /mont|gente/.test(t)), [], said);
  console.log("OK pedido de montagem não vira filtro");
}

// Grupo: cobertura em pessoas, complemento só do que existe e cabe, bebida inclusa não é oferecida de novo.
{
  const assert = require("node:assert/strict");
  const { baoGroupNext } = require("./lib/ts-module-loader.cjs").loadTs("src/lib/baoGroupNext.ts");
  const item = (id, name, price, category, extra = {}) => ({ id, name, price, category, disponivel: true, description: "", image: "", ...extra });
  const lanche = item("l", "Lanche", 10, "tradicionais", { removableIngredients: [{ id: "c", label: "Cebola" }] });
  const agua = item("a", "Água", 3, "bebidas"), batata = item("b", "Porção de batata", 18, "porcoes"), cara = item("c", "Porção família", 90, "porcoes");
  const trio = item("t", "Combo 3", 27, "combos", { bundleItems: [{ productId: "l", quantity: 3 }] });
  const comBebida = item("cb", "Combo 3 com água", 29, "combos", { bundleItems: [{ productId: "l", quantity: 3 }, { productId: "a", quantity: 1 }] });
  const menu = [lanche, agua, batata, cara, trio, comBebida];
  const next = baoGroupNext([{ product: trio, quantity: 1 }], menu, 3, 40);
  assert.deepEqual([next.coverage, next.drinks, next.sides.map((s) => s.id), next.personalize.id], ["3 lanches, 1 por pessoa", true, ["b"], "t"]);
  assert.equal(baoGroupNext([{ product: trio, quantity: 2 }], menu, 5, 40).coverage, "6 lanches para 5 pessoas");
  const inclusa = baoGroupNext([{ product: comBebida, quantity: 1 }], menu, 3, 40);
  assert.deepEqual([inclusa.drinkIncluded, inclusa.drinks], [true, false]);
  const semSobra = baoGroupNext([{ product: trio, quantity: 1 }], menu, 3, 2);
  assert.deepEqual([semSobra.drinks, semSobra.sides.length], [false, 0]);
  console.log("OK grupo: cobertura e complementos do cardápio");
}
{
  const { isBaoDrinkAsk } = loadTs("src/lib/baoResponse.ts");
  for (const said of ["quero uma bebida", "queria um refri", "e se acrescentar um suco?", "coloca uma bebida aí", "e uma bebida?"]) assert(isBaoDrinkAsk(said), said);
  for (const said of ["não quero bebida", "sem bebida", "tira a bebida", "tem bebida?", "quero um lanche"]) assert(!isBaoDrinkAsk(said), said);
  console.log("OK bebida: pedido natural abre a escolha; recusa não");
}
