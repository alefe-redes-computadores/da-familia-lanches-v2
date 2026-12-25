// Bão — o pedido da conversa: itens, quantidades, modalidade, orçamento, pessoas e correções, sobre QUALQUER cardápio.
// Usa um cardápio inventado (nomes e preços que não existem na loja) para provar que nada é decorado.
'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert'),ts=require('typescript');
const cache=new Map();
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);
  const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;
  new Function('module','exports','require',out)(m,m.exports,id=>id.startsWith('@/')?load('src/'+id.slice(2)+'.ts'):id.startsWith('.')?load(path.join(path.dirname(file),id)+'.ts'):{});return m.exports;}
const bao=load('src/lib/baoPlan.ts');
const P=(id,name,price,extra={})=>({id,name,price,category:'tradicionais',description:'',disponivel:true,image:'',...extra});
const catalog=[
  P('jatoba','Jatobá',13,{removableIngredients:[{id:'cebola',label:'Cebola'}]}),
  P('ipe','Ipê',27),
  P('peroba','Peroba',21),
  P('guarana-lata','Guaraná Lata 350ml',7.5,{category:'bebidas'}),
  P('guarana-2l','Guaraná 2L',12,{category:'bebidas'}),
  P('combo-duo','Combo Duo Especial',44,{category:'combos'}),
  P('duo','Duo',9,{category:'especiais'}),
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
r=say('quero 2 cedro');assert(r.ambiguous.unknown,'avisa que não achou e oferece o que há');
r=say('o que vem no ipê?');assert.equal(r.intent,null,'pergunta não é resposta à dúvida');
plan=bao.EMPTY_BAO_PLAN;
plan=bao.EMPTY_BAO_PLAN;
for(const t of ['o que vem no ipê?','jatobá','tem promoção?','cadê meu pedido?','obrigado']){r=say(t);assert.equal(r.intent,null,t+' segue a conversa normal');}
// Preço perguntado de qualquer jeito, com adicional, sem mexer no pedido.
plan=bao.EMPTY_BAO_PLAN;
for(const t of ['quanto custa o ipê?','o peroba ta quanto hein','qto ta o jatoba','qual o valor do ipê']){r=say(t);assert.equal(r.intent,'price',t);}
r=say('quanto sai o ipê com bacon?');assert.deepEqual(r.price,{productId:'ipe',extra:['bacon']});assert.equal(plan.lines.length,0);
// Categoria não é nome de item; dúvida num item não apaga os claros; "um sem" vale só para uma unidade.
r=say('quero um tradicionais sem bacon');assert.equal(r.intent,null);
r=say('quero um especial sem bacon com cheddar');assert.equal(r.intent,null,'"especial" é o grupo, não o nome');
r=say('me ve 2 ipê e um guaraná');assert.equal(lines(),'2xipe');assert(r.ambiguous,'pergunta qual guaraná');
plan=bao.EMPTY_BAO_PLAN;
r=say('quero 2 jatobá e um sem cebola');assert.equal(lines(),'1xjatoba,1xjatoba-cebola');

// Tamanho dito acompanha o nome; nome de vários itens mostra os preços.
r=say('quanto sai o guaraná 2l?');assert.equal(r.price.productId,'guarana-2l');
r=say('quanto custa o guaraná?');assert.equal(r.price.options.length,2);
// Composição de restrições: o que já vem, o que dá para adicionar e o que pode retirar.
const extra=[{name:'Cheddar cremoso',price:4}];
const menu=[P('a','Açaí Burger',20,{category:'artesanais',description:'hambúrguer e bacon',removableIngredients:[{id:'bacon',label:'Bacon'}]}),P('b','Buriti Burger',22,{category:'artesanais',description:'hambúrguer e bacon'})];
const builds=bao.baoBuildOptions(menu,()=>extra,['artesanal','cheddar'],['bacon']);
assert.deepEqual(builds.map(x=>[x.product.id,x.total,x.add.length,x.remove]),[['a',24,1,['Bacon']]],'só quem permite retirar e adicionar');
assert.deepEqual(bao.baoBuildOptions(menu,()=>[{name:'Hambúrguer Artesanal',price:8}],['artesanal'],[]).map(x=>x.product.id),[],'grupo não vira adicional');
assert.deepEqual(bao.baoBuildOptions(menu,()=>[],['cheddar'],[]),[],'sem adicional autorizado, não inventa');

// Busca "sem X": separa composição sem o item de quem deixa retirar; item sem composição fica fora.
const cs=load('src/lib/catalogSearch.ts');
const comp=(...i)=>({description:i.join(', '),detailsItems:i});
const vit=[P('a','Aroeira',20,comp('pão','hambúrguer','queijo')),P('b','Braúna',22,{...comp('pão','hambúrguer','cebola'),removableIngredients:[{id:'cebola',label:'Cebola'}]}),P('c','Canela',23,comp('pão','hambúrguer','cebola')),P('d','Dandá',9,{description:'pão e hambúrguer'})];
const split=cs.restrictionSearch(vit,'hamburguer sem cebola');assert.deepEqual([split.free.map(x=>x.id),split.removable.map(x=>x.id)],[['a'],['b']]);
assert.equal(cs.restrictionSearch(vit,'aroeira'),null);

// Mudou de assunto: "até 70" volta a ser busca, sem mexer no pedido combinado.
plan=bao.EMPTY_BAO_PLAN;say('2 jatobá');
assert.equal(bao.readBaoPlanTurn(plan,'e até 70 reais',catalog,[],false).intent,null);
assert.equal(bao.readBaoPlanTurn(plan,'e até 70 reais',catalog,[],true).intent,'correction');

// ER12: a mesma leitura do pedido monta andamento, itens e pagamento, sem inventar confirmação.
{const mod=load('src/lib/baoOrderStatus.ts');
 assert.equal(mod.parseBaoOrderQuestion('o que eu pedi mesmo?').kind,'details');
 const card=mod.baoOrderCard({id:'x1001',status:'Saiu para Entrega',metodoPagamento:'pix',taxaEntrega:5,total:64.99,itens:[{name:'Combo',quantity:1,price:59.99}]});
 assert.equal(card.items[0].total,59.99);assert.equal(card.fee,5);assert.equal(card.payment.ok,false);assert.notEqual(card.payment.title,"Pix confirmado","forma escolhida não vira pagamento");
 assert.equal(mod.describeBaoOrders({kind:'details',asksEta:false},{loading:false,stale:false,error:'',orders:[]}).card,undefined);}

// Pedido por número e cancelamento procuram no histórico e mostram só o recado público.
const st=load('src/lib/baoOrderStatus.ts');
let ask=st.parseBaoOrderQuestion('cadê o pedido 1013?');assert.equal(ask.code,'1013');
assert.equal(st.parseBaoOrderQuestion('meu pedido foi cancelado por que?').cancelled,true);
const src={loading:false,stale:false,error:'',orders:[{id:'HML-1013',status:'Cancelado',cancelReasonCode:'high_demand',internalNote:'segredo'},{id:'HML-1004',status:'Saiu para Entrega',tipoEntrega:'pickup'}]};
let ans=st.describeBaoOrders(ask,src);assert(/cancelado/i.test(ans.title)&&/mais pedidos/.test(ans.text));assert(!JSON.stringify(ans).includes('segredo'));
ans=st.describeBaoOrders(st.parseBaoOrderQuestion('cadê o pedido 1004?'),src);assert(!/caminho|saiu/i.test(ans.title+ans.text),'retirada nunca está a caminho: '+ans.title);
assert.equal(st.describeBaoOrders(st.parseBaoOrderQuestion('cadê o pedido 9999?'),src).state,'empty');

// Erro de digitação em nome.
r=say('quero 2 jatoba e 1 perobo');assert.equal(lines(),'2xjatoba,1xperoba');
console.log('OK bao pedido da conversa');

// "2 bebidas" sem dizer qual: nunca some da conta em silêncio; o Bão pergunta.
{const r=bao.readBaoPlanTurn(bao.EMPTY_BAO_PLAN,'quanto fica 3 jatobá e 2 refrigerantes?',catalog);
assert.deepEqual(r.plan.lines.map(l=>l.quantity+'x'+l.productId),['3xjatoba']);assert.equal(r.ambiguous.quantity,2);
assert.deepEqual(r.ambiguous.options,['guarana-lata','guarana-2l']);
const only=bao.readBaoPlanTurn(bao.EMPTY_BAO_PLAN,'quero 2 refrigerantes',catalog);assert.equal(only.ambiguous.quantity,2);assert.equal(only.plan.lines.length,0);
console.log('OK bebida genérica vira pergunta');}

// Pedido composto: guarda o que entendeu, pergunta só o que falta e retoma sozinho.
{const turn=(state,text)=>bao.readBaoPlanTurn(state,text,catalog);
let r=turn(bao.EMPTY_BAO_PLAN,'quanto fica 3 jequitibá e 2 refrigerantes?');
assert.equal(r.plan.lines.length,0);assert.deepEqual(r.plan.pending.map(a=>[a.said,a.quantity,Boolean(a.unknown)]),[['jequitiba',3,true],['refrigerante',2,false]]);
r=turn(r.plan,'o ipê');assert.deepEqual(r.plan.lines.map(l=>l.quantity+'x'+l.productId),['3xipe']);assert.equal(r.ambiguous.said,'refrigerante');
r=turn(r.plan,'a lata');assert.deepEqual(r.plan.lines.map(l=>l.quantity+'x'+l.productId),['3xipe','2xguarana-lata']);assert.equal(r.ambiguous,undefined);assert.equal(bao.quoteBaoPlan(r.plan,catalog).subtotal,96);
r=turn(bao.EMPTY_BAO_PLAN,'quero 2 jatobá sem cebola e um refri');assert.equal(r.plan.lines[0].quantity,2);assert.equal(r.ambiguous.quantity,1);
r=turn(r.plan,'guaraná 2l');assert.deepEqual(r.plan.lines.map(l=>l.quantity+'x'+l.productId),['2xjatoba','1xguarana-2l']);
r=turn(bao.EMPTY_BAO_PLAN,'qual a diferença entre o jequitibá e o ipê?');assert.ok(r.ambiguous.unknown);assert.deepEqual(r.plan.compare,['ipe']);
r=turn(r.plan,'peroba');assert.equal(r.intent,'compare');assert.deepEqual(r.compare,['ipe','peroba']);
r=turn(bao.EMPTY_BAO_PLAN,'quero 2 jatobá e 2 refrigerantes');r=turn(r.plan,'deixa o refrigerante');assert.equal(r.plan.pending.length,0);assert.equal(r.plan.lines.length,1);
for(const free of ['um lanche para 3 pessoas','somos 2 com até 50 reais','quero algo com bacon'])assert.equal(turn(bao.EMPTY_BAO_PLAN,free).plan.pending?.length??0,0,free);
console.log('OK pedido composto com retomada');}
// Os botões mostram só alguns itens; o nome de outro, do mesmo tipo, também responde.
{let r=bao.readBaoPlanTurn(bao.EMPTY_BAO_PLAN,'quero 3 jequitibá e 2 jatobá',catalog);assert.ok(r.ambiguous.unknown);
const extra=catalog.find(p=>p.category!=='bebidas'&&p.disponivel&&!r.plan.pending[0].options.includes(p.id)&&p.id!=='jatoba');
if(extra){r=bao.readBaoPlanTurn(r.plan,extra.name,catalog);assert.equal(r.plan.lines.find(l=>l.productId===extra.id).quantity,3);assert.equal(r.plan.pending.length,0);}
console.log('OK resposta fora dos botões');}
// Resposta que ainda serve a mais de um: pergunta de novo só entre eles, sem perder a quantidade.
{const drinks=[...catalog,P('cola-lata','Cola Lata 350ml',6,{category:'bebidas'})];
let r=bao.readBaoPlanTurn(bao.EMPTY_BAO_PLAN,'quero 2 refrigerantes',drinks);r=bao.readBaoPlanTurn(r.plan,'a lata',drinks);
assert.deepEqual(r.ambiguous.options,['guarana-lata','cola-lata']);assert.equal(r.ambiguous.quantity,2);
r=bao.readBaoPlanTurn(r.plan,'o segundo',drinks);assert.equal(r.plan.lines[0].productId,'cola-lata');
// Palavra genérica colada ao nome ("2 lanches Jatobá") não vira uma segunda pergunta.
for(const fala of ['quero 2 lanches jatobá','quero 2 lanche jatobá']){const r=bao.readBaoPlanTurn(bao.EMPTY_BAO_PLAN,fala,catalog);
  assert.equal(r.ambiguous,undefined,fala);assert.deepEqual(r.plan.lines.map(l=>[l.productId,l.quantity]),[['jatoba',2]],fala);}
console.log('OK resposta que estreita');}
