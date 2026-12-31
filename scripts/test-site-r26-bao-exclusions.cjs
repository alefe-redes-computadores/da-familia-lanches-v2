'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const cache = new Map();
function load(rel) {
  const file = path.resolve(root, rel);
  if (cache.has(file)) return cache.get(file).exports;
  const m = { exports: {} };
  cache.set(file, m);
  const src = fs.readFileSync(file, 'utf8');
  const out = ts.transpileModule(src, {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const req = (id) => {
    if (id.startsWith('@/')) {
      const base = path.resolve(root, 'src', id.slice(2));
      for (const p of [base, base + '.ts', base + '.tsx', path.join(base, 'index.ts')]) {
        if (fs.existsSync(p) && fs.statSync(p).isFile()) return load(path.relative(root, p));
      }
    }
    if (id.startsWith('.')) {
      const base = path.resolve(path.dirname(file), id);
      for (const p of [base, base + '.ts', base + '.tsx', path.join(base, 'index.ts')]) {
        if (fs.existsSync(p) && fs.statSync(p).isFile()) return load(path.relative(root, p));
      }
    }
    return require(id);
  };
  new Function('require', 'module', 'exports', out.outputText)(req, m, m.exports);
  return m.exports;
}

const { recommendDFLProducts } = load('src/lib/dflAssistRecommendations.ts');

const catalog = [
  { id: 'bao-mussarela', name: 'Bão', category: 'Lanches', price: 24, disponivel: true, description: 'Pão, hambúrguer, alface, tomate, mussarela' },
  { id: 'cheddar-bacon', name: 'Cheddar Especial', category: 'Lanches', price: 29, disponivel: true, description: 'Pão, hambúrguer, cheddar, bacon' },
  { id: 'frango-catupiry', name: 'Frango Cremoso', category: 'Lanches', price: 27, disponivel: true, description: 'Pão, frango, catupiry' },
  { id: 'misto-presunto', name: 'Misto', category: 'Lanches', price: 18, disponivel: true, description: 'Pão, presunto, queijo prato' },
  { id: 'puro-simples', name: 'Simples da Casa', category: 'Lanches', price: 20, disponivel: true, description: 'Pão, hambúrguer artesanal, alface e tomate' },
  { id: 'coca-lata', name: 'Coca-Cola Lata', category: 'Bebidas', price: 6, disponivel: true, description: 'Refrigerante 350ml' },
];

// B04: "sem queijo" must exclude mussarela, cheddar, catupiry, and queijo prato.
const noCheese = recommendDFLProducts(catalog, { query: 'lanche sem queijo' }, 10).map((r) => r.product.id);
assert.deepEqual(noCheese, ['puro-simples'], `expected only puro-simples, got ${noCheese.join(', ')}`);

// B04: "sem presunto" must exclude presunto.
const noHam = recommendDFLProducts(catalog, { query: 'lanche sem presunto' }, 10).map((r) => r.product.id);
assert.ok(!noHam.includes('misto-presunto'), 'misto-presunto must be excluded');
assert.ok(noHam.includes('puro-simples'), 'puro-simples must remain eligible');

// B04: "sem porco" must exclude bacon and presunto.
const noPork = recommendDFLProducts(catalog, { query: 'lanche sem porco' }, 10).map((r) => r.product.id);
assert.ok(!noPork.includes('cheddar-bacon'), 'bacon must be excluded by sem porco');
assert.ok(!noPork.includes('misto-presunto'), 'presunto must be excluded by sem porco');
assert.ok(noPork.includes('puro-simples'), 'puro-simples must remain eligible');

// B04: combined exclusion.
const noCheeseNoBacon = recommendDFLProducts(catalog, { query: 'lanche sem queijo e sem bacon' }, 10).map((r) => r.product.id);
assert.deepEqual(noCheeseNoBacon, ['puro-simples']);

console.log('R26 B04 BAO EXCLUSIONS PASS: sem queijo excludes mussarela/cheddar/catupiry/prato; sem presunto/porco respected.');

// R28: cardápio distinto por unidade, continuidade e contrato real usado no modal/checkout.
const { mergeBaoTurnWithKind, EMPTY_BAO_CONTEXT } = load('src/lib/baoConversation.ts');
const { baoOffers } = load('src/lib/baoOffers.ts');
const { readBaoPlanTurn, quoteBaoPlan, EMPTY_BAO_PLAN } = load('src/lib/baoPlan.ts');
const { comboUnits, normalizeUnitRemovals, describeUnitChoices } = load('src/lib/comboRemovals.ts');
const a = {id:'a',name:'Alfa',category:'tradicionais',price:15,disponivel:true,description:'Pão, mussarela',detailsItems:['Pão','Mussarela'],removableIngredients:[{id:'m',label:'Mussarela'}]};
const b = {id:'b',name:'Beta',category:'tradicionais',price:15,disponivel:true,description:'Pão, presunto',detailsItems:['Pão','Presunto'],removableIngredients:[{id:'p',label:'Presunto'}]};
const combo = {id:'c',name:'Combo Dupla',category:'combos',price:30,disponivel:true,description:'Alfa e Beta',bundleItems:[{productId:'a',quantity:1},{productId:'b',quantity:1}]};
const menu=[a,b,combo], lookup=new Map(menu.map(p=>[p.id,p]));
for(const said of ['combo sem queijo e presunto','combo sem queijo e sem presunto']){
  const ctx=mergeBaoTurnWithKind(EMPTY_BAO_CONTEXT,said).ctx;
  assert.deepEqual(ctx.excluded.sort(),['presunto','queijo']);
  const offer=baoOffers(ctx,menu,lookup).find(x=>x.product.id==='c');
  assert.ok(offer,'combo personalizável deve aparecer');
  assert.deepEqual(offer.unitKeys,['1:m','2:p']);
}
let ctx=mergeBaoTurnWithKind(EMPTY_BAO_CONTEXT,'combo sem queijo').ctx;
ctx=mergeBaoTurnWithKind(ctx,'e sem presunto').ctx;
assert.deepEqual(ctx.excluded.sort(),['presunto','queijo']);
let plan=readBaoPlanTurn(EMPTY_BAO_PLAN,'quero 1 Combo Dupla sem queijo',menu).plan;
assert.equal(plan.lines[0].productId,'c');
plan=readBaoPlanTurn(plan,'e sem presunto',menu,['c']).plan;
const row=quoteBaoPlan(plan,menu).rows[0];
assert.deepEqual(row.unitKeys,['1:m','2:p']);
const units=comboUnits(combo,menu);
const raw=units.map(u=>({unit:u.unit,removed:u.removable.filter(i=>row.unitKeys.includes(u.unit+':'+i.id)).map(i=>i.id)}));
const normalized=normalizeUnitRemovals(units,raw);
assert.deepEqual(normalized,[{unit:1,removed:['m']},{unit:2,removed:['p']}]);
assert.match(describeUnitChoices(units,normalized),/Lanche 1 \(Alfa\): sem mussarela.*Lanche 2 \(Beta\): sem presunto/);
const locked=[a,{...b,removableIngredients:[]},combo];
assert.ok(!baoOffers(ctx,locked,new Map(locked.map(p=>[p.id,p]))).some(x=>x.product.id==='c'),'componente sem permissão não pode ser anunciado sem presunto');
assert.ok(quoteBaoPlan(plan,locked).rows[0].unconfirmed.includes('presunto'));
console.log('R28: combo distinto, exclusões encadeadas e seleções por unidade validadas.');

// R29: shared ingredient is not authorization for every unit; explicit unit and all scopes differ.
const repeated={...b,description:'Pão, presunto, mussarela',detailsItems:['Pão','Presunto','Mussarela'],removableIngredients:[...b.removableIngredients,{id:'m2',label:'Mussarela'}]};
const drink={id:'f',name:'Fanta',category:'bebidas',price:6,disponivel:true,description:'Refrigerante'};
const menu29=[a,repeated,combo,drink];
const initial29={...EMPTY_BAO_PLAN,lines:[{productId:'c',quantity:1,without:['queijo']},{productId:'f',quantity:1,without:[]}]};
assert.deepEqual(quoteBaoPlan(initial29,menu29).rows[0].unitKeys,[]);
assert.deepEqual(quoteBaoPlan(initial29,menu29).rows[0].unitReview,['queijo']);
const first29=readBaoPlanTurn(initial29,'sem queijo no primeiro lanche',menu29,['c','f']).plan;
assert.deepEqual(quoteBaoPlan(first29,menu29).rows[0].unitKeys,['1:m']);
const second29=readBaoPlanTurn(first29,'sem presunto no segundo lanche',menu29,['c','f']).plan;
assert.deepEqual(quoteBaoPlan(second29,menu29).rows[0].unitKeys,['1:m','2:p']);
assert.deepEqual(second29.lines[1],initial29.lines[1]);
const all29=readBaoPlanTurn(initial29,'sem queijo em todos os lanches',menu29,['c','f']).plan;
assert.deepEqual(quoteBaoPlan(all29,menu29).rows[0].unitKeys,['1:m','2:m2']);
const {readBaoCustomize}=load('src/lib/baoSuggestions.ts');
const multi29={...EMPTY_BAO_PLAN,lines:[{productId:'a',quantity:1,without:[]},{productId:'b',quantity:1,without:[]},{productId:'f',quantity:1,without:[]}]};
const changed29=readBaoCustomize('tira mussarela do primeiro',multi29,[a,repeated,drink],()=>[]);
assert.equal(changed29.lines.length,3);
assert.deepEqual(changed29.lines.slice(1),multi29.lines.slice(1));
const zero29=mergeBaoTurnWithKind(EMPTY_BAO_CONTEXT,'quero lanche e Coca Zero',()=>true).ctx;
assert.ok(!zero29.terms.includes('zero'));
console.log('R29 escopo individual, bebida preservada, confirmação e preferência PASS');
