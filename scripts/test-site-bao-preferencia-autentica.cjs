// Só vira preferência o que o cliente pediu: referência ("o dele") e ordem de conversa ("remover", "mostra")
// nunca filtram o cardápio, e retirar uma condição devolve as opções sem apagar o resto.
const assert=require("node:assert/strict"),{loadTs}=require("./lib/ts-module-loader.cjs");
const c=loadTs("src/lib/baoConversation.ts");
const menu=new Set(["queijo","presunto","bacon","frango","cebola","tomate","calabresa","ovo"]),known=(w)=>menu.has(w);
const say=(turns,ctx=c.EMPTY_BAO_CONTEXT)=>turns.reduce((a,t)=>c.mergeBaoTurnWithKind(a,t,known).ctx,ctx);

const references=["o dele","o dela também","o mesmo que o meu","igual ao deles","esse aí","aquele outro","pro meu pai o dele"];
const orders=["remover dele","mostra tudo","quero ver as opções","retira isso","pode exibir","esquece o que eu falei","lista pra mim"];
const start=say(["quero um combo até 40"]);
for(const t of [...references,...orders]){const n=say([t],start);assert.deepEqual(n.terms,[],`${t} -> ${n.terms}`);assert.deepEqual(n.excluded,[],`${t} -> ${n.excluded}`);assert.equal(n.budget,40,t);assert.equal(n.comboOnly,true,t);}
for(const t of references) assert.deepEqual(say([`combo com ${t}`]).terms,[],t);

// Retirar o teto, com qualquer verbo, mantém combo e retiradas.
const picked=say(["quero um combo até 40","o dele sem queijo e presunto"]);
for(const t of ["remover o teto","remove o limite","retira o orçamento","pode tirar o teto","desconsidera o preço","libera o limite","sem limite"]){
  const n=say([t],picked);assert.equal(n.budget,null,t);assert.equal(n.comboOnly,true,t);assert.deepEqual(n.excluded,["queijo","presunto"],t);assert.deepEqual(n.terms,[],t);
}
// Remoção seletiva e correção.
assert.deepEqual(say(["pode colocar queijo"],picked).excluded,["presunto"]);
assert.deepEqual(say(["não precisa tirar nada"],picked).excluded,[]);
assert.equal(say(["não precisa tirar nada"],picked).budget,40);
const all=say(["limpa os filtros"],picked);assert.deepEqual([all.excluded,all.budget,all.comboOnly],[[],null,false]);
assert.deepEqual(say(["retira o bacon"],say(["algo com bacon"])).terms,[]);
// Contexto já guardado com a palavra espúria se recupera sozinho.
assert.deepEqual(say(["sem limite"],{...picked,terms:["dele","remover"]}).terms,[]);
// Pedido de verdade continua valendo, inclusive o que o cardápio não tem.
assert.deepEqual(say(["lanche de calabresa até 30"]).terms,["calabresa"]);
assert.deepEqual(say(["tem jaca?"]).terms,["jaca"]);
assert.deepEqual(say(["jaca"]).terms,["jaca"]);
console.log("OK Bão: preferência só do que foi pedido");
