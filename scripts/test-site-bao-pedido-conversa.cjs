// Bão — o pedido da conversa: itens, quantidades, modalidade, orçamento, pessoas e correções, sobre QUALQUER cardápio.
// Usa um cardápio inventado (nomes e preços que não existem na loja) para provar que nada é decorado.
'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert'),ts=require('typescript');
const cache=new Map();
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);
  const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;
  new Function('module','exports','require',out)(m,m.exports,id=>id.startsWith('@/')?load('src/'+id.slice(2)+'.ts'):{});return m.exports;}
const bao=load('src/lib/baoPlan.ts');
const P=(id,name,price,extra={})=>({id,name,price,category:'tradicionais',description:'',disponivel:true,image:'',...extra});
const catalog=[
  P('jatoba','Jatobá',13,{removableIngredients:[{id:'cebola',label:'Cebola'}]}),
  P('ipe','Ipê',27),
  P('peroba','Peroba',21),
  P('guarana-lata','Guaraná Lata 350ml',7.5,{category:'bebidas'}),
  P('guarana-2l','Guaraná 2L',12,{category:'bebidas'}),
  P('combo-ipe','Combo Ipê',61,{category:'combos',bundleItems:[{productId:'ipe',quantity:2}]}),
  P('fora','Cedro',30,{disponivel:false}),
];
let plan=bao.EMPTY_BAO_PLAN;
const say=(t,shown=[])=>{const r=bao.readBaoPlanTurn(plan,t,catalog,shown);plan=r.plan;return r};
const lines=()=>plan.lines.map(l=>`${l.quantity}x${l.productId}${l.without.length?'-'+l.without.join('+'):''}`).join(',');
const total=()=>bao.quoteBaoPlan(plan,catalog).subtotal;

// Intenção composta e correção que só muda o que foi dito.
let r=say('quero 2 jatobá pra retirar, até 30');
assert.equal(r.intent,'quote');assert.equal(lines(),'2xjatoba');assert.equal(plan.mode,'pickup');assert.equal(plan.budget,30);assert.equal(total(),26);
r=say('corrige: só 1, e pra entregar');
assert.equal(r.intent,'correction');assert.equal(lines(),'1xjatoba');assert.equal(plan.mode,'delivery');assert.equal(plan.budget,30,'orçamento preservado');

// Conta com dois produtos, bebida escolhida pela embalagem, sem confundir com o combo que cita o nome.
plan=bao.EMPTY_BAO_PLAN;
r=say('quanto fica 3 jatobá e 2 guaraná lata?');
assert.equal(lines(),'3xjatoba,2xguarana-lata');assert.equal(total(),54);
r=say('mais 1 ipê');assert.equal(lines(),'3xjatoba,2xguarana-lata,1xipe','"mais" soma, não troca');
r=say('tira o guaraná');assert.equal(lines(),'3xjatoba,1xipe');
// "um deles sem cebola" separa uma unidade, sem mudar as outras.
r=say('um sem cebola');assert.equal(lines(),'2xjatoba,1xipe,1xjatoba-cebola');assert.equal(total(),66);
const q=bao.quoteBaoPlan(plan,catalog);assert.deepEqual(q.rows[2].removable,['cebola']);
// Pessoas e preço por pessoa; a mudança de pessoas não zera o pedido.
r=say('somos 3 pessoas');assert.equal(plan.people,3);assert.equal(r.intent,'correction');
r=say('quanto fica por pessoa?');assert.equal(r.intent,'per_person');assert.equal(bao.quoteBaoPlan(plan,catalog).perPerson,22);
// Orçamento estourado é dito pelo valor, não escondido.
r=say('até 50');assert.equal(bao.quoteBaoPlan(plan,catalog).overBudget,16);
// "Esquece a entrega, vou buscar" não reinicia nada.
r=say('esquece a entrega, vou buscar');assert.equal(plan.mode,'pickup');assert.equal(plan.lines.length,3);

// "Quanto fica X e Y?" é conta nova: não soma ao que já havia. Bebida pedida depois acompanha.
plan=bao.EMPTY_BAO_PLAN;
say('2 jatobá e 2 guaraná lata');r=say('quanto fica 3 peroba e 1 guaraná lata?');assert.equal(lines(),'3xperoba,1xguarana-lata');
r=say('quero 2 guaraná 2l');assert.equal(lines(),'3xperoba,1xguarana-lata,2xguarana-2l');
r=say('quero 1 ipê');assert.equal(lines(),'1xipe','outro lanche sem "mais" troca o pedido');
r=say('e 1 jatobá');assert.equal(lines(),'1xipe,1xjatoba');

// Comparação com nomes inéditos.
plan=bao.EMPTY_BAO_PLAN;
r=say('qual a diferença entre o ipê e o peroba?');assert.equal(r.intent,'compare');assert.deepEqual(r.compare,['ipe','peroba']);
// Referência ao que foi mostrado.
r=say('2 jatobá');r=say('e o primeiro também',['ipe','peroba']);assert.equal(lines(),'2xjatoba,1xipe');
// Nome que serve a dois itens vira pergunta, não chute.
plan=bao.EMPTY_BAO_PLAN;
r=say('2 guaraná');assert(r.ambiguous&&r.ambiguous.options.length===2,'guaraná: lata ou 2 L');assert.equal(plan.lines.length,0);
// Item esgotado não entra; pergunta comum não vira pedido.
r=say('2 cedro');assert.equal(plan.lines.length,0);
for(const t of ['o que vem no ipê?','jatobá','tem promoção?','cadê meu pedido?','obrigado','quanto custa o ipê?']){r=say(t);assert.equal(r.intent,null,t+' segue a conversa normal');}
// Erro de digitação em nome.
r=say('quero 2 jatoba e 1 perobo');assert.equal(lines(),'2xjatoba,1xperoba');
console.log('OK bao pedido da conversa');
