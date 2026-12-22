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
// 5) ingrediente novo troca o anterior; "e com …" continua o assunto
say('frango');assert.deepEqual(ctx.terms,['frango']);assert.equal(ctx.people,2,'pessoas sobrevivem a novo ingrediente');
say('e com queijo');assert.deepEqual(ctx.terms,['frango','queijo']);
say('hambúrguer');assert.deepEqual(ctx.terms,['hamburguer'],'novo assunto troca ingrediente');
// 6) limite maior sem resultado → relaxar um item mantém o resto
say('até 5 reais');assert.equal(ctx.budget,5);assert.deepEqual(run(ctx),[],'sem opção dentro do limite');
const relaxed=conv.dropFromBaoContext(ctx,'budget');assert.equal(relaxed.budget,null);assert.equal(relaxed.people,2,'relaxar preserva o resto');assert(run(relaxed).length>0);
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
// 11) a interface usa esse mesmo módulo e o motor de decisão ONE
const ui=fs.readFileSync('src/components/layout/DFLAssistOffers.tsx','utf8');
for(const k of ['mergeBaoTurn','baoRecommendationRequest','selectContextDecision','projectDeliveryBenefit','catalogDrinkPresence','baoVoice','dropFromBaoContext'])assert(ui.includes(k),'interface usa '+k);
console.log('OK Bão: continuidade entre perguntas validada com motor real');
