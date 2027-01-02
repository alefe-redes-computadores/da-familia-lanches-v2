require("./lib/feature-source.cjs");
const fs=require('fs'),ts=require('typescript');
const mods={};
const load=(f)=>{if(mods[f])return mods[f].exports;const src=ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;const m={exports:{}};mods[f]=m;new Function('module','exports','require',src)(m,m.exports,(p)=>p.startsWith('@/')?load('src/'+p.slice(2)+'.ts'):require(p));return m.exports};
const {impliedNameItems,displayComposition}=load('src/lib/catalogComposition.ts');
const {drinksMentioned}=load('src/lib/comboDrinkCheck.ts');
const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw new Error(m+': '+JSON.stringify(a))};
const P=[{id:'trem',name:'Trem',category:'tradicionais',price:10},{id:'fanta-1l',name:'Fanta 1L',category:'bebidas',price:9},
 {id:'c',name:'3 Trem + 1 Fanta 1L',category:'promocoes',price:44.99,bundleItems:[{productId:'trem',quantity:3}]},
 {id:'c5',name:'Combo 5 Trem',category:'promocoes',price:40,bundleItems:[{productId:'trem',quantity:5}]}];
const c=P[2];
eq(impliedNameItems(c,P).map(i=>i.quantity+'x'+i.product.id),['1xfanta-1l'],'bebida do nome aparece mesmo sem estar vinculada');
eq(displayComposition(c,P).map(i=>i.quantity+'x'+(i.product&&i.product.id)),['3xtrem','1xfanta-1l'],'composicao exibida junta cadastro e nome');
eq(impliedNameItems(P[3],P),[],'combo sem bebida no nome nao ganha bebida');
if(drinksMentioned(c).length!==1)throw new Error('bebida citada no nome deve ser detectada');
const {selectSmartCartSuggestions}=load('src/lib/smartCart.ts');
const {catalogDrinkPresence}=load('src/lib/one/catalogDrinkPresence.ts');
const cart=p=>({...p,cartId:p.id,quantity:1,selectedAddons:[],observation:''});
eq(catalogDrinkPresence([c],new Map(P.map(p=>[p.id,p]))),'uncertain','texto anunciado nao e componente confirmado');
eq(selectSmartCartSuggestions([cart(c)],P).some(x=>x.kind==='drink'),false,'carrinho nao pode sugerir bebida se o combo ja cita uma');
eq(selectSmartCartSuggestions([cart(P[0])],P).some(x=>x.kind==='drink'),true,'lanche sem bebida admite sugestao');
if(!/displayComposition/.test(fs.readFileSync('src/components/ui/CartModal.tsx','utf8')))throw new Error('carrinho mostra o que vem no combo');
if(/Como desbloquear/.test(fs.readFileSync('src/components/ui/ProductDetailsModal.tsx','utf8')))throw new Error('botao Como desbloquear confuso voltou');
console.log('Composicao do combo visivel OK');
if(!/displayComposition\(product, products\)/.test(fs.readFileSync('src/components/admin/CatalogAdmin.tsx','utf8')))throw new Error('lista do painel mostra o que vem no combo');
