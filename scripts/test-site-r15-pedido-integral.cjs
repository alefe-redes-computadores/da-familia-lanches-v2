"use strict";
// R15 S01-S03: destino lido só com evidência; falta de registro à vista; servidor não aceita incompleto.
const assert=require("node:assert/strict"),fs=require("node:fs");
const load=require("./lib/ts-module-loader.cjs").loadTs;
const c=load("src/lib/orderComposition.ts"),g=load("src/lib/preparationGaps.ts");
const parts=[{id:"uai",name:"Uai",quantity:5},{id:"kuat",name:"Kuat",quantity:1,category:"bebidas"}];
const base={name:"Combo Família Uai",quantity:1,price:62.98,selectedAddons:[{id:"bacon",name:"Bacon",price:2.99}],components:parts};
const legacy={...base,observation:"Lanche 2 (Uai): com bacon. Entregar no portão"};
const read=c.composeItem(legacy);
assert.equal(read.recovered,true);
assert.deepEqual(c.kitchenLines(legacy),["Lanche 2: + Bacon"]);
assert.equal(read.note,"Entregar no portão");
assert.deepEqual(legacy.unitAdditions,undefined,"o registro original não muda");
assert.equal(c.unitComposition(legacy).unassigned.length,0);
// Sem evidência suficiente nada é atribuído.
for(const observation of ["", "com bacon no segundo", "Lanche 2 (Uai): com cheddar", "Lanche 2 (Uai): com 2× bacon", "Lanches 1 e 2 (Uai): com bacon"]){
  const item=c.composeItem({...base,observation});
  assert.equal(item.recovered,false,observation);
  assert.equal(item.addons[0].distribution,null,observation);
}
assert.equal(c.composeItem({...base,observation:"Lanches 1 e 2 (Uai): sem cebola. Lanche 3 (Uai): com bacon"}).recovered,true);
const bare={name:"Combo Família",quantity:1,price:59.99};
assert.match(c.kitchenLines(bare)[0],/Composição não registrada/);
const now=Date.parse("2026-12-27T12:00:00Z");
const order={status:"Agendado",scheduledFor:"2026-12-20T22:00:00Z",tipoEntrega:"delivery",itens:[bare]};
const gaps=g.preparationGaps(order,now);
assert(gaps.some(x=>x.includes("composição"))&&gaps.some(x=>x.includes("Endereço"))&&gaps.some(x=>x.includes("já passou")),gaps.join("|"));
// R17-S02: nada disso se resolve só marcando "já conferi"; precisa ser registrado.
assert.deepEqual(g.blockingGaps(gaps),gaps);
assert.deepEqual(g.preparationGaps({status:"Pendente",tipoEntrega:"pickup",itens:[legacy]},now),[]);
const route=fs.readFileSync("src/app/api/admin/orders/accept/route.ts","utf8");
assert(route.includes("if(gaps.length)return{state:'incomplete'"),"o servidor confere antes de aceitar");
assert(fs.readFileSync("src/lib/orderRepository.ts","utf8").includes("!before.acceptedAt"),"iniciar preparo sem aceite passa pelo servidor");
console.log("OK: pedido integral (R15)");
