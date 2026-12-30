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
