"use strict";
// Fechamento do turno: pedidos em aberto somados uma vez, acompanhamento à parte, desconhecido nunca vira zero.
const assert=require("node:assert/strict");
const {shiftClosing}=require("./lib/ts-module-loader.cjs").loadTs("src/lib/shiftClosing.ts");
const o=(status,extra={})=>({id:Math.random().toString(36),status,...extra});
const empty=shiftClosing({orders:[o("Finalizado"),o("Cancelado")],pausedProducts:0});
assert.deepEqual(empty,{openOrders:0,items:[],hint:""});
const r=shiftClosing({orders:[o("Pendente"),o("Pendente",{acceptedAt:"2026-12-22T10:00:00Z"}),o("Saiu para Entrega"),o("Agendado",{sourceSystem:"dfl_site",metodoPagamento:"pix"})],pausedProducts:2,storeMode:"force_open"});
assert.equal(r.openOrders,3,"agendado não conta como aberto");
assert.deepEqual(r.items.filter(i=>i.group==="open").map(i=>[i.key,i.count]),[["aceite",1],["preparo",1],["entrega",1]]);
assert.deepEqual(r.items.filter(i=>i.group==="watch").map(i=>i.key),["agendados","pausados","forcada"]);
assert.match(r.hint,/aguardam aceite/);
assert.equal(shiftClosing({orders:[],pausedProducts:null}).items[0].count,null,"cardápio não confirmado não vira zero");
console.log("OK: fechamento do turno");
