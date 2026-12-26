// Bão: o que é do próprio cliente e da agenda publicada. Falta de leitura nunca vira "não há"; data sem publicação não se presume.
"use strict";
const assert=require("node:assert/strict");
const {loadTs}=require("./lib/ts-module-loader.cjs");
const m=loadTs("src/lib/baoMine.ts");
for(const [said,kind] of [["meus favoritos","favorites"],["cadê o que eu salvei?","favorites"],["qual meu endereço salvo","addresses"],["quantos pontos eu tenho","reward"],["quanto falta pro meu prêmio","reward"],
 ["o que está esgotado hoje","soldout"],["vocês abrem no natal?","date"],["que horas fecha amanhã","date"],["vai funcionar dia 7/9?","date"]]) assert.equal(m.parseBaoMine(said),kind,said);
for(const said of ["qual o endereço de vocês","como funciona a fidelidade","quero mudar meu endereço","um lanche com bacon","tem combo de natal?"]) assert.equal(m.parseBaoMine(said),null,said);
const now=new Date("2026-12-26T15:00:00Z");
assert.equal(m.specialDate("abre no natal?",now).date,"2027-12-25","já passou: vale o próximo");
assert.equal(m.specialDate("abre no ano novo?",now).date,"2027-01-01");
assert.equal(m.specialDate("abre amanhã?",now).date,"2026-12-27");
assert.equal(m.specialDate("abre dia 31/2?",now),null);
const nye=m.specialDate("abre na virada?",now);
assert(/não consegui conferir/i.test(m.baoDateAnswer(nye,null)));
assert(/ainda não publicou/.test(m.baoDateAnswer(nye,{confirmed:true,exceptions:[]})));
assert(/fechada/.test(m.baoDateAnswer(nye,{confirmed:true,exceptions:[{date:"2026-12-31",closed:true}]})));
assert(/das 18:00 às 21:00/.test(m.baoDateAnswer(nye,{confirmed:true,exceptions:[{date:"2026-12-31",closed:false,open:"18:00",close:"21:00"}]})));
const r=(x)=>m.baoRewardAnswer({signedIn:true,active:true,everyOrders:5,completed:3,...x});
assert(/3 pedidos concluídos. Faltam 2/.test(r({})));assert(/Falta 1 pedido /.test(r({completed:4})));
assert(/Não consegui conferir seus pedidos/.test(r({completed:null})));assert(/Entre na sua conta/.test(r({signedIn:false})));
assert(/não há programa/.test(r({active:false})));assert(/Não consegui conferir o programa/.test(r({active:null})));
console.log("OK Bão dados do cliente e datas");
