"use strict";
// R17 (continuidade): registros antigos, fala grudada no número, horário solto e motivo de falha no agendamento.
const assert=require("node:assert/strict"),fs=require("node:fs"),{loadTs}=require("./lib/ts-module-loader.cjs");
const f=loadTs("src/lib/fulfillment.ts"),g=loadTs("src/lib/preparationGaps.ts"),c=loadTs("src/lib/baoConversation.ts"),a=loadTs("src/lib/baoSchedule.ts"),n=loadTs("src/lib/scheduleNotice.ts");

assert.equal(f.fulfillmentOf("Retirada"),"pickup");assert.equal(f.fulfillmentOf("Entrega"),"delivery");assert.equal(f.fulfillmentOf(""),null);
assert.equal(f.withFulfillment({tipoEntrega:"Retirada"}).tipoEntrega,"pickup");
const base={itens:[{name:"Uai",quantity:1,price:24.99}],status:"Pronto",endereco:""};
for(const tipoEntrega of ["delivery","Entrega"]) assert(g.stageGate({...base,tipoEntrega},"Saiu para Entrega").blocked.length,`${tipoEntrega} sem endereço não despacha`);
assert.deepEqual(g.stageGate({...base,tipoEntrega:"Retirada"},"Finalizado").blocked,[],"retirada não pede endereço");
for(const file of ["src/hooks/useAdminOrders.ts","src/hooks/useCustomerOrders.ts","src/hooks/useLastCustomerOrder.ts","src/app/api/admin/orders/route.ts"])
  assert.match(fs.readFileSync(file,"utf8"),/withFulfillment\(/,`${file} lê registros antigos`);

let ctx=c.mergeBaoTurn(c.EMPTY_BAO_CONTEXT,"somos 4");
ctx=c.mergeBaoTurn(ctx,"somos2");assert.equal(ctx.people,2);assert.deepEqual(ctx.terms,[]);
ctx=c.mergeBaoTurn(ctx,"combo teto38");assert.equal(ctx.budget,38);assert.equal(ctx.comboOnly,true);assert.equal(ctx.people,2);
for(const [said,budget] of [["orçamento45",45],["max 52",52],["limite de 60 reais",60],["no máximo70",70]]) assert.equal(c.mergeBaoTurn(ctx,said).budget,budget,said);

const prev={day:"amanhã",time:"20h"};
for(const [said,time] of [["pras 21","21h"],["amanha as19","19h"],["novo horario 22h","22h"],["e às21h?","21h"],["marca 20h30 então","20h30"]]) assert.equal(a.readBaoSchedule(said,prev)?.time,time,said);
assert.equal(a.readBaoSchedule("sabado19h",prev)?.day,"sábado");
for(const said of ["somos 3","que horas vocês abrem amanhã?","o lanche de 21 reais"]) assert.equal(a.readBaoSchedule(said,prev),null,said);

assert.match(n.scheduleFailureNotice(new Error("SCHEDULE_SLOT_FULL"),"reschedule"),/lotar/);
assert.match(n.scheduleFailureNotice(new Error("UNAUTHORIZED"),"cancel"),/Entre de novo/);
assert.match(n.scheduleFailureNotice(new Error("SCHEDULE_UNAVAILABLE"),"cancel"),/cancelar agora.*preservado/);
const modal=fs.readFileSync("src/components/ui/OrdersModal.tsx","utf8");
assert.match(modal,/Confirmar \$\{scheduleHumanLabel\(scheduleChoice\)\}/,"reagendar pede confirmação");
assert.match(fs.readFileSync("src/components/ui/RedeliveryBox.tsx","utf8"),/current\.state === "declined" && note ===/,"repetir o mesmo recado recusado avisa o cliente");
console.log("OK: continuidade R17");
