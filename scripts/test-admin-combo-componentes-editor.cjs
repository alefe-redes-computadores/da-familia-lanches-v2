require("./lib/feature-source.cjs");
const fs=require('fs');const ts=require('typescript');
const load=(f)=>{const src=ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;const m={exports:{}};new Function('module','exports','require',src)(m,m.exports,require);return m.exports;};
const {suggestComboComponents,missingSuggestions,isBaseProduct}=load('src/lib/comboSuggest.ts');
const eq=(a,b,msg)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw new Error(msg+': '+JSON.stringify(a))};
const P=[
 {id:'uai',name:'Uai',category:'tradicionais'},{id:'trem',name:'Trem',category:'tradicionais'},{id:'trembao',name:'TremBão',category:'tradicionais'},
 {id:'fanta-1l',name:'Fanta 1L',category:'bebidas'},{id:'kuat-2l',name:'Kuat Guaraná 2L',category:'bebidas'},
 {id:'promo-2',name:'5 Uai + 1 Kuat 2L (Brinde)',category:'promocoes',bundleItems:[{productId:'uai',quantity:5}]},
 {id:'combo-7-uai',name:'Combo 7 Uai',category:'promocoes'},
];
const ids=(r)=>r.items.map(i=>i.quantity+'x'+i.productId);
eq(ids(suggestComboComponents({id:'x',name:'3 Trem + 1 Fanta 1L'},P)),['3xtrem','1xfanta-1l'],'nome obvio vira sugestao');
eq(ids(suggestComboComponents({id:'x',name:'4 TremBão + 1 Fanta 1L'},P)),['4xtrembao','1xfanta-1l'],'TremBao nao confunde com Trem');
eq(ids(suggestComboComponents({id:'combo-5-uai',name:'Combo 5 UAI'},P)),['5xuai'],'Combo 5 UAI leva so 5 Uai, sem refrigerante');
eq(ids(suggestComboComponents({id:'p',name:'5 Uai + 1 Kuat 2L (Brinde)'},P)),['5xuai','1xkuat-2l'],'brinde entre parenteses nao atrapalha');
eq(ids(suggestComboComponents({id:'x',name:'Promoção Tremenda',description:'3 Burgers Trem\n1 Fanta 1L'},P)),['3xtrem','1xfanta-1l'],'sem nome claro usa a descricao');
eq(suggestComboComponents({id:'x',name:'Promoção Tremenda'},P).items,[],'sem pista nao inventa');
eq(suggestComboComponents({id:'x',name:'2 Xpto + 1 Fanta 1L'},P).unmatched,['2 Xpto'],'o que nao reconhece e informado');
eq(isBaseProduct({id:'a',name:'Combo 7 Uai',category:'promocoes'}),false,'combo nao e produto base');
eq(isBaseProduct({id:'a',name:'Uai',category:'tradicionais'}),true,'lanche e produto base');
eq(missingSuggestions(suggestComboComponents({id:'x',name:'3 Trem + 1 Fanta 1L'},P),[{productId:'trem'}]).map(i=>i.productId),['fanta-1l'],'nao repete o que ja esta vinculado');
const ed=fs.readFileSync('src/components/admin/ComboComponentsEditor.tsx','utf8');
if(!/inputMode="numeric"/.test(ed)||!/Diminuir quantidade/.test(ed)||!/Aumentar quantidade/.test(ed)) throw new Error('quantidade precisa de campo livre e botoes - e +');
if(/Math\.max\(1,Number\(e\.target\.value\)/.test(fs.readFileSync('src/components/admin/CatalogAdmin.tsx','utf8'))) throw new Error('quantidade do combo voltou a forcar 1 a cada tecla');
if(!/Remover/.test(ed)||!/searchable/.test(ed)) throw new Error('remover com rotulo e busca na lista sao obrigatorios');
const cat=fs.readFileSync('src/components/admin/CatalogAdmin.tsx','utf8');
if(/if\(candidate\)setProductDraft\(\{\.\.\.productDraft,bundleItems:\[\.\.\.productDraft\.bundleItems,\{productId:candidate\.id/.test(cat)) throw new Error('adicionar componente nao pode escolher produto sozinho');
if(/Resumo do que será vinculado|COMPOSIÇÃO OPERACIONAL|Fonte operacional do pedido|Vínculo identificado/.test(cat+ed)) throw new Error('jargao antigo voltou no editor de combo');
console.log('Editor de componentes do combo OK');
