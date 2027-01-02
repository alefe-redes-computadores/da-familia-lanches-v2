'use strict';
/**
 * R29.1 behavioral regressions: F01 (Bão positional add/remove + Coca Zero preservation),
 * F03 (campaignOrigin in Site order event payload).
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

const { readBaoPlanTurn } = loadTs('src/lib/baoPlan.ts');
const { buildOrderCreatedEvent } = loadTs('src/lib/integration/orderEvents.ts');

const catalog = [
  { id: 'lanche-1', name: 'X-Dog', category: 'artesanais', price: 18, description: 'Pão, salsicha, milho, batata palha, bacon', removableIngredients: [{ id: 'salsicha', label: 'Salsicha' }, { id: 'milho', label: 'Milho' }, { id: 'bacon', label: 'Bacon' }], disponivel: true },
  { id: 'lanche-2', name: 'X-Uai', category: 'artesanais', price: 19, description: 'Pão, hambúrguer, salsicha, milho, queijo', removableIngredients: [{ id: 'salsicha', label: 'Salsicha' }, { id: 'milho', label: 'Milho' }, { id: 'queijo', label: 'Queijo' }], disponivel: true },
  { id: 'coca-zero', name: 'Coca-Cola Zero 350ml', category: 'bebidas', price: 6, description: 'Lata 350ml zero açúcar', disponivel: true },
  {
    id: 'combo-duplo',
    name: 'Combo Duplo',
    category: 'Combos',
    price: 40.99,
    description: '2 lanches + Coca-Cola Zero',
    bundleItems: [
      { productId: 'lanche-1', quantity: 1 },
      { productId: 'lanche-2', quantity: 1 },
      { productId: 'coca-zero', quantity: 1 },
    ],
    disponivel: true,
  },
];

// F01: Exact Guardian × Muse phrase
const initialPlan = {
  lines: [{ productId: 'combo-duplo', quantity: 1, without: [] }],
  mode: 'delivery',
  budget: null,
  people: null,
};
const turn = readBaoPlanTurn(initialPlan, '1º sem salsicha, 2º sem milho e põe bacon, mantém Coca Zero.', catalog);
assert.equal(turn.intent, 'correction', 'must be recognized as correction');
assert.deepEqual(turn.changed, ['items'], 'must apply changes');
assert.equal(turn.unhandled, undefined, 'no unhandled clauses expected: ' + JSON.stringify(turn.unhandled));
const line = turn.plan.lines[0];
assert.equal(line.productId, 'combo-duplo', 'combo line preserved');
assert.equal(line.quantity, 1, 'combo quantity preserved');
assert.ok(line.unitScopes.some((s) => s.unit === 1 && s.term === 'salsicha'), 'unit 1 removes salsicha');
assert.ok(line.unitScopes.some((s) => s.unit === 2 && s.term === 'milho'), 'unit 2 removes milho');
assert.ok(!line.unitScopes.some((s) => s.term === 'bacon'), 'bacon MUST NOT be inverted to removal');
assert.ok((line.extra || []).some((e) => e.includes('Lanche 2') && e.includes('+bacon')), 'bacon added to unit 2');
assert.ok(!line.without.includes('coca') && !line.without.includes('zero'), 'Coca Zero MUST NOT be dropped or excluded');

// F01: Contradictory add+remove on same unit must remain unhandled instead of silently inverting
const conflictTurn = readBaoPlanTurn(
  { lines: [{ productId: 'combo-duplo', quantity: 1, without: ['bacon'], unitScopes: [{ term: 'bacon', unit: 1 }] }], mode: 'delivery', budget: null, people: null },
  '1º põe bacon',
  catalog,
);
assert.ok(conflictTurn.unhandled && conflictTurn.unhandled.length > 0, 'contradictory add/remove must be unhandled');

// F03: campaignOrigin propagated in Site -> Entregas order.created event payload
const created = buildOrderCreatedEvent({
  orderId: 'site_r29_campaign_01',
  order: {
    userId: 'u1',
    customerMode: 'guest',
    checkoutChannel: 'site',
    tipoEntrega: 'delivery',
    status: 'Pendente',
    subtotal: 49.99,
    taxaEntrega: 5,
    desconto: 0,
    total: 54.99,
    metodoPagamento: 'pix',
    pixMoment: 'entrega',
    campaignOrigin: '5uai',
    itens: [{ id: 'combo-duplo', name: 'Combo 5 Uai', quantity: 1, price: 49.99 }],
    customerSnapshot: { id: '', name: 'Cliente Teste', email: '', phone: '31999999999', phoneE164: '+5531999999999' },
    deliverySnapshot: { cep: '30000000', street: 'Rua Teste', number: '10', district: 'Centro', complement: '', reference: '' },
  },
  occurredAt: '2026-12-31T14:00:00.000Z',
});
assert.equal(created.payload.campaignOrigin, '5uai', 'campaignOrigin must be emitted to Entregas');

// F03: Admin OrderCard renders campaignOrigin
const orderCardSrc = fs.readFileSync(path.join(root, 'src/components/layout/OrderCard.tsx'), 'utf8');
assert.match(orderCardSrc, /Campanha \/p\/\$\{campaignOrigin\}/, 'OrderCard must render campaign origin');

// F02: useCheckoutSubmit fence digest includes deliveryFee & campaignOrigin
const submitSrc = fs.readFileSync(path.join(root, 'src/components/checkout/useCheckoutSubmit.ts'), 'utf8');
assert.match(submitSrc, /deliveryFee:\s*finalFee/, 'checkout digest must include deliveryFee');
assert.match(submitSrc, /campaignOrigin:\s*attemptCampaignOrigin/, 'checkout digest must include campaignOrigin');

console.log('R29.1 SITE BEHAVIORAL OK');
