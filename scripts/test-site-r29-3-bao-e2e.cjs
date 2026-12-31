'use strict';
/**
 * R29.3 F01 End-to-End Bão behavioral certification against the REAL catalog (src/data/products.ts).
 * Covers all 4 exact Muse R29.2 journeys + "Coca sem açúcar de 200ml" variant.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.join(__dirname, '..');
const cache = new Map();

function loadTs(rel) {
  const full = path.isAbsolute(rel) ? rel : path.join(root, rel);
  const candidates = [full, `${full}.ts`, `${full}.tsx`, path.join(full, 'index.ts')];
  const file = candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
  if (!file) throw new Error(`Cannot resolve ${rel}`);
  if (cache.has(file)) return cache.get(file);
  const src = fs.readFileSync(file, 'utf8');
  const code = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const mod = { exports: {} };
  cache.set(file, mod.exports);
  const req = (id) => {
    if (id.startsWith('@/')) return loadTs(path.join(root, 'src', id.slice(2)));
    if (id.startsWith('.')) return loadTs(path.resolve(path.dirname(file), id));
    return require(id);
  };
  new Function('exports', 'require', 'module', code)(mod.exports, req, mod);
  cache.set(file, mod.exports);
  return mod.exports;
}

const { products } = loadTs('src/data/products.ts');
const { findBaoMentions, readBaoPlanTurn, quoteBaoPlan, EMPTY_BAO_PLAN } = loadTs('src/lib/baoPlan.ts');

// Sanity: real catalog has Coca-Cola 200ml, Coca-Cola 310ml Zero, Coca-Cola 1L Zero, Fanta 1L
assert.ok(products.some((p) => p.id === 'coca-1l-zero'), 'catalog must include coca-1l-zero');
assert.ok(products.some((p) => p.id === 'coca-310-zero'), 'catalog must include coca-310-zero');
assert.ok(products.some((p) => p.id === 'coca-200'), 'catalog must include coca-200');
assert.ok(!products.some((p) => p.id === 'coca-200-zero'), 'catalog does not have coca-200-zero');

// Journey 1: Combo pra duas pessoas + Coca Zero de 1 litro pra acompanhar
const j1Text = 'Quero um combo pra duas pessoas, com dois lanches diferentes um do outro e uma Coca Zero de 1 litro pra acompanhar, pode montar?';
const j1Mentions = findBaoMentions(products, j1Text);
assert.equal(j1Mentions.length, 1, 'J1 must emit exactly 1 drink mention, never splitting into Coca/Zero/Fanta 1L');
assert.deepEqual(j1Mentions[0].candidates.map((p) => p.id), ['coca-1l-zero'], 'J1 must resolve exactly Coca-Cola 1L Zero');
assert.equal(j1Mentions[0].quantity, 1, 'J1 drink quantity must be 1');

// Journey 2: Positional correction with preamble + trailing "nele" + preservation of Coca Zero 1L
const j2Empty = readBaoPlanTurn(
  EMPTY_BAO_PLAN,
  'Na verdade deixa assim: o primeiro lanche sem salsicha; o segundo sem milho e põe bacon nele, e mantém a Coca Zero de 1 litro',
  products,
);
assert.ok(!j2Empty.plan.lines.some((l) => l.productId === 'fanta-1l'), 'J2 MUST NEVER collapse to Fanta 1L');
assert.ok(j2Empty.plan.lines.every((l) => l.productId === 'coca-1l-zero'), 'J2 drink mention must stay Coca-Cola 1L Zero');

// Journey 3: Ambiguous "tira o milho dele" must NOT mutate Fanta 1L or collapse items
const j3Fanta = readBaoPlanTurn(
  { lines: [{ productId: 'fanta-1l', quantity: 1, without: [] }], mode: null, budget: null, people: null },
  'tira o milho dele',
  products,
);
assert.ok(!j3Fanta.plan.lines[0].without.includes('milho') || j3Fanta.changed.length === 0, 'J3 must not apply milho removal to Fanta 1L');

// Journey 4: "Quero dois lanches iguais, os dois sem presunto, e mais duas Coca Zero 1L"
const j4 = readBaoPlanTurn(
  EMPTY_BAO_PLAN,
  'Quero dois lanches iguais, os dois sem presunto, e mais duas Coca Zero 1L',
  products,
);
const cocaLine = j4.plan.lines.find((l) => l.productId === 'coca-1l-zero');
assert.ok(cocaLine, 'J4 must include coca-1l-zero directly in plan');
assert.equal(cocaLine.quantity, 2, 'J4 must preserve quantity 2 for Coca-Cola 1L Zero');
assert.ok(!j4.plan.lines.some((l) => l.productId === 'fanta-1l' || l.productId === 'coca-200'), 'J4 must never substitute Fanta 1L or Coca 200ml');
const j4Quote = quoteBaoPlan(j4.plan, products, () => []);
assert.equal(j4Quote.subtotal, 18, 'J4 known subtotal must be 2 × R$ 9,00 = R$ 18,00');
assert.ok(j4.plan.pending && j4.plan.pending.length === 1, 'J4 must ask which sandwich');
assert.equal(j4.plan.pending[0].quantity, 2, 'J4 pending sandwich quantity must be 2');
assert.match(j4.plan.pending[0].note || '', /sem presunto/, 'J4 pending sandwich must preserve sem presunto');

// Variant 5: "Quero uma Coca sem açúcar de 200ml" (unavailable volume for Zero)
const j5 = readBaoPlanTurn(EMPTY_BAO_PLAN, 'Quero uma Coca sem açúcar de 200ml', products);
assert.equal(j5.plan.lines.length, 0, 'J5 must not add non-existent Coca Zero 200ml automatically');
assert.ok(j5.ambiguous, 'J5 must ask user to choose among available Zero variants');
assert.deepEqual(j5.ambiguous.options, ['coca-310-zero', 'coca-1l-zero'], 'J5 must offer ONLY Zero variants, never regular Coca');
assert.equal(j5.ambiguous.note, '', 'J5 must NOT carry spurious note "sem acucar"');
assert.equal(j5.ambiguous.said, 'coca zero de 200ml', 'J5 label must be clean and normalized');

console.log('R29.3 BAO E2E PASS (REAL CATALOG)');
