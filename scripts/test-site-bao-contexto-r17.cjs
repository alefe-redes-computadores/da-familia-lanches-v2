"use strict";
// R17-S05: o que muda na conversa vale dali em diante; fala de conversa não vira ingrediente.
const assert=require("node:assert/strict"),{loadTs}=require("./lib/ts-module-loader.cjs");
const c=loadTs("src/lib/baoConversation.ts"),p=loadTs("src/lib/baoPlan.ts"),s=loadTs("src/lib/baoSimulation.ts"),a=loadTs("src/lib/baoSchedule.ts");
let ctx={...c.EMPTY_BAO_CONTEXT,people:4,budget:80};
ctx=c.mergeBaoTurn(ctx,"e se eu tiver só 40?");
assert.equal(ctx.budget,40);assert.deepEqual(ctx.terms,[],"\"tiver\" não é ingrediente");assert.equal(ctx.people,4);
assert.equal(p.readBaoBudget("e se eu tiver só 40?"),40);
ctx=c.mergeBaoTurn(ctx,"somos 6 agora");assert.equal(ctx.people,6);assert.equal(ctx.budget,40);
ctx=c.mergeBaoTurn(ctx,"pode ser até 150");assert.equal(ctx.budget,150);assert.equal(ctx.people,6);

const item=(id,price,more={})=>({id,name:id,price,category:"lanches",disponivel:true,description:"",...more});
const singles=[item("a",11),item("b",13),item("c",14),item("d",20)];
const plan=s.recomposeBaoGroup(2,80,singles);
assert(s.isBaoComposed(plan));assert.equal(plan.lines.reduce((n,l)=>n+l.quantity,0),2);
const six=s.recomposeBaoGroup(6,40,singles);
assert.equal(six.lines.reduce((n,l)=>n+l.quantity,0),6,"acima do limite mostra para 6, não repete a de 2");
assert.equal(six.budget,40);
const other=s.recomposeBaoGroup(2,80,singles,[],plan.lines.map(l=>l.productId));
assert(other.lines.every(l=>!plan.lines.some(x=>x.productId===l.productId)),"outra opção é outra");
assert(!s.isBaoComposed({...plan,lines:[{productId:"d",quantity:1,without:[]}]}),"item escolhido pelo cliente não é refeito");

const first=a.readBaoSchedule("quero agendar para amanhã às 20h",null);
assert.deepEqual(first,{day:"amanhã",time:"20h"});
assert.deepEqual(a.readBaoSchedule("melhor às 21h",first),{day:"amanhã",time:"21h"});
assert.deepEqual(a.readBaoSchedule("e sábado?",{day:"amanhã",time:"21h"}),{day:"sábado",time:"21h"});
assert.equal(a.readBaoSchedule("somos 3",first),null);
assert.equal(a.readBaoSchedule("que horas vocês abrem amanhã?",null),null);
assert.equal(a.readBaoSchedule("melhor às 21h",null),null);
assert.equal(a.readBaoSchedule("quero cancelar meu agendamento",null),null);
assert.doesNotMatch(a.baoScheduleReply(first),/agendado|marcado com sucesso/i,"nunca diz que marcou");
console.log("OK: contexto do Bão na mesma conversa");
