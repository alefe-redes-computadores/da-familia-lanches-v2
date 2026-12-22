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
d=conv.diagnoseBaoEmpty({...conv.EMPTY_BAO_CONTEXT,budget:1},()=>0);assert.equal(d.kind,'none');assert(/não há opção publicada/i.test(conv.describeBaoDiagnosis(d)),'nem sem os critérios sobra algo: não culpa ninguém');
const pair=conv.diagnoseBaoEmpty({...conv.EMPTY_BAO_CONTEXT,budget:20,withDrink:true},c=>(c.budget!==null&&c.withDrink)?0:1);assert.equal(pair.kind,'combination');assert.equal(pair.blockers.length,2);assert(/Cada critério sozinho ainda deixa opções/.test(conv.describeBaoDiagnosis(pair)),'combinação de critérios é dita como combinação');
// 7) bebida sem confirmação nunca entra por palavra
const drinkless=conv.mergeBaoTurn(conv.EMPTY_BAO_CONTEXT,'combo com bebida');assert(!run(drinkless).includes('c2'),'combo sem bebida confirmada não aparece em "com bebida"');
// 8) recomeçar e saudação
assert.deepEqual(conv.mergeBaoTurn(ctx,'começar de novo'),conv.EMPTY_BAO_CONTEXT);assert(conv.isBaoGreeting('Oi!')&&conv.isBaoGreeting('boa noite')&&!conv.isBaoGreeting('oi quero combo'));
assert(!conv.hasBaoConstraint(conv.EMPTY_BAO_CONTEXT)&&conv.hasBaoConstraint(conv.mergeBaoTurn(conv.EMPTY_BAO_CONTEXT,'combo')));
// 9) descrição fiel ao contexto, sem inventar limite
assert.equal(conv.describeBaoContext(conv.mergeBaoTurn(conv.EMPTY_BAO_CONTEXT,'combo para 2 pessoas')),'Para 2 pessoas · só combos · sem limite de preço informado');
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
// 11) a interface usa esse mesmo módulo e o motor de decisão ONE
const ui=fs.readFileSync('src/components/layout/DFLAssistOffers.tsx','utf8');
for(const k of ['mergeBaoTurnWithKind','diagnoseBaoEmpty','baoDeliveryEconomy','baoRecommendationRequest','selectContextDecision','projectDeliveryBenefit','catalogDrinkPresence','baoVoice','dropFromBaoContext'])assert(ui.includes(k),'interface usa '+k);
console.log('OK Bão: continuidade entre perguntas validada com motor real');
