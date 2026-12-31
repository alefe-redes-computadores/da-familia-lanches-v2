'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.join(__dirname, '..');

function loadTs(rel, stubs = {}) {
  const full = path.join(root, rel);
  const src = fs.readFileSync(full, 'utf8');
  const out = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const mod = { exports: {} };
  const req = (id) => {
    if (Object.prototype.hasOwnProperty.call(stubs, id)) return stubs[id];
    if (id.startsWith('@/') || id.startsWith('.')) {
      const target = id.startsWith('@/')
        ? path.join(root, 'src', id.slice(2))
        : path.resolve(path.dirname(full), id);
      for (const ext of ['', '.ts', '.tsx', '/index.ts']) {
        if (fs.existsSync(target + ext) && fs.statSync(target + ext).isFile()) {
          return loadTs(path.relative(root, target + ext), stubs);
        }
      }
    }
    return require(id);
  };
  new Function('require', 'module', 'exports', out)(req, mod, mod.exports);
  return mod.exports;
}

// R29-B01: ambiguous multi-sandwich combo exclusion must NOT auto-apply to all matching units.
const { quoteBaoPlan } = loadTs('src/lib/baoPlan.ts');
const s1 = { id: 's1', name: 'X-Uai', category: 'lanches', price: 15, disponivel: true, removableIngredients: [{ id: 'presunto', label: 'Presunto' }, { id: 'queijo', label: 'Queijo' }] };
const s2 = { id: 's2', name: 'X-Trem', category: 'lanches', price: 18, disponivel: true, removableIngredients: [{ id: 'presunto', label: 'Presunto' }, { id: 'queijo', label: 'Queijo' }] };
const combo = { id: 'c1', name: 'Combo Duplo', category: 'combos', price: 30, disponivel: true, bundleItems: [{ productId: 's1', quantity: 1 }, { productId: 's2', quantity: 1 }] };

const ambiguous = quoteBaoPlan({ lines: [{ productId: 'c1', quantity: 1, without: ['presunto'] }], mode: null, budget: null, people: null }, [s1, s2, combo]);
assert.equal(ambiguous.rows[0].needsChoice, true, 'R29-B01: ambiguous multi-unit exclusion must require individual choice');
assert.ok(ambiguous.rows[0].unconfirmed.includes('presunto'), 'R29-B01: ambiguous exclusion must stay unconfirmed');
assert.equal(ambiguous.rows[0].unitKeys, undefined, 'R29-B01: must not auto-apply exclusion to all matching units');

const explicit = quoteBaoPlan({ lines: [{ productId: 'c1', quantity: 1, without: ['presunto'], unitKeys: ['1:presunto'] }], mode: null, budget: null, people: null }, [s1, s2, combo]);
assert.deepEqual(explicit.rows[0].unitKeys, ['1:presunto'], 'R29-B01: explicit unitKeys must apply only to selected unit');
assert.equal(explicit.rows[0].needsChoice, false, 'R29-B01: explicit unit selection must not force redundant choice');

// R29-B02: readBaoCustomize must preserve drink and other lines in multi-line plans.
const { readBaoCustomize } = loadTs('src/lib/baoSuggestions.ts');
const drink = { id: 'd1', name: 'Coca Zero Lata', category: 'bebidas', price: 6, disponivel: true };
const sandwich = { id: 's3', name: 'X-Bacon', description: 'pao carne queijo presunto tomate', category: 'lanches', price: 20, disponivel: true, removableIngredients: [{ id: 'tomate', label: 'Tomate' }] };
const multiPlan = { lines: [{ productId: 's3', quantity: 1, without: [] }, { productId: 'd1', quantity: 1, without: [] }], mode: null, budget: null, people: null };
const edited = readBaoCustomize('tira o tomate nele', multiPlan, [sandwich, drink], () => []);
assert.ok(edited, 'R29-B02: readBaoCustomize must match unambiguous sandwich in multi-line plan');
assert.equal(edited.lines.length, 2, 'R29-B02: drink line must be preserved when customizing sandwich');
assert.equal(edited.lines[1].productId, 'd1', 'R29-B02: drink identity must remain intact');
assert.ok(edited.lines[0].without.includes('tomate'), 'R29-B02: sandwich removal must be recorded');

// R29-B03: compound exclusions in parseBaoFollowUp.
const { parseBaoFollowUp } = loadTs('src/lib/baoFollowUp.ts');
const compound = parseBaoFollowUp('sem presunto e queijo nele');
assert.ok(compound && compound.type === 'without', 'R29-B03: compound exclusion must match follow-up');
assert.deepEqual(compound.terms, ['presunto', 'queijo'], 'R29-B03: both ingredients must be extracted');
const compound2 = parseBaoFollowUp('tira a cebola e o tomate dele');
assert.deepEqual(compound2.terms, ['cebola', 'tomate'], 'R29-B03: articles must be stripped cleanly');

// R29-B04: drink qualifier "zero" must not contaminate sandwich terms/memory.
const { EMPTY_BAO_CONTEXT, mergeBaoTurnWithKind } = loadTs('src/lib/baoConversation.ts');
const turn = mergeBaoTurnWithKind(EMPTY_BAO_CONTEXT, 'quero um lanche e uma coca zero', () => true);
assert.ok(!turn.ctx.terms.includes('zero'), `R29-B04: "zero" must not leak into sandwich terms (got ${JSON.stringify(turn.ctx.terms)})`);
assert.ok(!turn.ctx.terms.includes('coca'), 'R29-B04: brand drink must not leak into sandwich terms');

// R29-C02: AdminOrderRevision must render contentsLine and kitchenLines.
const revUi = fs.readFileSync(path.join(root, 'src/components/layout/AdminOrderRevision.tsx'), 'utf8');
assert.match(revUi, /contentsLine\(item\)/, 'R29-C02: editor must render contentsLine for combo components');
assert.match(revUi, /kitchenLines\(item\)/, 'R29-C02: editor must render kitchenLines for per-unit customizations');

console.log('R29 SITE TERMINAL PASS: B01 individual exclusions, B02 multi-line preservation, B03 compound follow-up, B04 no spurious zero, C02 editor combo composition.');
