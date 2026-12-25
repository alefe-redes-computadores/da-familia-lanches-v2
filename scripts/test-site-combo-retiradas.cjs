// Retiradas por lanche no combo: regra única para tela e servidor, sobre cardápio inventado.
const assert=require('node:assert'),fs=require('fs'),path=require('path'),ts=require('typescript'),Module=require('module');
const root=path.join(__dirname,'..');
const load=(rel)=>{const m=new Module(rel);m.paths=Module._nodeModulePaths(root);m._compile(ts.transpileModule(fs.readFileSync(path.join(root,rel),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,rel);return m.exports;};
const combo=load('src/lib/comboRemovals.ts');
const P=(id,name,extra={})=>({id,name,price:20,category:'tradicionais',description:'x',image:'',...extra});
const R=(...l)=>({removableIngredients:l.map(x=>({id:x.toLowerCase(),label:x}))});
const catalog=[P('j','Jatobá',R('Cebola','Tomate')),P('i','Ipê',R('Picles')),P('g','Refri',{category:'bebidas'})];
const trio=P('t','Trio',{bundleItems:[{productId:'j',quantity:2},{productId:'i',quantity:1},{productId:'g',quantity:1}]});
const units=combo.comboUnits(trio,catalog);
assert.deepEqual(units.map(u=>u.name),['Jatobá','Jatobá','Ipê'],'um por lanche, sem a bebida');
const choices=combo.normalizeUnitRemovals(units,[{unit:3,removed:['picles']},{unit:1,removed:['tomate','cebola']},{unit:2,removed:['cebola','tomate']}]);
assert.equal(combo.describeUnitRemovals(units,choices),'Lanches 1 e 2 (Jatobá): sem cebola e sem tomate. Lanche 3 (Ipê): sem picles');
for(const bad of [[{unit:4,removed:['cebola']}],[{unit:3,removed:['cebola']}],[{unit:1,removed:['cebola']},{unit:1,removed:['tomate']}],{},[{unit:1}]])
  assert.equal(combo.normalizeUnitRemovals(units,bad),null,'escolha inexistente é recusada, nunca descartada');
assert.equal(combo.describeUnitRemovals(units,[]),'');
assert.deepEqual(combo.comboUnits(catalog[0],catalog),[],'lanche avulso não é combo');
const route=fs.readFileSync(path.join(root,'src/app/api/orders/route.ts'),'utf8');
assert.ok(route.includes('normalizeUnitRemovals(units, line.unitRemovals ?? [])')&&route.includes('!line.observation.startsWith(describeUnitChoices(units, choices, placed, selectedAddons))'),'servidor confere escolhas e recado');
// Adicional por lanche: só atribui o que foi cobrado, no lanche que aceita; o texto da cozinha diz qual.
const bought=[{id:'bacon',name:'Bacon'},{id:'ovo',name:'Ovo'}];
const placed=combo.normalizeUnitAdditions(units,[{unit:2,added:['bacon']}],bought);
assert.equal(combo.describeUnitChoices(units,[{unit:2,removed:['cebola']}],placed,bought),'Lanche 2 (Jatobá): sem cebola, com bacon');
assert.equal(combo.describeUnitChoices(units,choices),combo.describeUnitRemovals(units,choices));
for(const bad of [[{unit:1,added:['bacon']},{unit:2,added:['bacon']}],[{unit:1,added:['queijo']}],[{unit:1,added:['ovo','ovo']}],[{unit:9,added:['ovo']}]])
  assert.equal(combo.normalizeUnitAdditions(units,bad,bought),null,'nunca atribui além do cobrado');
assert.equal(combo.normalizeUnitAdditions([{...units[0],addonIds:['ovo']}],[{unit:1,added:['bacon']}],bought),null,'lanche que não aceita é recusado');
console.log('OK combo retiradas e adicionais por lanche');
