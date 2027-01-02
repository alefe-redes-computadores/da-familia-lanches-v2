// S19-R03: correções sucessivas, linguagem informal e composição de grupo. Frases variadas, sem resposta fixa.
const assert=require("node:assert/strict"),{loadTs}=require("./lib/ts-module-loader.cjs");
const c=loadTs("src/lib/baoConversation.ts"),people=loadTs("src/lib/baoPeople.ts");
const say=(turns,ctx=c.EMPTY_BAO_CONTEXT)=>turns.reduce((acc,t)=>c.mergeBaoTurn(acc,t),ctx);

// Retirar uma condição dita antes.
let ctx=say(["quero um combo até 80"]);
for(const t of ["não quero mais combo","tira o combo","não precisa ser combo","esquece o combo"]) assert.equal(say([t],ctx).comboOnly,false,t);
for(const t of ["sem limite de preço","tira o limite","não quero limite","pode passar disso"]) assert.equal(say([t],ctx).budget,null,t);
ctx=say(["somos 3, até 90, com bebida"]);
for(const t of ["não precisa de bebida","tira a bebida","esquece a bebida","não quero mais refrigerante","sem bebida"]){const n=say([t],ctx);assert.equal(n.withDrink,false,t);assert.ok(!n.drinksOnly,`${t} não vira pedido de bebida`);assert.equal(n.budget,90,t);assert.equal(n.people,3,t);}
ctx=say(["3 pessoas, 90 reais, sem cebola, com coca"]);
for(const t of ["esquece a cebola","pode colocar cebola","pode deixar a cebola","volta a cebola","pode vir com cebola","pode por cebola mesmo"]){const n=say([t],ctx);assert.deepEqual(n.excluded,[],t);assert.equal(n.budget,90,t);assert.ok(!n.terms.some(w=>/colocar|deixar|volta|cebola/.test(w)),`${t} -> ${n.terms}`);}
for(const t of ["esquece a coca","tira a coca"]){const n=say([t],ctx);assert.equal(n.budget,90,t);assert.deepEqual(n.excluded,["cebola"],t);assert.ok(!n.terms.includes("coca"),t);}

// Grupo dito por composição.
for(const [t,n] of [["somos eu e mais 2",3],["eu, minha esposa e 2 crianças",4],["duas pessoas e uma criança",3],["somos um casal",2],["um casal e dois filhos",4],["eu e meus 3 amigos",4],["somos 5",5]]) assert.equal(people.readBaoPeople(t),n,t);
for(const t of ["quero 2 lanches","um lanche e uma coca","combo casal"]) assert.equal(people.readBaoPeople(t),t==="combo casal"?null:null,t);
ctx=say(["somos 4"]);
assert.equal(say(["agora só eu"],ctx).people,1);
assert.equal(say(["mais 1 pessoa"],ctx).people,5);
assert.equal(say(["chegou mais dois"],ctx).people,6);
assert.equal(say(["vai uma pessoa a menos"],ctx).people,3);

// Vale o valor corrigido, não o negado.
assert.equal(say(["menos de 50 não, até 70"],say(["até 50"])).budget,70);
assert.equal(say(["50 reais não, 65 reais"],say(["somos 2"])).budget,65);
console.log("ok site-bao-correcoes-sucessivas");

// Dinheiro como se fala, variação do limite, troca, retorno de assunto e várias restrições de uma vez.
for(const [t,v] of [["to com 40 conto",40],["quero gastar no máximo cinquenta",50],["não tenho mais que 35",35],["não passa de quarenta e cinco",45],["até 60 pila",60]]) assert.equal(say([t],say(["somos 2"])).budget,v,t);
ctx=say(["somos 3 até 60"]);
for(const [t,v] of [["pode aumentar 10 reais",70],["sobe mais 5",65],["diminui 8 reais",52],["aumenta pra 90",90]]) assert.equal(say([t],ctx).budget,v,t);
const plan=loadTs("src/lib/baoPlan.ts");
assert.equal(plan.readBaoBudget("aumenta 10 reais"),null,"variação não vira limite de 10");
assert.equal(plan.readBaoBudget("pode gastar no máximo cinquenta"),50);
ctx=say(["sem pimenta nem maionese"]);assert.deepEqual(ctx.excluded,["pimenta","maionese"]);
assert.deepEqual(say(["agora pode maionese"],ctx).excluded,["pimenta"]);
ctx=say(["combo pra 4 com coca até 100"]);
let n=say(["troca a coca por guaraná"],ctx);assert.equal(n.budget,100);assert.equal(n.comboOnly,true);assert.equal(n.people,4);assert.deepEqual(n.terms,["guarana"]);
assert.equal(say(["e se for só eu?"],ctx).people,1);
ctx=say(["quero algo pra 3 até 75 sem cebola"]);
assert.equal(say(["esquece o valor"],ctx).budget,null);
n=say(["agora quero só bebida","volta pro lanche"],ctx);assert.equal(n.budget,75);assert.equal(n.people,3);assert.deepEqual(n.excluded,["cebola"]);assert.ok(!n.drinksOnly&&n.sandwichOnly);
console.log("ok site-bao-correcoes-sucessivas (dinheiro e trocas)");

// Parecer do Muse (84b06f1): correção composta. Várias formas de dizer a mesma coisa.
for(const turns of [
 ["somos 4","na verdade somos 2, teto 38, com bebida, sem queijo e sem presunto"],
 ["somos 4 pessoas até 80","correção 2 teto38 bebida sem queijo presunto"],
 ["somos 4","agora 2 pessoas, no máximo 38 reais, quero refri, nada de queijo nem presunto"],
 ["somos 4 até 38","corrigindo: dois, com uma bebida e tira queijo e presunto"],
 ["quatro pessoas","é só pra mim e minha esposa, 38 conto, com refrigerante, sem queijo, presunto"],
 ["somos 4","são 2 e o teto é 38","com bebida","sem queijo","e sem presunto"],
]){const x=say(turns);assert.deepEqual([x.people,x.budget,x.withDrink,x.excluded,x.terms],[2,38,true,["queijo","presunto"],[]],turns.join(" | "));}
assert.equal(say(["agora um lanche até 20"],say(["somos 4"])).people,4,"item não vira número de pessoas");
console.log("ok site-bao-correcoes-sucessivas (composta)");

const {splitBaoIntents}=loadTs('src/lib/baoMultiIntent.ts');
for(const t of ["correção 2 teto38 bebida sem queijo presunto, aceitam pix?","somos 2 até 38 sem queijo e posso pagar no pix?"]){const parts=splitBaoIntents(t);assert.equal(parts.length,2,"pedido corrigido e pergunta do Pix: "+t);assert.match(parts[1],/pix/i);}
console.log("ok site-bao-correcoes-sucessivas (com pergunta do Pix)");
