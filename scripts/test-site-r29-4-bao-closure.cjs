'use strict';
/**
 * R29.4 F01 Terminal Closure Behavioral Suite (real src/data/products.ts catalog).
 * Covers G01 (full J1 distinct sandwiches + drink), G02 (positional edits on BOTH combos and independent sandwiches),
 * G03 (ambiguity clarification + pending resolution without merging distinct customizations),
 * G04 (grouping/substitution preserves attributes and drinks without duplicating or dropping),
 * J5 preservation (Coca Zero 200ml unavailable -> only real Zero variants), and unseen paraphrases.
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

// J1: Full intent verification (2 different sandwiches + 1x Coca-Cola 1L Zero)
const j1Text = 'Quero um combo pra duas pessoas, com dois lanches diferentes um do outro e uma Coca Zero de 1 litro pra acompanhar, pode montar?';
const j1Drinks = findBaoMentions(products, j1Text).filter((m) => m.candidates.length === 1 && /bebida/i.test(m.candidates[0].category));
assert.equal(j1Drinks.length, 1, 'J1 must identify exactly 1 drink');
assert.equal(j1Drinks[0].candidates[0].id, 'coca-1l-zero', 'J1 drink must be coca-1l-zero');
assert.equal(j1Drinks[0].quantity, 1, 'J1 drink quantity must be 1');

// Check useBaoAsk handles "diferentes" without requiring a budget
const askSrc = fs.readFileSync(path.join(root, 'src/components/layout/bao-chat/useBaoAsk.ts'), 'utf8');
assert.match(askSrc, /wantsDifferent\s*=\s*(?:DIFFERENT_SANDWICHES_RE\.test\(value\)|\/\\bdiferentes\?\\b\/i\.test\(value\))/, 'useBaoAsk must compose distinct sandwiches for wantsDifferent requests');

// J2 (G02): Positional edits on 2 INDEPENDENT sandwiches + 1x Coca-Cola 1L Zero
const independentPlan = {
  lines: [
    { productId: 'uai', quantity: 1, without: [] },
    { productId: 'trem', quantity: 1, without: [] },
    { productId: 'coca-1l-zero', quantity: 1, without: [] },
  ],
  mode: 'delivery',
  budget: null,
  people: 2,
};
const j2Ind = readBaoPlanTurn(
  independentPlan,
  'Na verdade deixa assim: o primeiro lanche sem salsicha; o segundo sem milho e põe bacon nele, e mantém a Coca Zero de 1 litro',
  products,
);
assert.equal(j2Ind.intent, 'correction', 'J2 independent must be correction');
assert.deepEqual(j2Ind.changed, ['items'], 'J2 independent must mutate items');
assert.equal(j2Ind.unhandled, undefined, 'J2 independent must handle all clauses: ' + JSON.stringify(j2Ind.unhandled));
const u1 = j2Ind.plan.lines.find((l) => l.productId === 'uai');
const u2 = j2Ind.plan.lines.find((l) => l.productId === 'trem');
const drink = j2Ind.plan.lines.find((l) => l.productId === 'coca-1l-zero');
assert.ok(u1 && u1.without.includes('salsicha') && !u1.without.includes('milho'), 'unit 1 removes salsicha only');
assert.ok(u2 && u2.without.includes('milho') && !(u2.without.includes('bacon')) && (u2.extra || []).includes('bacon'), 'unit 2 removes milho and adds bacon');
assert.ok(drink && drink.quantity === 1, 'Coca-Cola 1L Zero preserved untouched');

// J2 (G02): Splitting 2x SAME independent sandwich when only 1st/2nd is edited
const samePairPlan = {
  lines: [
    { productId: 'uai', quantity: 2, without: [] },
    { productId: 'coca-1l-zero', quantity: 1, without: [] },
  ],
  mode: 'delivery',
  budget: null,
  people: 2,
};
const j2Split = readBaoPlanTurn(samePairPlan, '1º sem salsicha, 2º põe bacon', products);
assert.equal(j2Split.plan.lines.length, 3, '2x same sandwich edited differently must split into 2 distinct food lines + drink');
assert.ok(j2Split.plan.lines.some((l) => l.productId === 'uai' && l.quantity === 1 && l.without.includes('salsicha')), '1st Uai sem salsicha');
assert.ok(j2Split.plan.lines.some((l) => l.productId === 'uai' && l.quantity === 1 && (l.extra || []).includes('bacon')), '2nd Uai +bacon');
assert.ok(j2Split.plan.lines.some((l) => l.productId === 'coca-1l-zero' && l.quantity === 1), 'drink preserved');

// J3 (G03): Ambiguous pronominal removal on independent sandwiches MUST ask clarification
const j3Amb = readBaoPlanTurn(independentPlan, 'tira o milho dele', products);
assert.deepEqual(j3Amb.changed, [], 'J3 ambiguous must not mutate independent plan');
assert.ok(j3Amb.plan.pendingUnit && j3Amb.plan.pendingUnit.action === 'remove', 'J3 ambiguous must emit pendingUnit for structured clarification');
const j3Resolved = readBaoPlanTurn(j3Amb.plan, 'do segundo lanche', products);
assert.equal(j3Resolved.plan.pendingUnit, undefined, 'pendingUnit cleared after clarification');

// J3 (G03): Resolving pending choice must NOT merge into an existing line with different extra/without
const pendingWithExtra = {
  lines: [
    { productId: 'uai', quantity: 1, without: ['presunto'], extra: ['bacon'] },
    { productId: 'coca-1l-zero', quantity: 2, without: [] },
  ],
  mode: null,
  budget: null,
  people: null,
  pending: [{ said: 'lanch', quantity: 1, options: ['uai', 'trem'], note: 'sem presunto' }],
};
const resolved = readBaoPlanTurn(pendingWithExtra, 'uai', products);
assert.equal(resolved.plan.lines.filter((l) => l.productId === 'uai').length, 2, 'must NOT merge plain sem presunto into sem presunto + bacon');
assert.ok(resolved.plan.lines.some((l) => l.productId === 'coca-1l-zero' && l.quantity === 2), 'must preserve 2x coca-1l-zero');

// J4 (G04): Collective request -> pending resolution preserves 2x Uai sem presunto + 2x Coca-Cola 1L Zero
const j4Start = readBaoPlanTurn(EMPTY_BAO_PLAN, 'Quero dois lanches iguais, os dois sem presunto, e mais duas Coca Zero 1L', products);
assert.ok(j4Start.plan.lines.some((l) => l.productId === 'coca-1l-zero' && l.quantity === 2));
const j4Done = readBaoPlanTurn(j4Start.plan, 'uai', products);
assert.ok(j4Done.plan.lines.some((l) => l.productId === 'uai' && l.quantity === 2 && l.without.includes('presunto')), '2x Uai sem presunto');
assert.ok(j4Done.plan.lines.some((l) => l.productId === 'coca-1l-zero' && l.quantity === 2), '2x Coca-Cola 1L Zero preserved');
const q4 = quoteBaoPlan(j4Done.plan, products, () => []);
assert.equal(q4.units, 4, 'total 4 units (2 sandwiches + 2 drinks)');

// J5 (PRESERVED): Coca Zero 200ml unavailable -> only real Zero variants, never regular Coca
const j5 = readBaoPlanTurn(EMPTY_BAO_PLAN, 'Quero uma Coca sem açúcar de 200ml', products);
assert.equal(j5.plan.lines.length, 0);
assert.deepEqual(j5.ambiguous.options, ['coca-310-zero', 'coca-1l-zero']);
assert.equal(j5.ambiguous.note, '');

// Unseen paraphrase: collective "nos dois lanches" on independent pair
const unseen = readBaoPlanTurn(samePairPlan, 'nos dois lanches sem cebola, mantém a coca zero 1 litro', products);
assert.ok(unseen.plan.lines.some((l) => l.productId === 'uai' && l.quantity === 2 && l.without.includes('cebola')), 'collective unseen paraphrase applies to both');
assert.ok(unseen.plan.lines.some((l) => l.productId === 'coca-1l-zero' && l.quantity === 1), 'drink preserved in unseen paraphrase');

console.log('R29.4 F01 CLOSURE PASS');
