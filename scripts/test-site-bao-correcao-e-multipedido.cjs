"use strict";
// R16-S03: corrigir pessoas atualiza só as pessoas; uma mensagem com vários pedidos não perde nenhum.
const assert=require("node:assert/strict");
const {loadTs}=require("./lib/ts-module-loader.cjs");
const c=loadTs("src/lib/baoConversation.ts"),p=loadTs("src/lib/baoPeople.ts"),m=loadTs("src/lib/baoMultiIntent.ts");
const start=c.mergeBaoTurn(c.EMPTY_BAO_CONTEXT,"somos 4 pessoas, queremos combo até 100 reais");
assert.deepEqual([start.people,start.budget,start.comboOnly,start.terms],[4,100,true,[]],"“queremos” não é ingrediente");
for(const said of ["na verdade somos 2","na verdade são só 2","não, é pra duas","agora só 2 pessoas","quer dizer, 2","errei, somos dois","somos 2 e não 4","muda para 2","é só pra mim e minha esposa","vamos ser 2","corrigindo: duas pessoas","são 2","só duas","não somos 4, somos 2","4 não, 2"]){
  const {ctx,kind}=c.mergeBaoTurnWithKind(start,said);
  assert.deepEqual([ctx.people,ctx.budget,ctx.comboOnly,kind],[2,100,true,"change"],said);
}
// O que não é correção de pessoas continua não sendo.
for(const said of ["2","2 cocas","até 2 reais","quero 2 uai","são 20 reais","tira a cebola de 2"])assert.equal(p.readBaoPeopleCorrection(said),null,said);
const parts=(said)=>m.splitBaoIntents(said).length;
assert.equal(parts("cadê meu pedido? e quero um combo pra 4 pessoas até 100 reais, quanto é a entrega?"),3);
assert.equal(parts("quero um combo para 4 até 100 e quanto fica a entrega"),2);
assert.equal(parts("meu pix foi confirmado e qual o horário de vocês"),2);
assert.equal(parts("onde está meu pedido e quanto custa o uai"),2);
assert.equal(parts("tem entrega no centro? quero 2 uai"),2);
// Uma escolha só, mesmo com várias condições, não é repartida.
for(const one of ["somos 4, queremos combo até 100 reais","quero um lanche com bacon e cheddar","um uai e uma coca","quero lanche sem cebola. até 30 reais."])assert.equal(parts(one),1,one);
console.log("OK: correção de pessoas e pedidos múltiplos (R16-S03)");
