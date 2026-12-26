require("./lib/feature-source.cjs");
// Completude do cardápio: estados por produto, resumo, candidatos por ingrediente e lote de retiradas (sem inventar permissão).
const assert=require('assert'),fs=require('fs'),ts=require('typescript'),Module=require('module'),path=require('path');
function load(file){const src=fs.readFileSync(file,'utf8');const out=ts.transpileModule(src,{compilerOptions:{module:'commonjs',target:'es2020',esModuleInterop:true}}).outputText;const m=new Module(file);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m.require=(r)=>r.startsWith('./')?load(path.join(path.dirname(file),r+'.ts')):require(r);m._compile(out,file);return m.exports}
const c=load(path.resolve('src/lib/catalogCompleteness.ts'));
const burger={id:'b',name:'Bão',category:'tradicionais',detailsItems:['Pão','Hambúrguer','Cebola','Tomate']};
const frango={id:'f',name:'Frango',category:'tradicionais',detailsItems:['Pão','Filé de frango','Cebola']};
const semLista={id:'n',name:'Novo',category:'tradicionais'};
const bebida={id:'c',name:'Coca',category:'bebidas'};
const combo={id:'k',name:'Combo',category:'combos',bundleItems:[{productId:'b',quantity:1}]};
const comRetirada={id:'r',name:'Cadim',category:'tradicionais',detailsItems:['Pão','Salsicha'],removableIngredients:[{id:'salsicha',label:'Salsicha'}]};
const all=[burger,frango,semLista,bebida,combo,comRetirada];
assert.deepEqual([c.assessProductCompleteness(bebida).ingredients,c.assessProductCompleteness(bebida).removals],['na','na'],'bebida não tem lista nem retirada');
assert.equal(c.assessProductCompleteness(combo).removals,'na','combo: a composição vem dos lanches');
assert.equal(c.assessProductCompleteness(semLista).ingredients,'missing');
assert.equal(c.assessProductCompleteness(burger).removals,'not-configured');
assert.equal(c.assessProductCompleteness(comRetirada).removals,'configured');
assert.deepEqual(c.productGaps(semLista),['ingredients'],'sem lista: primeiro a lista');
assert.deepEqual(c.productGaps(burger),['confirm','removals']);
assert.deepEqual(c.productGaps(comRetirada),['confirm'],'retirada definida; falta só confirmar a lista');
// decisões explícitas do dono: nunca vêm ligadas
const decidido={...burger,id:'z',name:'Decidido',ingredientsComplete:true,noRemovalsAllowed:true};
assert.deepEqual([c.assessProductCompleteness(decidido).ingredients,c.assessProductCompleteness(decidido).removals],['complete','none-allowed']);
assert.deepEqual(c.productGaps(decidido),[],'lista confirmada e "sem retirada" decidido: nada pendente');
assert.equal(c.assessProductCompleteness(burger).removals,'not-configured','sem decisão ≠ sem retirada');
assert.equal(c.assessProductCompleteness({...semLista,noRemovalsAllowed:true,ingredientsComplete:true}).ingredients,'missing','declaração sem lista não vale');
assert.equal(c.assessProductCompleteness({...comRetirada,noRemovalsAllowed:true}).removals,'configured','retirada definida vence "sem retirada"');
assert.deepEqual(c.summarizeCatalogCompleteness(all),{eligible:4,withIngredients:3,confirmedComplete:0,removalsDecided:1,missingIngredients:1,toConfirm:3,missingRemovals:2});
assert.deepEqual(c.summarizeCatalogCompleteness([...all,decidido]),{eligible:5,withIngredients:4,confirmedComplete:1,removalsDecided:2,missingIngredients:1,toConfirm:3,missingRemovals:2});
const cand=c.removalIngredientCandidates(all);
assert.equal(cand[0].label,'Pão');assert.equal(cand[0].products,3);
assert(cand.find(x=>x.id==='cebola').products===2&&cand.find(x=>x.id==='salsicha').alreadyRemovable===1);
assert(!cand.some(x=>x.id==='coca'),'bebida/combo fora');
// lote: soma, nunca apaga o que já existe, e só atua nos produtos que têm o ingrediente
const batch=c.buildRemovalBatch(all,new Set(['cebola','salsicha']));
assert.deepEqual(batch.items.map(i=>i.id).sort(),['b','f'],'Cadim já tem Salsicha: nada a somar');
assert.deepEqual(batch.items.find(i=>i.id==='b').next,[{id:'cebola',label:'Cebola'}]);
const merged=c.buildRemovalBatch([{...comRetirada,detailsItems:['Pão','Salsicha','Cebola']}],new Set(['cebola']));
assert.deepEqual(merged.items[0].next.map(x=>x.id),['salsicha','cebola'],'retirada já cadastrada é preservada');
assert.equal(c.buildRemovalBatch(all,new Set()).items.length,0,'nada marcado, nada muda');
assert.deepEqual(c.buildRemovalBatch([{id:'x',name:'Dup',category:'tradicionais',detailsItems:['Cebola','cebola']}],new Set(['cebola'])).skipped,['Dup'],'lista ambígua é pulada, não adivinhada');
// o Admin e o servidor continuam sendo a autoridade: o lote usa a ação e a validação já existentes
const panel=fs.readFileSync('src/components/admin/CatalogCompletenessPanel.tsx','utf8'),admin=fs.readFileSync('src/components/admin/CatalogAdmin.tsx','utf8');
assert(/buildRemovalBatch\(/.test(panel)&&/action: "setProductRemovals"/.test(panel)&&!/standardizeProducts/.test(panel),'lote toca só no campo de retiradas (nunca regrava o produto inteiro)');
assert(/action: "setProductComposition"/.test(panel),'confirmações explícitas por lanche');
assert(/<CatalogCompletenessPanel/.test(admin)&&/productGaps\(product\)/.test(admin),'Admin mostra o painel e filtra pelos mesmos estados');
assert(/Sem decisão, o cliente combina a retirada na observação/.test(panel)&&/Nada é marcado sem a sua escolha/.test(panel),'honestidade: nada é marcado sozinho');
assert(!/removableIngredients\s*:\s*\[\s*\{/.test(fs.readFileSync('src/lib/catalogCompleteness.ts','utf8')+panel),'sem lista fixa de retiradas');
const css=fs.readFileSync('src/components/admin/CatalogCompletenessPanel.module.css','utf8');
assert(!/!important/.test(css)&&![...css.matchAll(/font-size:(\d+)px/g)].some(m=>+m[1]<12),'tipografia mínima 12px e sem !important');

// Acabamento ONE do painel: lista plana, caixas de marcação próprias, sem caixa por linha.
{const css=fs.readFileSync('src/components/admin/CatalogCompletenessPanel.module.css','utf8');
 assert(/appearance:none/.test(css)&&/\.row\{[^}]*border:0;border-bottom:1px solid/.test(css),'linhas planas e caixas de marcação próprias');
 assert(!/!important/.test(css),'sem !important');}
console.log('OK Catálogo: completude, candidatos por ingrediente e lote de retiradas protegidos');
