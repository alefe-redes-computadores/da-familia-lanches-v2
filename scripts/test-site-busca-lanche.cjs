"use strict";
// "Lanche até R$ X" nunca responde só com bebida.
const assert=require("node:assert/strict");
const a=require("./lib/ts-module-loader.cjs").loadTs("src/lib/baoAdvisor.ts");
const p=(id,name,category,price)=>({id,name,category,price,disponivel:true,description:name,detailsItems:[]});
const menu=[p("c","Coca-Cola 200ml","bebidas",4),p("u","Uai","tradicionais",14)];
assert.deepEqual(a.searchByIntent(menu,"lanche até 5 reais").results,[]);
assert.match(a.recoverIntentSearch(menu,"lanche até 5 reais").label,/14,00/);
assert.deepEqual(a.searchByIntent(menu,"lanche até 20 reais").results.map(r=>r.product.id),["u"]);
assert.ok(a.searchByIntent(menu,"refri até 5 reais")!==null);
assert.ok(a.searchByIntent(menu,"algo até 5 reais").results.length===1);
console.log("OK: busca por lanche não devolve bebida");
