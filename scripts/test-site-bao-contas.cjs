"use strict";
// Contas do Bão nas telas (B02, B03/B17, B06, B07, B14): comportamento com cardápio fictício.
const assert=require("node:assert/strict"),fs=require("node:fs");
const {loadTs}=require("./lib/ts-module-loader.cjs");
const a=loadTs("src/lib/baoAdvisor.ts");
const {ordersUntilReward}=loadTs("src/lib/rewardProgress.ts");
const p=(id,name,price,category,extra={})=>({id,name,price,category,description:"",image:"",disponivel:true,...extra});
const uai=p("uai","Uai",13,"tradicionais",{detailsItems:["Pão","Hambúrguer","Bacon"]});
const apruma=p("apruma","Apruma",25,"tradicionais",{detailsItems:["Pão","Hambúrguer","Bacon","Ovo","Frango"]});
const coca=p("coca","Coca 2L",13,"bebidas");
const lata=p("lata","Coca 310ml",5.5,"bebidas");
const combo=p("c4","Combo 4 Uai",42,"combos",{bundleItems:[{productId:"uai",quantity:4}]});
const family=p("fam","Combo Família",60,"combos",{description:"5 Uai e refrigerante",bundleItems:[{productId:"uai",quantity:5},{productId:"coca",quantity:1}]});
const all=[uai,apruma,coca,lata,combo,family],byId=new Map(all.map(x=>[x.id,x]));
const money=s=>String(s).replace(/\u00a0/g," ");
// busca: nome continua direto; frase usa o motor do Bão, respeitando orçamento
assert.equal(a.searchByIntent(all,"uai"),null);
const four=a.searchByIntent(all,"barato pra 4 pessoas");
assert(four&&four.results.length&&four.results.every((r,i,l)=>!i||l[i-1].estimatedProductTotal<=r.estimatedProductTotal),"do mais em conta");
assert.match(four.understood,/4 pessoas/);
const capped=a.searchByIntent(all,"pra 4 pessoas até R$ 45");
assert(capped.results.every(r=>r.estimatedProductTotal<=45),"nunca passa do orçamento");
// por lanche e por litro
assert.equal(money(a.pricePerSandwich(family,byId)),"R$ 12,00 por lanche");
assert.equal(a.pricePerSandwich(uai,byId),null);
assert.equal(a.pricePerSandwich(p("x","Combo",30,"combos",{bundleItems:[{productId:"sumiu",quantity:2}]}),byId),null,"composição incompleta fica calada");
assert.equal(money(a.pricePerLitre(coca)),"R$ 6,50 o litro");
assert.equal(a.pricePerLitre(lata),null);
// personalização: só fala com ganho comprovado
const advise=(o)=>a.modalAdvice({product:uai,addonNames:[],unitTotal:13,quantity:1,products:all,...o});
assert.equal(advise({}),null);
assert.equal(advise({addonNames:["Ovo","Frango"],unitTotal:25}).product.id,"apruma");
assert.equal(advise({addonNames:["Queijo"],unitTotal:30}),null,"não afirma que o outro já vem com o que não tem");
assert.equal(advise({addonNames:["Ovo"],unitTotal:17}),null,"mais caro que o montado: calado");
assert.equal(advise({quantity:4}).product.id,"c4");
assert.match(money(advise({quantity:4}).text),/R\$ 10,00 a menos/);
assert.equal(advise({quantity:3}),null,"só a mesma quantidade");
assert.equal(a.modalAdvice({product:uai,addonNames:[],unitTotal:13,quantity:4,products:[uai,{...combo,disponivel:false}]}),null);
assert.equal(a.removalNote(["Bacon","Milho"]),"Sem bacon, milho");
assert.deepEqual([ordersUntilReward(0,5),ordersUntilReward(4,5),ordersUntilReward(5,5),ordersUntilReward(1,0)],[5,1,5,null]);
const src=fs.readFileSync("src/lib/baoAdvisor.ts","utf8");
assert(!/fetch\(|openai|anthropic|firebase|addItem/.test(src),"sem rede, IA generativa ou mudança na sacola");
console.log("OK: contas do Bão nas telas");
