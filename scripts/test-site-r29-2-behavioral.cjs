'use strict';
/**
 * R29.2 Site executable behavioral regressions:
 * - F01: Muse R29.1 paraphrases, no spurious "poe"/"acompanhar", ambiguous "tira o milho dele",
 *        readBaoCustomize pronoun guard.
 * - F03: clearCampaignOrigin prevents residual contamination across orders.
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

const { extractDFLIntent } = loadTs('src/lib/dflAssistRecommendations.ts');
const { readBaoPlanTurn } = loadTs('src/lib/baoPlan.ts');
const { readBaoCustomize } = loadTs('src/lib/baoSuggestions.ts');
const { findBaoMentions } = loadTs('src/lib/baoPlan.ts');

// F01: spurious "acompanhar" and "poe" MUST NOT become terms or exclusions
const askIntent = extractDFLIntent('Quero um combo pra duas pessoas, com dois lanches diferentes um do outro e uma Coca Zero de 1 litro pra acompanhar, pode montar?');
assert.ok(!askIntent.terms.includes('acompanhar'), 'acompanhar must not be a product filter term');

const poeIntent = extractDFLIntent('o segundo sem milho e põe bacon nele');
assert.ok(poeIntent.excludedTerms.includes('milho'), 'milho must remain excluded');
assert.ok(!poeIntent.excludedTerms.includes('poe'), 'poe MUST NOT become an exclusion');
assert.ok(!poeIntent.excludedTerms.includes('bacon'), 'bacon after poe MUST NOT become an exclusion');

const catalog = [
  { id: 'lanche-1', name: 'X-Dog', category: 'artesanais', price: 18, description: 'Pão, salsicha, milho, bacon', removableIngredients: [{ id: 'salsicha', label: 'Salsicha' }, { id: 'milho', label: 'Milho' }, { id: 'bacon', label: 'Bacon' }], disponivel: true },
  { id: 'lanche-2', name: 'X-Uai', category: 'artesanais', price: 19, description: 'Pão, salsicha, milho, queijo', removableIngredients: [{ id: 'salsicha', label: 'Salsicha' }, { id: 'milho', label: 'Milho' }, { id: 'queijo', label: 'Queijo' }], disponivel: true },
  { id: 'coca-200ml', name: 'Coca-Cola 200ml', category: 'bebidas', price: 4, description: 'Mini garrafa 200ml', disponivel: true },
  { id: 'coca-zero-1l', name: 'Coca-Cola Zero 1L', category: 'bebidas', price: 10, description: 'Garrafa 1 litro zero açúcar', disponivel: true },
  {
    id: 'combo-casal',
    name: 'Combo Casal',
    category: 'combos',
    price: 34.99,
    bundleItems: [
      { productId: 'lanche-1', quantity: 1 },
      { productId: 'lanche-2', quantity: 1 },
      { productId: 'coca-zero-1l', quantity: 1 },
    ],
    disponivel: true,
  },
];

// F01: Competing Coca-Cola 200ml vs Coca-Cola Zero 1L — explicit variant, volume & collective quantity MUST win
const m1 = findBaoMentions(catalog, 'uma Coca Zero de 1 litro pra acompanhar');
assert.equal(m1.length, 1, 'should match single drink mention');
assert.deepEqual(m1[0].candidates.map((p) => p.id), ['coca-zero-1l'], 'must select Coca-Cola Zero 1L, never 200ml');
assert.equal(m1[0].quantity, 1, 'quantity 1 preserved');

const m2 = findBaoMentions(catalog, 'duas Coca Zero 1L');
assert.equal(m2.length, 1, 'should match collective drink mention');
assert.deepEqual(m2[0].candidates.map((p) => p.id), ['coca-zero-1l'], 'collective request must select Coca-Cola Zero 1L');
assert.equal(m2[0].quantity, 2, 'quantity 2 preserved');

// F01: Exact Muse R29.1 paraphrase with preamble ":" + trailing "nele" + preservation clause
const basePlan = { lines: [{ productId: 'combo-casal', quantity: 1, without: [] }], mode: 'delivery', budget: null, people: 2 };
const r1 = readBaoPlanTurn(basePlan, 'Na verdade deixa assim: o primeiro lanche sem salsicha; o segundo sem milho e põe bacon nele, e mantém a Coca Zero de 1 litro', catalog);
assert.equal(r1.intent, 'correction');
assert.deepEqual(r1.changed, ['items']);
assert.equal(r1.unhandled, undefined, 'unexpected unhandled: ' + JSON.stringify(r1.unhandled));
const l1 = r1.plan.lines[0];
assert.ok(l1.unitScopes.some((s) => s.unit === 1 && s.term === 'salsicha'), 'unit 1 removes salsicha');
assert.ok(l1.unitScopes.some((s) => s.unit === 2 && s.term === 'milho'), 'unit 2 removes milho');
assert.ok(!l1.unitScopes.some((s) => s.term === 'poe' || s.term === 'bacon'), 'neither poe nor bacon may be excluded');
assert.ok((l1.extra || []).some((e) => e.startsWith('Lanche 2:') && e.includes('+bacon')), 'bacon added to unit 2');
assert.ok(!l1.without.includes('coca') && !l1.without.includes('zero'), 'Coca Zero 1L never excluded');

// F01: Ambiguous "tira o milho dele" on 2-sandwich combo MUST request clarification instead of applying
const rAmb = readBaoPlanTurn(basePlan, 'tira o milho dele', catalog);
assert.deepEqual(rAmb.changed, [], 'ambiguous removal must not mutate plan');
assert.ok(rAmb.plan.pendingUnit && rAmb.plan.pendingUnit.action === 'remove', 'ambiguous removal must emit pendingUnit for structured clarification');

// F01: readBaoCustomize must not resolve generic pronoun "dele"/"nele" silently when multiple products are shown
const customAmb = readBaoCustomize('tira o milho dele', { lines: [], mode: null, budget: null, people: null }, [catalog[0], catalog[1]], () => []);
assert.equal(customAmb, null, 'readBaoCustomize must return null for ambiguous pronoun with multiple shown products');

// F03: clearCampaignOrigin lifecycle with mocked localStorage
const store = new Map();
global.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
const { writeCampaignOrigin, readCampaignOrigin, clearCampaignOrigin } = loadTs('src/lib/commercialLinks.ts');
writeCampaignOrigin('5uai', 1000);
assert.equal(readCampaignOrigin(2000), '5uai', 'campaign origin stored after /p/5uai visit');
clearCampaignOrigin();
assert.equal(readCampaignOrigin(2000), null, 'campaign origin MUST be cleared after order completion so manual orders stay clean');

console.log('R29.2 SITE BEHAVIORAL PASS');
