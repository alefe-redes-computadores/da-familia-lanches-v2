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
console.log("OK: momento do Pix");
