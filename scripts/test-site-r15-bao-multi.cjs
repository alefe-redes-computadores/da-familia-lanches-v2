"use strict";
// R15 S04: nada do pedido é ignorado em silêncio — é feito, perguntado ou dito que não foi feito.
const assert=require("node:assert/strict");
const b=require("./lib/ts-module-loader.cjs").loadTs("src/lib/baoPlan.ts");
const p=(id,name,category,price,description="")=>({id,name,category,price,disponivel:true,description,detailsItems:[]});
const menu=[p("u","Uai","tradicionais",13),p("t","Trem","tradicionais",14),p("bi","Bitela","tradicionais",22),p("f","Fanta 1L","bebidas",8),p("c1","Coca-Cola 1L","bebidas",9),p("c3","Coca-Cola 310ml","bebidas",5.5),p("s1","Del Valle Laranja 450ml","bebidas",5,"Suco de laranja"),p("s2","Del Valle Uva 450ml","bebidas",5,"Suco de uva")];
const ask=(lines,text)=>b.readBaoPlanTurn({...b.EMPTY_BAO_PLAN,lines:lines.map(([productId,quantity])=>({productId,quantity,without:[]}))},text,menu);
const rows=(turn)=>turn.plan.lines.map(l=>`${l.quantity}${l.productId}${l.without.length?"-"+l.without.join("+"):""}${l.extra?.length?"+"+l.extra.join("+"):""}`).sort();
let turn=ask([["bi",2],["c1",1]],"muda a bebida pra fanta, tira a cebola de um e coloca bacon no outro");
assert.deepEqual(rows(turn),["1bi+bacon","1bi-cebola","1f"]);assert.equal(turn.unhandled,undefined);
turn=ask([["u",4]],"troca um por trem e adiciona duas coca lata");
assert.deepEqual(rows(turn).filter(r=>!r.includes("c")),["1t","3u"]);assert(rows(turn).some(r=>r.startsWith("2c")),rows(turn).join());
turn=ask([["u",2],["f",1]],"quero suco no lugar da fanta");
assert.equal(turn.ambiguous.options.length,2);assert.deepEqual(rows(turn),["2u"]);
turn=ask([["u",2],["f",1]],"troca a fanta por coca 1l e manda um guardanapo dourado");
assert.deepEqual(rows(turn),["1c1","2u"]);assert.deepEqual(turn.unhandled,["manda um guardanapo dourado"]);
turn=ask([["u",2],["bi",1]],"troca um por trem");
assert.deepEqual(rows(turn).filter(r=>r.includes("t")),["1t"]);
console.log("OK: pedido com várias mudanças (R15)");
// "Montar para duas pessoas" com um lanche na conta vira um por pessoa, mantendo a montagem; combo não se multiplica.
const duo=[...menu,{...p("turma","Turma","combos",50),bundleItems:[{productId:"u",quantity:4}]}];
const two=(id)=>b.readBaoPlanTurn({...b.EMPTY_BAO_PLAN,budget:20,lines:[{productId:id,quantity:1,without:[],extra:["ovo"]}]},"montar para duas pessoas",duo,[id],true).plan;
assert.deepEqual([two("u").people,two("u").lines[0].quantity,two("u").lines[0].extra],[2,2,["ovo"]]);
assert.equal(two("turma").lines[0].quantity,1);
console.log("OK: um lanche por pessoa");
