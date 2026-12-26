"use strict";
// Antes de cancelar, o Admin vê o que fica por fazer; nada é presumido sobre pagamento.
const assert=require("node:assert/strict"),fs=require("node:fs");
const {cancellationEffects:e}=require("./lib/ts-module-loader.cjs").loadTs("src/lib/cancellationEffects.ts");
assert.deepEqual(e({status:"Pendente",sourceSystem:"dfl_site",metodoPagamento:"pix"}),[],"Pix não confirmado não vira dinheiro recebido");
assert.match(e({status:"Em Produção",sourceSystem:"dfl_site",metodoPagamento:"pix",paymentStatus:"paid"}).join(" "),/não devolve o dinheiro.*cozinha/);
assert.match(e({status:"Saiu para Entrega"})[0],/entregando/);
assert.match(e({status:"Agendado"})[0],/agendado/);
assert(fs.readFileSync("src/components/layout/OrderCard.tsx","utf8").includes("cancellationEffects(pedido"));
console.log("OK: efeitos do cancelamento");
