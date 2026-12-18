'use strict';
/** UX08b: busca global tambem acha produtos e cupons. Somente leitura, carregada so depois de abrir a busca. Sem rede. */
const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');const ts=require('typescript');
let n=0;const ok=(v,l)=>{assert.ok(v,'UX08b: '+l);n++;console.log('OK UX08b:',l)};
const src=f=>fs.readFileSync(f,'utf8');
const cache=new Map();
function load(file){const abs=path.resolve(file);if(cache.has(abs))return cache.get(abs);
 const out=ts.transpileModule(fs.readFileSync(abs,'utf8'),{fileName:abs,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};cache.set(abs,mod.exports);
 const req=spec=>{if(spec.startsWith('.')){const base=path.resolve(path.dirname(abs),spec);for(const e of ['.ts','/index.ts'])if(fs.existsSync(base+e))return load(base+e);}throw Error('import inesperado: '+spec+' em '+file)};
 new Function('module','exports','require',out)(mod,mod.exports,req);cache.set(abs,mod.exports);return mod.exports}
const G=load('src/lib/adminGlobalSearch.ts');
const products=[{id:'bitela',name:'Bitela',price:20,category:'artesanais',disponivel:true},{id:'combo-bitela-oferta',name:'Combo Bitela',price:72.99,category:'promocoes',disponivel:true},{id:'kuat-2l',name:'Kuat 2L',price:12,category:'bebidas',disponivel:false},{id:'x',name:'Pão com Ovo',price:9}];
const ids=q=>G.searchProducts(products,q).map(h=>h.id);
ok(ids('bitela').join()==='bitela,combo-bitela-oferta','acha produto pelo nome (inclusive no meio do nome)');
ok(ids('PÃO')[0]==='x'&&ids('pao')[0]==='x','ignora acento e maiusculas');
ok(ids('k').length===0&&ids('').length===0,'1 letra ou vazio nao devolve nada');
ok(/Indisponível/.test(G.searchProducts(products,'kuat')[0].hint)&&/À venda/.test(G.searchProducts(products,'bitela')[0].hint),'situacao do produto em palavras simples');
const now=Date.parse('2026-12-18T12:00:00-03:00');const ts_=ms=>({toMillis:()=>ms});
const coupons=[{code:'NATAL10',active:true,description:'Desconto de natal',type:'percent',value:10,minOrder:50},{code:'PAUSADO5',active:false,type:'fixed',value:5},{code:'VENCIDO',active:true,type:'fixed',value:8,expiresAt:ts_(now-1000)},{code:'FUTURO',active:true,type:'fixed',value:3,startsAt:ts_(now+86400000)}];
const c=q=>G.searchCoupons(coupons,q,4,now);
ok(c('natal').length===1&&c('natal')[0].title==='NATAL10','acha cupom pelo codigo ou descricao');
ok(c('natal')[0].hint==='Cupom · No ar · 10%','cupom em percentual, no ar');
ok(/Pausado/.test(c('pausado')[0].hint)&&/Vencido/.test(c('vencido')[0].hint)&&/Agendado/.test(c('futuro')[0].hint),'situacao do cupom: pausado, vencido, agendado');
ok(G.searchCoupons(coupons,'o',4,now).length===0,'1 letra nao devolve nada');
const many=Array.from({length:10},(_,i)=>({id:'p'+i,name:'Lanche '+i}));ok(G.searchProducts(many,'lanche').length===4,'no maximo 4 produtos');
// tela e carregamento
const sw=src('src/components/admin/AdminQuickSwitcher.tsx');
ok(/Produtos e cupons encontrados/.test(sw)&&/target: "catalogo"/.test(sw)&&/target: "cupons"/.test(sw),'resultado abre Catalogo ou Cupons');
ok(/Buscar pedido, cliente, produto, cupom ou ferramenta/.test(sw),'texto do campo de busca atualizado');
const loader=src('src/components/admin/useAdminSearchSources.ts');
ok(/getDocs\(collection\(db, "Cupons"\)\)/.test(loader)&&!/(setDoc|addDoc|updateDoc|deleteDoc|writeBatch|runTransaction)/.test(loader),'cupons: so leitura');
ok(/TTL = 5 \* 60_000/.test(loader)&&/inflight/.test(loader)&&/slice\(0, 300\)/.test(loader),'uma leitura por vez, no maximo a cada 5 min e limitada a 300');
ok(/if \(!open\) return;/.test(loader),'so le quando a busca abre');
const page=src('src/app/admin/page.tsx');
ok(/\(quickSwitcherOpen \|\| quickEverOpened\)/.test(page)&&/AdminQuickSwitcherWithSources/.test(page),'painel so monta a busca (e suas leituras) depois da primeira abertura');
ok(!/useCatalog|CatalogoProdutos/.test(page),'painel principal nao ganhou leitura de cardapio');
console.log(`UX08b busca produtos e cupons: ${n} contratos OK`);
