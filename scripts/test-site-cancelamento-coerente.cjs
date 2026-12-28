"use strict";
// R17-S01/S06: quem cancelou, quando e por quê é o mesmo registro para o cliente e para a loja; agendado nasce com data.
const assert=require("node:assert/strict"),fs=require("node:fs"),{loadTs}=require("./lib/ts-module-loader.cjs");
const c=loadTs("src/lib/orderCancellation.ts");
const at="2030-01-10T22:05:00.000Z"; // 19:05 na loja
const mine={status:"Cancelado",cancelledBy:"customer",cancelledAt:at,cancelReasonCode:"customer_request",cancelPublicMessage:c.cancellationPublicMessage("customer_request")};
const customer=c.cancellationDisplay(mine),store=c.cancellationDisplay(mine,"store");
assert.equal(customer.label,"Cancelado por você");assert.match(customer.text,/10\/01 às 19:05/);
assert.equal(store.label,"Cancelado pelo cliente");assert.match(store.text,/10\/01 às 19:05/);
// Registro antigo, sem motivo nem cancelledAt: a hora vem do histórico; nunca "sem motivo" nem "fale com a loja".
const old={cancelledBy:"customer",statusHistory:[{status:"Agendado"},{status:"Cancelado",at:{toMillis:()=>Date.parse(at)}}]};
for(const audience of ["customer","store"]){const view=c.cancellationDisplay(old,audience);assert.match(view.text,/19:05/);assert.doesNotMatch(view.label+view.text,/motivo|fale com a loja/i);}
assert.doesNotMatch(c.cancellationDisplay({cancelledBy:"customer"}).text,/ em /,"sem registro de hora, não inventa");
assert.equal(c.cancellationDisplay({cancelReasonCode:"store_closed"}).label,"Motivo do cancelamento","cancelamento da loja segue igual");
assert.equal(c.cancellationDisplay({},"store").label,"Motivo não informado");
const card=fs.readFileSync("src/components/layout/OrderCard.tsx","utf8");
assert(/!inspector && \(\s*<p className=\{styles\.cancelLine\}/.test(card),"o cartão da loja no celular também mostra quem cancelou");
const orders=loadTs("src/lib/hmlSeed/policy.ts").buildOrders(Date.parse(at),"conta-teste-1");
const scheduled=orders.filter(o=>o.data.status==="Agendado");
assert(scheduled.length&&scheduled.every(o=>/^\d{4}-\d{2}-\d{2}T20:00:00-03:00$/.test(o.data.scheduledFor)&&o.data.scheduledLabel),"agendado sintético tem data e horário");
assert(orders.filter(o=>o.data.status!=="Agendado").every(o=>!o.data.scheduledFor));
console.log("OK: cancelamento coerente entre cliente e loja; agendado com data");
