"use strict";
// Regra do dono (28/12/2026): Pix antecipado só sai confirmado; Pix na entrega sai com o recebimento pendente.
const assert=require("node:assert/strict"),fs=require("node:fs"),{loadTs}=require("./lib/ts-module-loader.cjs");
const g=loadTs("src/lib/preparationGaps.ts"),m=loadTs("src/lib/baoMoments.ts"),p=loadTs("src/lib/pixMoment.ts");
const base={sourceSystem:"dfl_site",itens:[{name:"Uai",quantity:1,price:24.99}],status:"Pronto",tipoEntrega:"delivery",endereco:"Rua das Flores, 10 - Centro",metodoPagamento:"pix"};
const blocks=(extra,next)=>g.stageGate({...base,...extra},next).blocked.includes(g.PIX_UNCONFIRMED);

assert(blocks({pixMoment:"antecipado"},"Saiu para Entrega"),"antecipado sem confirmação não despacha");
assert(!blocks({pixMoment:"antecipado"},"Em Produção"),"o preparo não espera o Pix");
assert(!blocks({pixMoment:"antecipado",isPaid:true},"Saiu para Entrega"),"confirmado segue");
assert(!blocks({pixMoment:"antecipado",paymentStatus:"paid"},"Saiu para Entrega"));
assert(!blocks({pixMoment:"entrega"},"Saiu para Entrega"),"Pix na entrega sai pendente");
assert(!blocks({},"Saiu para Entrega"),"pedido sem a escolha não é presumido antecipado");
assert(!blocks({pixMoment:"antecipado",metodoPagamento:"dinheiro"},"Saiu para Entrega"),"outras formas não mudam");
assert(blocks({pixMoment:"antecipado",tipoEntrega:"Retirada"},"Finalizado"),"retirada antecipada só é entregue confirmada");
assert(!blocks({pixMoment:"antecipado",status:"Saiu para Entrega"},"Finalizado"),"quem já saiu pode ser encerrado");
assert.equal(p.pixMomentOf({metodoPagamento:"cartao",pixMoment:"antecipado"}),null);
assert.equal(m.isPixPaymentPending({...base,pixMoment:"entrega"}),false,"na entrega não cobra antes");
assert.equal(m.isPixPaymentPending({...base,pixMoment:"antecipado"}),true);

const read=(f)=>fs.readFileSync(f,"utf8");
assert.match(read("src/app/api/orders/route.ts"),/isPixMoment\(incoming\.pixMoment\)/,"servidor só grava valores conhecidos");
assert.match(read("src/components/checkout/useCheckoutForm.ts"),/useState<PixMoment \| "">\(""\)/,"sem pré-seleção");
assert.match(read("src/lib/integration/orderEvents.ts"),/pixMoment/,"a escolha vai ao Entregas");
assert.match(read("src/app/api/admin/orders/confirm-pix/route.ts"),/synced&&notify===true/,"aviso ao cliente continua sob a chave");
// Troca a pedido do cliente: só o momento, só enquanto pendente e compatível com a etapa.
const c=loadTs("src/lib/pixMomentChange.ts");
const order=(extra)=>({...base,...extra});
assert.equal(c.pixMomentRefusal(order({pixMoment:"antecipado"}),"entrega"),null);
assert.equal(c.pixMomentRefusal(order({pixMoment:"entrega"}),"antecipado"),null,"antes de sair pode exigir antes");
assert.equal(c.pixMomentRefusal(order({pixMoment:"entrega",status:"Saiu para Entrega"}),"antecipado"),"left");
for(const event of ["delivery.out_for_delivery","delivery.position_changed","delivery.next_stop"])assert.equal(c.pixMomentRefusal(order({pixMoment:"entrega",deliveryTrackingEvent:event}),"antecipado"),"left","rota iniciada no Entregas");
assert.equal(c.pixMomentRefusal(order({pixMoment:"entrega",deliveryTrackingEvent:"delivery.assigned"}),"antecipado"),null,"só vinculada à rota ainda não saiu");
assert.equal(c.pixMomentRefusal(order({pixMoment:"antecipado",isPaid:true}),"entrega"),"paid","confirmado nunca vira pendente");
assert.equal(c.pixMomentRefusal(order({status:"Finalizado"}),"entrega"),"finished");
assert.equal(c.pixMomentRefusal(order({metodoPagamento:"dinheiro"}),"entrega"),"not_pix");
const route=read("src/app/api/admin/orders/pix-moment/route.ts");
assert.match(route,/await isPixOperator\(actor\)/,"autoridade no servidor (produção: só permanente; conta de teste só na HML, mandato de 29/12)");
assert.match(route,/byUid: uid, byName: name/,"histórico com responsável");
assert.match(route,/paymentMomentOnly: true/);
assert.doesNotMatch(route,/isPaid|paymentStatus|total:/,"a troca não mexe em valor nem em situação do pagamento");
assert.match(read("src/lib/integration/server/messagingProjection.ts"),/paymentMomentOnly === true\) return null/,"sem aviso repetido de etapa");
// Pedido antigo sem momento (cenários 1001/1004 do parecer): aceite e conclusão pedem conferência; nada vira pago nem trava de vez.
{const gate=(extra,next)=>g.stageGate({...base,pixMoment:undefined,...extra},next),has=(x)=>x.pending.includes(g.PIX_MOMENT_UNKNOWN);
for(const [extra,next] of [[{status:"Pendente"},"Aceito"],[{status:"Pronto"},"Saiu para Entrega"],[{status:"Saiu para Entrega"},"Finalizado"],[{status:"Pronto",tipoEntrega:"pickup"},"Finalizado"]]){
  assert(has(gate(extra,next)),"pede conferência: "+next);
  assert(!gate(extra,next).blocked.includes(g.PIX_MOMENT_UNKNOWN),"não é bloqueio definitivo: "+next);}
for(const extra of [{isPaid:true},{pixMoment:"entrega"},{pixMoment:"antecipado"},{metodoPagamento:"cartao"},{stageConfirmedGaps:[g.PIX_MOMENT_UNKNOWN]}])
  assert(!has(gate({status:"Pendente",...extra},"Aceito")),"não pergunta: "+JSON.stringify(extra));
const accept=fs.readFileSync("src/app/api/admin/orders/accept/route.ts","utf8");
assert(/pixMomentPending\(complete\)/.test(accept)&&accept.indexOf("pixMomentPending(complete)")<accept.indexOf("tx.update(ref"),"o servidor do aceite confere antes de gravar");}
console.log("OK: momento do Pix");

// Compra nova em Pix sem o momento é recusada pelo servidor, depois da recuperação de pedido já gravado.
{const route=read("src/app/api/orders/route.ts");
 const required=route.indexOf('throw new Error("PAYMENT_PIX_MOMENT_REQUIRED")');
 assert(required>route.indexOf("if (existingOrder.exists)"),"a repetição de pedido antigo não é invalidada");
 assert(required<route.indexOf("tx.create(")||required<route.indexOf("tx.set("),"recusa antes de gravar");}
