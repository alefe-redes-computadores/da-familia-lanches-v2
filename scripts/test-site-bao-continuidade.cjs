require("./lib/feature-source.cjs");
// Bão — continuidade da conversa: o que o cliente já disse continua valendo nas perguntas seguintes, de ponta a ponta
// (memória da conversa + motor de recomendação real + catálogo fictício), e a entrega grátis responde só com o benefício calculado.
'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert'),ts=require('typescript');
const cache=new Map();
function load(file){
  file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;
  const m={exports:{}};cache.set(file,m);
  const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;
  const req=id=>{
    if(id.startsWith('@/'))return load(resolve('src/'+id.slice(2)));
    if(id.startsWith('.'))return load(resolve(path.join(path.dirname(file),id)));
    return {};
  };
  new Function('module','exports','require',out)(m,m.exports,req);return m.exports;
}
function resolve(p){for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(p+e))return p+e;return p}
const conv=load('src/lib/baoConversation.ts'),rec=load('src/lib/dflAssistRecommendations.ts'),drink=load('src/lib/one/catalogDrinkPresence.ts'),ben=load('src/lib/one/deliveryBenefit.ts');
const P=(id,name,price,extra={})=>({id,name,price,category:extra.bundleItems?'combos':'tradicionais',description:extra.description||'Pão, hambúrguer e queijo',disponivel:true,image:'',...extra});
const catalog=[
  P('coca','Coca-Cola 350ml',6,{category:'bebidas'}),
  P('x1','X-Burger',18,{description:'Pão, hambúrguer, queijo'}),
  P('x2','X-Bacon',24,{description:'Pão, hambúrguer, queijo e bacon'}),
  P('x3','X-Frango',22,{description:'Pão, frango, queijo'}),
  P('c1','Combo Casal Tradicional',34.99,{bundleItems:[{productId:'x1',quantity:2},{productId:'coca',quantity:2}],oldPrice:41.5}),
  P('c2','Combo Dupla Bacon',48,{bundleItems:[{productId:'x2',quantity:2}]}),
  P('c3','Combo Família',89,{bundleItems:[{productId:'x1',quantity:2},{productId:'x2',quantity:2},{productId:'coca',quantity:4}]}),
];
const byId=new Map(catalog.map(p=>[p.id,p]));
const prepared=rec.prepareDFLRecommendationCatalog(catalog);
const run=ctx=>{let l=rec.recommendDFLProducts(catalog,conv.baoRecommendationRequest(ctx),8,prepared);if(ctx.withDrink)l=l.filter(o=>!drink.isCatalogDrink(o.product)&&drink.catalogDrinkPresence([o.product],byId)==='confirmed');return l.map(o=>o.product.id)};
let ctx=conv.EMPTY_BAO_CONTEXT;
const say=t=>{ctx=conv.mergeBaoTurn(ctx,t);return ctx};

// 1) pessoas guardadas e substituídas
say('lanche para duas pessoas');assert.equal(ctx.people,2,'duas pessoas');
say('até 50 reais');assert.equal(ctx.people,2,'pessoas preservadas');assert.equal(ctx.budget,50,'orçamento');
// 2) "E com bebida?" não vira ingrediente e preserva pessoas/orçamento
say('E com bebida?');assert.equal(ctx.withDrink,true);assert.deepEqual(ctx.terms,[],'"bebida" não é ingrediente');assert.equal(ctx.people,2);assert.equal(ctx.budget,50);
let ids=run(ctx);assert(ids.includes('c1')&&!ids.includes('c2')&&!ids.includes('c3'),'com bebida: só combo com bebida confirmada dentro do orçamento → '+ids);
// 3) restrição acumula e filtra por descrição explícita
say('sem bacon');assert.deepEqual(ctx.excluded,['bacon']);ids=run(ctx);assert(!ids.includes('x2')&&!ids.includes('c2'),'sem bacon');
// 4) "mais baratas" só muda a ordem, não vira ingrediente
say('mais baratas');assert.equal(ctx.sort,'cheapest');assert.deepEqual(ctx.terms,[],'"mais"/"baratas" não são filtros');
// 5) intenção nova: ingrediente novo começa limpo (só pessoas ficam); "e com…" continua o assunto
assert.equal(conv.classifyBaoTurn(ctx,'frango'),'new');
const before=ctx;say('frango');assert.deepEqual(ctx.terms,['frango']);assert.equal(ctx.people,2,'pessoas sobrevivem a novo assunto');assert.equal(ctx.budget,null,'limite antigo não acompanha outro objetivo');assert.deepEqual(ctx.excluded,[],'"sem bacon" antigo não acompanha outro objetivo');assert.equal(ctx.withDrink,false);assert.equal(ctx.sort,'relevance');
assert.deepEqual(conv.describeDroppedBaoContext(before,ctx).map(x=>x.replace(/\u00a0/g,' ')),['o limite de R$ 50,00','“com bebida”','“sem bacon”','a ordem por preço'],'avisa o que ficou para trás');
assert.equal(conv.classifyBaoTurn(ctx,'e com queijo'),'refine');say('e com queijo');assert.deepEqual(ctx.terms,['frango','queijo']);
assert.equal(conv.classifyBaoTurn(ctx,'hambúrguer'),'new');say('hambúrguer');assert.deepEqual(ctx.terms,['hamburguer'],'novo assunto troca ingrediente');
// 5b) mudança de preferência vs refinamento
say('até 40 reais');assert.equal(conv.classifyBaoTurn(ctx,'até 25 reais'),'change');say('até 25 reais');assert.equal(ctx.budget,25,'novo limite substitui o antigo');
say('sem cebola');assert.deepEqual(ctx.excluded,['cebola']);assert.equal(conv.classifyBaoTurn(ctx,'pode ter cebola'),'change');say('pode ter cebola');assert.deepEqual(ctx.excluded,[],'"pode ter" desfaz "sem"');assert(!ctx.terms.includes('cebola'),'"pode ter" não vira exigência');
assert.equal(conv.classifyBaoTurn(ctx,'começar de novo'),'restart');
// 6) limite sem resultado → relaxar um item mantém o resto
say('até 5 reais');assert.equal(ctx.budget,5);assert.deepEqual(run(ctx),[],'sem opção dentro do limite');
const relaxed=conv.dropFromBaoContext(ctx,'budget');assert.equal(relaxed.budget,null);assert.equal(relaxed.people,2,'relaxar preserva o resto');assert(run(relaxed).length>0);
// 6b) diagnóstico com evidência: aponta só o que realmente impede
let d=conv.diagnoseBaoEmpty(ctx,c=>run(c).length);assert.equal(d.kind,'single');assert.deepEqual(d.blockers.map(b=>b.key),['budget'],'o orçamento é o que impede (não a bebida nem o ingrediente)');assert(/limite de R\$\s?5,00/.test(conv.describeBaoDiagnosis(d)));
const withBacon={...conv.EMPTY_BAO_CONTEXT,people:2,comboOnly:true,budget:30,terms:['bacon']};d=conv.diagnoseBaoEmpty(withBacon,c=>run(c).length);assert(['single','combination'].includes(d.kind)&&!d.blockers.some(b=>b.key==='withDrink'||b.key==='excluded'||b.key==='terms'),'só aponta critérios com evidência (orçamento e combos), não o ingrediente que tem opção: '+JSON.stringify(d));
const triple={...conv.EMPTY_BAO_CONTEXT,terms:['sushi'],budget:1,excluded:['pao']};d=conv.diagnoseBaoEmpty(triple,c=>run(c).length);assert.equal(d.kind,'single');assert.deepEqual(d.blockers.map(b=>b.key).sort(),['budget','excluded','terms'],'cada critério impossível é apontado');
d=conv.diagnoseBaoEmpty({...conv.EMPTY_BAO_CONTEXT,budget:1},()=>0);assert.equal(d.kind,'none');assert(/não achei no cardápio nada que atenda/i.test(conv.describeBaoDiagnosis(d)),'nem sem os critérios sobra algo: não culpa ninguém');
const pair=conv.diagnoseBaoEmpty({...conv.EMPTY_BAO_CONTEXT,budget:20,withDrink:true},c=>(c.budget!==null&&c.withDrink)?0:1);assert.equal(pair.kind,'combination');assert.equal(pair.blockers.length,2);assert(/^Juntando .+ com .+, não sobrou nenhuma opção/.test(conv.describeBaoDiagnosis(pair)),'combinação de critérios é dita como combinação');
// 7) bebida sem confirmação nunca entra por palavra
const drinkless=conv.mergeBaoTurn(conv.EMPTY_BAO_CONTEXT,'combo com bebida');assert(!run(drinkless).includes('c2'),'combo sem bebida confirmada não aparece em "com bebida"');
// 8) recomeçar e saudação
assert.deepEqual(conv.mergeBaoTurn(ctx,'começar de novo'),conv.EMPTY_BAO_CONTEXT);assert(conv.isBaoGreeting('Oi!')&&conv.isBaoGreeting('boa noite')&&!conv.isBaoGreeting('oi quero combo'));
assert(!conv.hasBaoConstraint(conv.EMPTY_BAO_CONTEXT)&&conv.hasBaoConstraint(conv.mergeBaoTurn(conv.EMPTY_BAO_CONTEXT,'combo')));
// 9) descrição fiel ao contexto, sem inventar limite
assert.equal(conv.describeBaoContext(conv.mergeBaoTurn(conv.EMPTY_BAO_CONTEXT,'combo para 2 pessoas')),'Para 2 pessoas · só combos');
assert(/até R\$\s?40/.test(conv.describeBaoContext(conv.mergeBaoTurn(conv.EMPTY_BAO_CONTEXT,'lanche até 40 reais'))));
// 10) entrega grátis: só com o benefício calculado (estimativa) e nunca inventa valor
const settings={freeDeliveryEnabled:true,globalMinimum:60,neighborhoodMinimum:40,freeNeighborhoods:[]};
const est=(sub)=>ben.projectDeliveryBenefit(settings,sub,{mode:'delivery',district:'',quoteConfirmed:false,estimate:true});
let a=conv.baoDeliveryAnswer('quanto falta pra entrega grátis?',est(45),2);assert(a&&/Faltam R\$\s?15,00/.test(a.title)&&/estimativa/.test(a.guidance+a.caution),'faltam R$ 15 (estimativa)');
a=conv.baoDeliveryAnswer('tem frete grátis?',est(0),0);assert(/R\$\s?60,00/.test(a.guidance)&&!/Faltam/.test(a.title),'sem itens: explica a meta');
a=conv.baoDeliveryAnswer('entrega grátis',est(70),1);assert(/alcança/.test(a.guidance));
a=conv.baoDeliveryAnswer('entrega grátis',ben.projectDeliveryBenefit({...settings,freeDeliveryEnabled:false},30,{mode:'delivery',district:'',quoteConfirmed:false,estimate:true}),1);assert(/não encontrei uma regra/i.test(a.guidance),'regra ausente: não inventa');
a=conv.baoDeliveryAnswer('entrega grátis',ben.projectDeliveryBenefit(settings,30,{mode:'pickup',district:'',quoteConfirmed:false}),1);assert(/Retirada/.test(a.title));
assert.equal(conv.baoDeliveryAnswer('quero um combo',est(10),1),null,'não intercepta pedidos comuns');
// 10b) proporcionalidade e economia (BAO-R01/R04)
const e1=conv.baoDeliveryEconomy(est(27),27,[],null);assert.equal(e1.percent,45);assert(!/pouco/i.test(e1.headline),'R$ 33 de uma meta de R$ 60 não é "falta pouco": '+e1.headline);assert(/Faltam R\$\s?33,00/.test(e1.headline));
const e2=conv.baoDeliveryEconomy(est(10),10,[],null);assert(/^Ainda faltam/.test(e2.headline)&&e2.lines.some(l=>/diferença é grande/.test(l)),'bem longe: linguagem proporcional e sem empurrar compra');
const e3=conv.baoDeliveryEconomy(est(54),54,[{productId:'z',name:'Combo Z',price:30}],null);assert(/^Falta pouco/.test(e3.headline),'80%+ pode dizer falta pouco');assert(e3.options.length===1&&e3.options[0].excess===24&&/só compensa completar se você já queria/.test(e3.lines.join(' ')),'1 opção que fecha a diferença, sem induzir');
const e4=conv.baoDeliveryEconomy(est(54),54,[{productId:'y',name:'Refri',price:5}],null);assert.equal(e4.options.length,0,'complemento que não fecha a diferença não é vendido como solução');assert(/Nenhum complemento relevante fecha/.test(e4.lines.join(' ')));
const e5=conv.baoDeliveryEconomy(est(54),54,[{productId:'z',name:'Combo Z',price:30}],12);assert(/custa mais que a taxa de R\$\s?12,00/.test(e5.lines.join(' ')),'com taxa confirmada compara o custo real');
const e6=conv.baoDeliveryEconomy(est(90),90,[],null);assert.equal(e6.reached,true);assert.equal(e6.options.length,0);
assert.equal(conv.baoDeliveryEconomy(null,10,[],null),null);assert.equal(conv.baoDeliveryEconomy(ben.projectDeliveryBenefit(settings,10,{mode:'pickup',district:'',quoteConfirmed:false}),10,[],null),null,'retirada: sem economia de entrega');

{ // 10c) perguntas sobre ingrediente são consulta (nunca restrição) e usam o índice de relações do cardápio publicado
const q=t=>conv.parseBaoIngredientQuestion(t);
assert.deepEqual(q('Tem bacon no X-Burger?'),{polarity:'com',term:'bacon',subject:'x burger',scope:'produto'});
assert.deepEqual(q('O X-Bacon tem bacon?'),{polarity:'com',term:'bacon',subject:'x bacon',scope:'produto'});
assert.equal(q('dá pra tirar a cebola do X-Burger?').polarity,'sem');assert.equal(q('Posso adicionar queijo no X-Frango?').polarity,'adicionar');
assert.deepEqual(q('Quais lanches têm bacon?'),{polarity:'com',term:'bacon',subject:'lanches',scope:'lista'});
assert.equal(q('Tem algum lanche com cebola?').scope,'lista');
// ER33: descoberta com 3 ou mais itens vira coleção marcada com o ingrediente; com menos, segue em linhas.
const achados=n=>conv.baoIngredientAnswer(q('Quais lanches têm bacon?'),Array.from({length:n},(_,i)=>({id:'i'+i,match:'included'})),{ready:true,subjectMatches:0,nameOf:id=>id});
assert.equal(achados(3).collection,true);assert.equal(achados(3).contains,'bacon');assert.equal(achados(2).collection,undefined);
for(const t of ['sem bacon','quero um lanche com bacon','para 2 pessoas','até 30 reais','e com bebida','cadê meu pedido']) assert.equal(q(t),null,'não é pergunta de ingrediente: '+t);
// CP05: oferta da campanha vem primeiro; sem campanha, a lista é a mesma de sempre.
const cardapio=[{id:'a',name:'A',price:10,oldPrice:12},{id:'b',name:'B',price:20},{id:'c',name:'C',price:30,disponivel:false}];
const sazonal=conv.baoListAnswer('promo',cardapio,{publicName:'Natal',offerProductIds:['b','c']});
assert.deepEqual(sazonal.rows.map(r=>r.id),['b','a']);assert.match(sazonal.text,/Natal/);
assert.deepEqual(conv.baoListAnswer('promo',cardapio,null).rows.map(r=>r.id),['a']);
// Atalhos acompanham a descoberta: nada de repetir o pedido nem oferecer tirar o que ninguém leva.
const seg=conv.baoDiscoveryFollowUps('bacon',[{name:'Apruma',price:25,ingredients:['bacon','cebola']},{name:'Armaria',price:18,ingredients:['bacon']}]);
assert.match(seg.lead,/Armaria/);assert.deepEqual(seg.chips.map(c=>c.label),['Mais barato com bacon','Até R$ 20','Sem cebola','Comparar dois','Montar um combo']);
assert(!seg.chips.some(c=>c.label==='Com bacon'));assert(!conv.baoDiscoveryFollowUps('bacon',[{name:'A',price:10,ingredients:['bacon']}]).chips.some(c=>/Sem|Até|Comparar/.test(c.label)));
// Comparação: economia só com diferença real; "leva mais itens" só quando a lista publicada é maior.
const comp=conv.baoCompareSummary({name:'Uai',price:13,detailsItems:['a']},{name:'Peleja',price:26,detailsItems:['a','b']});
assert.match(comp.lead,/Uai é o mais em conta; o Peleja leva mais itens/);assert.match(comp.saving,/13,00/);
assert.equal(conv.baoCompareSummary({name:'A',price:10},{name:'B',price:10}).saving,'');
// pergunta de ingrediente não altera o que já foi pedido
const ctx4=conv.mergeBaoTurn(conv.EMPTY_BAO_CONTEXT,'combo para 4 até 60');assert.equal(ctx4.people,4);
const know=load('src/lib/one/catalogKnowledge.ts'),adapter=load('src/lib/one/catalogKnowledgeAdapter.ts');
const KP=[
  {id:'x1',name:'X-Burger',category:'tradicionais',disponivel:true,detailsItems:['Pão','Hambúrguer','Queijo'],removableIngredients:[{id:'queijo',label:'Queijo'}]},
  {id:'x2',name:'X-Bacon',category:'tradicionais',disponivel:true,detailsItems:['Pão','Hambúrguer','Bacon']},
  {id:'x3',name:'X-Frango',category:'tradicionais',disponivel:true},
  {id:'c2',name:'Combo Dupla Bacon',category:'combos',disponivel:true,bundleItems:[{productId:'x2',quantity:2}]},
];
const ADD=[{id:'bacon-extra',name:'Bacon',price:4,disponivel:true}];
const index=know.buildCatalogKnowledgeIndex(adapter.adaptCatalogKnowledge(KP,ADD,'rev-1',{eligibleAddons:(p,a)=>p.id==='x1'?a:[],permittedRemovals:p=>p.removableIngredients||[]}));
const nameOf=id=>KP.find(p=>p.id===id)?.name;
const ask=(t)=>{const x=q(t);const hits=know.searchCatalogRelations(index,conv.baoRelationQuery(x));const subs=x.scope==='produto'?conv.baoSubjectProducts(KP,x.subject):[];return conv.baoIngredientAnswer(x,hits,{ready:true,subjectMatches:x.scope==='produto'?subs.length:1,subjectName:subs[0]?.name,singleId:subs.length===1?subs[0].id:undefined,nameOf})};
let a=ask('Tem bacon no X-Bacon?');assert(/^Sim, X-Bacon leva bacon/.test(a.text)&&a.rows.length===1&&a.rows[0].detail===undefined,'ingrediente confirmado: frase + card sem repetir a informação');
a=ask('Posso adicionar bacon no X-Burger?');assert(/R\$.?4,00/.test(a.rows[0]?.detail)&&a.rows[0].kind==='personalize','adicional elegível: preço é a informação nova do card: '+a.rows[0]?.detail);
a=ask('Dá pra tirar o queijo do X-Burger?');assert(/Dá sim! X-Burger pode sair sem queijo/.test(a.text)&&a.allergyNote===true&&a.rows[0].kind==='personalize','retirada explícita leva à personalização');
a=ask('Tem bacon no X-Frango?');assert.equal(a.rows.length,0);assert(/^Não consegui confirmar se o X-Frango leva bacon/.test(a.text)&&a.openId==='x3'&&a.allergyNote,'sem lista do item, não afirma: '+a.text);
const withList=conv.baoIngredientAnswer(q('Tem bacon no X-Frango?'),[],{ready:true,subjectMatches:1,subjectName:'X-Frango',singleId:'x3',subjectIngredients:conv.baoIngredientList({detailsItems:['Pão','Filé de frango','Queijo']}),nameOf});
assert(/^X-Frango leva: Pão, filé de frango, queijo\. Bacon não aparece nessa lista, mas ela pode não estar completa/.test(withList.text),'mostra o que o cardápio informa do item: '+withList.text);
assert.deepEqual(conv.baoIngredientList({description:'Pão, hambúrguer, queijo e bacon. Acompanha ketchup.'}),['Pão','hambúrguer','queijo','bacon'],'descrição como lista quando não há itens estruturados');assert.deepEqual(conv.baoIngredientList({description:'Garrafa.'}),[]);
assert(!/composição publicada|não prova|auditoria/i.test(a.text),'sem jargão de auditoria');
a=ask('Dá pra tirar o bacon do X-Bacon?');assert.equal(a.rows.length,0,'sem retirada cadastrada não afirma');assert(/Não consegui confirmar se dá para tirar bacon do X-Bacon/.test(a.text),'sem lista do item: não afirma nem nega: '+a.text);
{const sub=(items)=>({ready:true,subjectMatches:1,subjectName:'X-Bacon',singleId:'x2',subjectIngredients:conv.baoIngredientList({detailsItems:items}),nameOf});
 const confirmed=conv.baoIngredientAnswer(q('Dá pra tirar o bacon do X-Bacon?'),[],sub(['Pão','Hambúrguer','Bacon']));
 assert(/^Para tirar bacon do X-Bacon, deixe um recado na observação do item\. A equipe confere\.$/.test(confirmed.text)&&confirmed.openLabel==='Deixar observação','ingrediente confirmado, retirada não definida: caminho real é a observação, sem expor o cadastro: '+confirmed.text);
 assert(!/cadastr/i.test(confirmed.text),'cliente não vê linguagem de cadastro');
 const absent=conv.baoIngredientAnswer(q('Dá pra tirar a cebola do X-Bacon?'),[],sub(['Pão','Hambúrguer','Bacon']));
 assert(/^X-Bacon leva: Pão, hambúrguer, bacon\. Cebola não aparece nessa lista, mas ela pode não estar completa/.test(absent.text),'ingrediente que o item não lista: mostra a lista e não presume: '+absent.text);
 // Lista declarada completa pelo dono: só então o Bão afirma ausência; "sem retirada" é decisão, não lacuna.
 const done=(extra)=>({...sub(['Pão','Hambúrguer','Bacon']),subjectIngredients:conv.baoIngredientList({detailsItems:['Pão','Hambúrguer','Bacon']}),...extra});
 let x=conv.baoIngredientAnswer(q('Tem cebola no X-Bacon?'),[],done({subjectComplete:true}));assert(/^Não, o X-Bacon não leva cebola\.$/.test(x.text),'lista completa: afirma ausência: '+x.text);
 x=conv.baoIngredientAnswer(q('Tem cebola no X-Bacon?'),[],done({}));assert(/pode não estar completa/.test(x.text),'sem declaração: nunca afirma ausência');
 x=conv.baoIngredientAnswer(q('Dá pra tirar a cebola do X-Bacon?'),[],done({subjectComplete:true}));assert(/não leva cebola, então não há o que tirar/.test(x.text));
 x=conv.baoIngredientAnswer(q('Dá pra tirar o bacon do X-Bacon?'),[],done({subjectNoRemovals:true,subjectComplete:true}));assert(/^X-Bacon sai como está no cardápio, sem retirada de ingredientes\./.test(x.text)&&!/observa/.test(x.text),'definido sem retirada: não manda deixar recado: '+x.text);
 x=conv.baoIngredientAnswer(q('Dá pra tirar o bacon do X-Bacon?'),[],done({}));assert(/observação do item/.test(x.text),'retirada não decidida: observação');
 assert(!/cadastr|complet[ao] pelo/i.test(conv.baoIngredientAnswer(q('Dá pra tirar o bacon do X-Bacon?'),[],done({subjectNoRemovals:true})).text),'sem linguagem interna');}
// Quantidade na conversa: vira intenção para o item; nada vai para a sacola.
{const P=conv.parseBaoQuantityRequest;
 assert.deepEqual(P('2 X-Burger'),{quantity:2,subject:'x-burger',remove:undefined,add:undefined});
 assert.deepEqual(P('Quero dois X-Burger sem cebola'),{quantity:2,subject:'x-burger',remove:'cebola',add:undefined});
 assert.deepEqual(P('vou querer 3 x-bacon com bacon extra'),{quantity:3,subject:'x-bacon',remove:undefined,add:'bacon extra'});
 for(const no of ['Para 2 pessoas','2 pessoas','combo para 2','50 reais','quero 31 x-burger','tem bacon no x-burger?','2']) assert.equal(P(no),null,'não é pedido de quantidade: '+no);
 const ans=conv.baoQuantityAnswer(P('quero 2 X-Burger sem cebola'),{id:'x1',name:'X-Burger'});
 assert.equal(ans.text,'Certo! Separei 2 X-Burger com o recado "sem cebola". É só confirmar no item para colocar na sacola.');assert.equal(ans.rows[0].kind,'personalize');
 assert.equal(conv.baoQuantityAnswer(P('um X-Burger'),{id:'x1',name:'X-Burger'}).text,'Certo! Separei X-Burger. É só confirmar no item para colocar na sacola.');}
a=ask('Tem cebola no Super Mega?');assert(/Não achei esse item/.test(a.text)&&!/cebola|super/i.test(a.text),'não ecoa texto digitado');
a=ask('Quais lanches têm bacon?');assert(/^Encontrei esta opção que leva bacon no cardápio:/.test(a.text)&&a.rows.length===1&&a.rows[0].name==='X-Bacon','lista só traz o que já vem no item (adicional não conta): '+a.text);
a=ask('Tem bacon no X-Burger?');assert(/não aparece entre os ingredientes confirmados do X-Burger, mas dá para adicionar/.test(a.text)&&/Bacon extra/.test(a.rows[0].detail),'bacon só como adicional não vira "leva bacon": '+a.text);
a=ask('Quais lanches têm hambúrguer?');assert.equal(a.rows.map(r=>r.name).sort().join(),'X-Bacon,X-Burger');
a=conv.baoIngredientAnswer(q('tem bacon no X-Bacon?'),[],{ready:false,subjectMatches:1,nameOf});assert(/Não consegui conferir o cardápio agora/.test(a.text));
}

{ // 10d) acompanhamento de pedido e pagamento: só dados reais da conta, sem inventar estado
const os=load('src/lib/baoOrderStatus.ts'),pq=os.parseBaoOrderQuestion;
assert.equal(pq('Cadê meu pedido?').kind,'status');assert.equal(pq('meu pedido já saiu?').kind,'status');assert.equal(pq('Meu Pix foi confirmado?').kind,'payment');assert.equal(pq('já caiu o pagamento?').kind,'payment');
assert.equal(pq('quanto tempo demora meu pedido').asksEta,true);
for(const t of ['Formas de pagamento','aceita pix?','como posso pagar','para 2 pessoas','tem bacon no X-Burger?','quero um combo']) assert.equal(pq(t),null,'não é pergunta do pedido: '+t);
const base={loading:false,stale:false,error:'',orders:[]};
assert.equal(os.describeBaoOrders({kind:'status',asksEta:false},{...base,loading:true}).state,'waiting');
const lim=os.describeBaoOrders({kind:'payment',asksEta:false},{...base,stale:true,orders:[{id:'a1',status:'Pendente',metodoPagamento:'pix',sourceSystem:'dfl_site',isPaid:true}]});
assert.equal(lim.state,'limited');assert(!/confirmado no pedido/.test(lim.text+lim.lines.join(' ')),'dado não confirmado nunca vira "pago"');assert(/prefiro não dizer/.test(lim.text));
assert.equal(os.describeBaoOrders({kind:'status',asksEta:false},base).state,'empty');
const pixOpen=os.describeBaoOrders({kind:'payment',asksEta:false},{...base,orders:[{id:'ped123456',status:'Pendente',metodoPagamento:'pix',pixMoment:'antecipado',sourceSystem:'dfl_site'}]});
assert(/ainda não consta como confirmado/.test(pixOpen.lines[0])&&/Não considere pago/.test(pixOpen.lines[0]),'Pix sem confirmação não é dado como pago');
// R19 (dono, 29/12): sem antecipação é na entrega, e continua sem ser dado como pago.
const pixLater=os.describeBaoOrders({kind:'payment',asksEta:false},{...base,orders:[{id:'ped123457',status:'Pendente',metodoPagamento:'pix',sourceSystem:'dfl_site'}]});
assert(/na entrega/i.test(pixLater.lines[0])&&/não há pagamento registrado/.test(pixLater.lines[0]),'Pix na entrega não vira pago nem pendência');
const pixPaidAns=os.describeBaoOrders({kind:'payment',asksEta:false},{...base,orders:[{id:'ped123456',status:'Em Produção',metodoPagamento:'pix',sourceSystem:'dfl_site',pago:true}]});
assert(/pagamento confirmado no pedido/.test(pixPaidAns.lines[0])&&/Em preparo/.test(pixPaidAns.lines[0]));
const cash=os.describeBaoOrders({kind:'payment',asksEta:false},{...base,orders:[{id:'x',status:'Pronto',tipoEntrega:'pickup',metodoPagamento:'dinheiro'}]});
assert(/Pronto para retirada/.test(cash.lines[0])&&/não confirma recebimento/.test(cash.lines[0]));
const eta=os.describeBaoOrders({kind:'status',asksEta:true},{...base,orders:[{id:'y',status:'Saiu para Entrega',metodoPagamento:'cartao'}]});
assert(/Saiu para entrega/.test(eta.lines[0])&&eta.lines.some(l=>/ainda não tem um horário confirmado/.test(l)),'sem previsão inventada');
const many=os.describeBaoOrders({kind:'status',asksEta:false},{...base,orders:[1,2,3,4].map(n=>({id:'pedido'+n,status:'Pendente'}))});assert.equal(many.title,'Seus pedidos em andamento');assert(many.lines.some(l=>/Há mais 1/.test(l)));
const done=os.describeBaoOrders({kind:'status',asksEta:false},{...base,orders:[{id:'z',status:'Finalizado'},{id:'w',status:'Cancelado'}]});assert.equal(done.state,'empty','pedido finalizado/cancelado não é "em andamento"');
}
// 11) a interface usa esse mesmo módulo e o motor de decisão ONE
const ui=fs.readFileSync('src/components/layout/DFLAssistOffers.tsx','utf8');
for(const k of ['mergeBaoTurnWithKind','diagnoseBaoEmpty','baoDeliveryEconomy','baoOffers(','selectContextDecision','projectDeliveryBenefit','catalogDrinkPresence','baoVoice','dropFromBaoContext'])assert(ui.includes(k),'interface usa '+k);
console.log('OK Bão: continuidade entre perguntas validada com motor real');
assert(require('node:fs').readFileSync('src/lib/baoOffers.ts','utf8').includes('recommendDFLProducts(menu, baoRecommendationRequest(ctx)'),'ofertas usam o mesmo motor e o mesmo pedido');
