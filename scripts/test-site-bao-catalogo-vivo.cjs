"use strict";
// Bão — conhecimento vivo: o motor determinístico acompanha o catálogo (preço, disponibilidade) e nunca inventa produto.
const assert=require("node:assert/strict");
const {loadTs}=require("./lib/ts-module-loader.cjs");
const rec=loadTs("src/lib/dflAssistRecommendations.ts");
const mk=(id,name,price,extra={})=>({id,name,price,category:"lanches",description:"Pão, carne e queijo",disponivel:true,...extra});
const base=[mk("a","X-Burger da Casa",20),mk("b","X-Frango Cremoso",18),mk("c","Combo Família Burger",60,{description:"Combo com 4 lanches e bebida"})];
const names=(cat,q,req={})=>rec.recommendDFLProducts(cat,{query:q,...req}).map(r=>r.product.name);
// 1) resultados vêm só do catálogo informado
const inicial=names(base,"burger");
assert(inicial.includes("X-Burger da Casa"),"acha produto existente");
assert(!names(base,"pizza de camarão").some(n=>/pizza|camar/i.test(n)),"não inventa produto inexistente");
// 2) preço mudou: orçamento passa a refletir o preço novo, sem cache velho
const caro=base.map(p=>p.id==="a"?{...p,price:35}:p);
assert(names(base,"burger",{budget:25}).includes("X-Burger da Casa"),"antes: cabe no orçamento");
assert(!names(caro,"burger",{budget:25}).includes("X-Burger da Casa"),"depois do reajuste: não cabe mais");
const r=rec.recommendDFLProducts(caro,{query:"burger"}).find(x=>x.product.id==="a");
assert.equal(r.estimatedProductTotal,35,"total usa o preço atual do catálogo");
// 3) disponibilidade mudou: pausado some da recomendação; volta quando reativado
const pausado=base.map(p=>p.id==="a"?{...p,disponivel:false}:p);
assert(!names(pausado,"burger").includes("X-Burger da Casa"),"produto esgotado não é recomendado");
assert(names(base,"burger").includes("X-Burger da Casa"),"reativado volta a aparecer");
// 4) escolhas e restrições do cliente preservadas (apenas combos / exclusões)
assert(names(base,"burger",{onlyCombos:true}).every(n=>/combo/i.test(n)),"filtro de combos respeitado");
// 5) catálogo vazio: nada a recomendar (sem inventar)
assert.equal(rec.recommendDFLProducts([],{query:"burger"}).length,0,"catálogo vazio não gera sugestão");
// 6) acompanhamento: só o que a conta informa; Pix pendente nunca vira "pago"; previsão nunca é inventada
const ord=loadTs("src/lib/baoOrderStatus.ts");
const q=ord.parseBaoOrderQuestion("meu pix caiu?");
assert.equal(q&&q.kind,"payment");
const pend={id:"ped123456",status:"Pendente",sourceSystem:"dfl_site",metodoPagamento:"pix",pixMoment:"antecipado",tipoEntrega:"delivery"};
const a=ord.describeBaoOrders(q,{loading:false,stale:false,error:"",orders:[pend]});
assert(a.lines.join(" ").includes("não consta como confirmado"),"Pix pendente não é dado como pago");
// R19 (dono, 29/12): sem antecipação é na entrega, sem pagamento registrado.
assert(ord.describeBaoOrders(q,{loading:false,stale:false,error:"",orders:[{...pend,pixMoment:undefined}]}).lines.join(" ").includes("não há pagamento registrado"),"Pix na entrega não é dado como pago");
assert(!/confirmado no pedido/.test(a.lines.join(" ")),"sem confirmação falsa");
const paga=ord.describeBaoOrders(q,{loading:false,stale:false,error:"",orders:[{...pend,isPaid:true}]});
assert(/pagamento confirmado no pedido/.test(paga.lines.join(" ")),"pago confirma apenas quando o pedido informa");
const eta=ord.describeBaoOrders({kind:"status",asksEta:true},{loading:false,stale:false,error:"",orders:[pend]});
assert(/ainda não tem um horário confirmado/.test(eta.lines.join(" ")),"não inventa previsão");
const outraConta=ord.describeBaoOrders({kind:"status",asksEta:false},{loading:false,stale:false,error:"",orders:[]});
assert.equal(outraConta.state,"empty","conta sem pedidos não enxerga pedidos de outros clientes");
const incerto=ord.describeBaoOrders(q,{loading:false,stale:true,error:"",orders:[pend]});
assert.equal(incerto.state,"limited","dado desatualizado não é apresentado como atual");
console.log("Bão catálogo vivo: preço, disponibilidade, combos e produto inexistente verificados.");
