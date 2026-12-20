'use strict';
/** DC11: composicao exibida do combo bate com o que a descricao anuncia (ex.: Combo Bitela com Kuat 2L). Sem rede. */
const fs=require('node:fs');const assert=require('node:assert/strict');const ts=require('typescript');
let n=0;const ok=(v,l)=>{assert.ok(v,'DC11: '+l);n++;console.log('OK DC11:',l)};
const src=f=>fs.readFileSync(f,'utf8');
const mod={exports:{}};const sug={exports:{}};new Function('module','exports',ts.transpileModule(src('src/lib/comboSuggest.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(sug,sug.exports);new Function('module','exports','require',ts.transpileModule(src('src/lib/catalogComposition.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod,mod.exports,()=>sug.exports);const C=mod.exports;
const catalog=[
 {id:'bitela',name:'Bitela',price:20},{id:'kuat-2l',name:'Kuat 2L',price:12},{id:'peleja',name:'Peleja',price:25},
 // como esta no cadastro de producao: detalhes anunciam o Kuat, componentes so os 4 lanches
 {id:'combo-bitela-oferta',name:'Combo Bitela',price:72.99,detailsItems:['4 lanches Bitela','1 Kuat 2L'],bundleItems:[{productId:'bitela',quantity:4}]},
 // combo completo: nada a acrescentar
 {id:'combo-ok',name:'Combo Ok',price:50,detailsItems:['4 Burgers Peleja','1 Kuat 2L'],bundleItems:[{productId:'peleja',quantity:4},{productId:'kuat-2l',quantity:1}]},
 {id:'combo-sem-detalhes',name:'X',price:1,bundleItems:[{productId:'bitela',quantity:1}]},
 {id:'kuat-guarana-2l',name:'Kuat Guaraná 2L',price:12},
 {id:'combo-art',name:'Combo Art',price:84.99,detailsItems:['4 Burgers Peleja','1 Kuat 2L'],bundleItems:[{productId:'peleja',quantity:4},{productId:'kuat-guarana-2l',quantity:1}]},
 {id:'lanche',name:'Lanche',price:9,detailsItems:['Pao','Carne']},
];
const by=id=>catalog.find(p=>p.id===id);
const bit=C.unlistedDetailsItems(by('combo-bitela-oferta'),catalog);
ok(bit.length===1&&bit[0].quantity===1&&bit[0].label==='Kuat 2L','Combo Bitela passa a mostrar o 1x Kuat 2L que a descricao anuncia');
ok(C.unlistedDetailsItems(by('combo-ok'),catalog).length===0,'combo completo nao ganha item repetido');
ok(C.unlistedDetailsItems(by('combo-sem-detalhes'),catalog).length===0,'sem detalhes: nada a acrescentar');
ok(C.unlistedDetailsItems(by('lanche'),catalog).length===0,'produto sem componentes: lista normal de ingredientes continua igual');
ok(C.unlistedDetailsItems(by('combo-art'),catalog).length===0,'"Kuat 2L" nos detalhes e "Kuat Guaraná 2L" no componente sao o mesmo item: nao repete');
const twice=C.unlistedDetailsItems({...by('combo-bitela-oferta'),detailsItems:['1 Kuat 2L','1 Kuat 2L']},catalog);
ok(twice.length===1,'item repetido nos detalhes aparece uma vez');
// so exibicao: nunca alimenta estoque, preco ou pedido
const stock=src('src/lib/catalogComposition.ts');
ok(/Somente exibicao/.test(stock),'documentado como somente exibicao');
for(const f of ['src/lib/cartPricing.ts','src/app/api/orders/route.ts','src/store/cart.store.ts'])if(fs.existsSync(f))ok(!/unlistedDetailsItems/.test(src(f)),'nao usado em '+f);
const page=src('src/components/product/ProductPublicPage.tsx'),modal=src('src/components/ui/ProductDetailsModal.tsx');
ok(/extraDetails\.map/.test(page)&&/extraDetails\.map/.test(modal),'pagina do produto e janela de detalhes mostram o item');
ok(!/bundlePieceCount[^\n]*extraDetails/.test(modal),'contagem operacional de itens nao muda');
console.log(`DC11 composicao dos combos: ${n} contratos OK`);
