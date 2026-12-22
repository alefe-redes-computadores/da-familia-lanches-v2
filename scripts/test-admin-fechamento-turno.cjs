"use strict";
// Fechamento do turno: pendências reais primeiro; agendado e item pausado são lembretes, não bloqueio.
const assert=require("node:assert/strict");
const {shiftClosing}=require("./lib/ts-module-loader.cjs").loadTs("src/lib/shiftClosing.ts");
const o=(status,extra={})=>({id:Math.random().toString(36),status,...extra});
assert.deepEqual(shiftClosing({orders:[o("Finalizado"),o("Cancelado")],pausedProducts:0}),[]);
const r=shiftClosing({orders:[o("Pendente"),o("Pendente",{acceptedAt:"2026-12-22T10:00:00Z"}),o("Saiu para Entrega"),o("Agendado",{formaPagamento:"pix"})],pausedProducts:2,storeMode:"force_open"});
assert.deepEqual(r.filter(i=>i.blocking).map(i=>i.key),["aceite","preparo","entrega"]);
assert.deepEqual(r.filter(i=>!i.blocking).map(i=>i.key),["agendados","pausados","forcada"]);
assert.equal(r[0].label,"1 pedido aguardando aceite");
assert.equal(r.find(i=>i.key==="pausados").label,"2 itens pausados no cardápio");
console.log("OK: fechamento do turno");
