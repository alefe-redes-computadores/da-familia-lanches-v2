require("./lib/feature-source.cjs");
'use strict';
// Perguntas que o Bão não pode errar (parecer de 23/12): cupom, comparação de dois lanches, "barato" e conversa que não vira ingrediente.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const cache=new Map();
const load=file=>{if(cache.has(file))return cache.get(file);const m={exports:{}};cache.set(file,m.exports);
 new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>id.startsWith('@/')?load('src/'+id.slice(2)+'.ts'):id.startsWith('.')?load(path.join(path.dirname(file),id)+'.ts'):require(id));
 return m.exports;};
const bao=load('src/lib/baoConversation.ts');
assert(bao.isBaoCouponQuestion('tem cupom?')&&bao.isBaoCouponQuestion('algum desconto hoje')&&!bao.isBaoCouponQuestion('x-bacon'));
assert.deepEqual(bao.parseBaoCompareQuestion('Uai x Trem'),['uai','trem']);
assert.deepEqual(bao.parseBaoCompareQuestion('qual a diferença entre o Uai e o Trem?'),['uai','trem']);
assert.equal(bao.parseBaoCompareQuestion('quero um lanche'),null);
const a={name:'Uai',price:13,detailsItems:['Pão','Presunto'],ingredientsComplete:true},b={name:'Trem',price:14,detailsItems:['Pão','Presunto','Salsicha'],ingredientsComplete:true};
assert.deepEqual(bao.baoCompareProducts(a,b),{lines:['Trem custa R$\u00a01,00 a mais.','Só Trem traz: salsicha.'],partial:false});
assert.equal(bao.baoCompareProducts(a,{...b,ingredientsComplete:false}).partial,true,'lista incompleta é declarada');
let ctx=bao.mergeBaoTurn(bao.EMPTY_BAO_CONTEXT,'qual é o melhor combo?');
assert.deepEqual(ctx.terms,[],'conversa não vira ingrediente');assert.equal(ctx.comboOnly,true);
ctx=bao.mergeBaoTurn(bao.EMPTY_BAO_CONTEXT,'barato pra 4');assert(ctx.sort==='cheapest'&&ctx.people===4&&!ctx.terms.length);
const x={id:'u',price:13,disponivel:true,removableIngredients:[{label:'Cebola'}]};
assert.deepEqual(bao.baoRemovableFor([x,{price:1,removableIngredients:[{label:'Tomate'}]}],['cebola']),[x],'só o que o gestor liberou para tirar');
assert.deepEqual(bao.baoRemovableFor([x],['cebola','ovo']),[]);
const ui=fs.readFileSync('src/components/layout/DFLAssistOffers.tsx','utf8');
assert(ui.includes('currentWelcomeCoupon(')&&!/BEMVINDO10/.test(ui),'cupom vem do cadastro, sem texto fixo');
// Comportamento, não trecho de código: a escolha mora em baoOffers.
const offers=require('./lib/ts-module-loader.cjs').loadTs('src/lib/baoOffers.ts');
const menu=[{id:'t',name:'Trem',price:14,category:'tradicionais',disponivel:true,description:'Pão',detailsItems:['Pão','Hambúrguer']},{id:'f',name:'Fanta 1L',price:8,category:'bebidas',disponivel:true,description:''}];
assert.deepEqual(offers.baoOffers(bao.mergeBaoTurn(bao.EMPTY_BAO_CONTEXT,'lanche sem cebola'),menu,new Map(menu.map(p=>[p.id,p]))).map(x=>x.product.id),['t'],'"sem X" não responde com bebida');
// Bateria de 24/12: composição, agradecimento, troca de ingrediente, tipo pausado e fala que a busca entende.
assert.equal(bao.parseBaoCompositionQuestion('o que vem no apruma?'),'apruma');assert.equal(bao.parseBaoCompositionQuestion('ingredientes do Trem'),'trem');
assert.equal(bao.parseBaoCompositionQuestion('o Uai leva o quê?'),'uai');assert.equal(bao.parseBaoCompositionQuestion('quanto custa o uai'),null);
assert.equal(bao.baoCompositionAnswer([{id:'u',name:'Uai',detailsItems:['Pão','Milho'],ingredientsComplete:false}]).text,'Uai leva: Pão, milho. A lista pode não estar completa.');
assert(/não está publicada/.test(bao.baoCompositionAnswer([{id:'u',name:'Uai'}]).text),'sem lista não se inventa');
assert(bao.isBaoThanks('obrigado!')&&bao.isBaoThanks('valeu')&&!bao.isBaoThanks('obrigado, mas quero um uai'));
const service=load('src/lib/baoService.ts'),exp=load('src/lib/baoExperience.ts');
assert.equal(service.classifyBaoService('da pra trocar o presunto por queijo?'),'swap');assert.notEqual(service.classifyBaoService('quero trocar o endereco do pedido'),'swap');
const dog={id:'d',name:'Simprão',category:'hotdogs',price:12,disponivel:false},burger={id:'u',name:'Uai',category:'tradicionais',price:13,disponivel:true};
assert.equal(exp.resolveBaoPaused('tem hot dog?',[dog,burger]).title,'Cachorro-quente está indisponível agora');
assert.equal(exp.resolveBaoPaused('tem hot dog?',[{...dog,disponivel:true},burger]),null);
assert(ui.includes('conceptSearch(products, value)')&&ui.includes('parseBaoCompositionQuestion('),'o Bão usa o entendimento da busca e responde composição');
assert(ui.includes('resolveBaoPaused(text, listed)'),'aviso de indisponível recebe também os itens pausados (confirmedProducts só tem os disponíveis)');
assert.equal(bao.parseBaoListQuestion('tem promoção?'),'promo');assert.equal(bao.parseBaoListQuestion('tem lanche?'),'lanche');assert.equal(bao.parseBaoListQuestion('quero um lanche com bacon'),null);
assert.deepEqual(bao.baoListAnswer('promo',[{id:'a',name:'A',price:2,category:'promocoes'},{id:'b',name:'B',price:1,category:'combos'}]).rows.map(r=>r.id),['a']);
// Oferta por preço anterior também responde; pausado nunca é oferecido.
assert.deepEqual(bao.baoListAnswer('promo',[{id:'c',name:'C',price:8,oldPrice:10,category:'lanches'},{id:'d',name:'D',price:1,category:'promocoes',disponivel:false}]).rows.map(r=>r.id),['c']);
console.log('ok bao perguntas basicas');
