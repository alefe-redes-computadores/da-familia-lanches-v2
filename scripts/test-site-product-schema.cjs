/** schema.org/Product na pagina publica: so dados reais do catalogo, so com catalogo confirmado. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
let n = 0; const ok = (c, l) => { assert.ok(c, l); n++; }; const eq = (a, b, l) => { assert.deepEqual(a, b, l); n++; };
const cache = new Map();
function load(file) {
  const abs = path.resolve(file);
  if (cache.has(abs)) return cache.get(abs).exports;
  const out = ts.transpileModule(fs.readFileSync(abs, 'utf8'), { fileName: abs, compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
  const mod = { exports: {} }; cache.set(abs, mod);
  const req = (id) => id.startsWith('@/') ? load('src/' + id.slice(2) + '.ts') : id.startsWith('.') ? load(path.join(path.dirname(abs), id) + '.ts') : require(id);
  new Function('module', 'exports', 'require', out)(mod, mod.exports, req);
  return mod.exports;
}
const { productSchema } = load('src/lib/publicProductSchema.ts');
const base = { id: 'uai', name: 'Uai', description: 'Pão e hambúrguer.', price: 24.9, image: 'https://media.dafamilialanches.com.br/catalog/uai.webp', category: 'lanches', disponivel: true };
const s = productSchema(base);
eq(s['@type'], 'Product', 'tipo Product');
eq(s.name, 'Uai', 'nome do catalogo');
eq(s.description, 'Pão e hambúrguer.', 'descricao do catalogo');
eq(s.offers.price, '24.90', 'preco com duas casas');
eq(s.offers.priceCurrency, 'BRL', 'moeda');
eq(s.offers.availability, 'https://schema.org/InStock', 'disponivel');
eq(s.image, ['https://media.dafamilialanches.com.br/catalog/uai.webp'], 'imagem absoluta mantida');
ok(/^https:\/\/dafamilialanches\.com\.br\//.test(s.offers.url), 'url canonica absoluta');
ok(!('aggregateRating' in s) && !('review' in s), 'sem avaliacoes inventadas');
eq(productSchema({ ...base, image: '/img/uai.webp' }).image, ['https://dafamilialanches.com.br/img/uai.webp'], 'imagem relativa vira absoluta');
eq(productSchema(base, 'https://media.dafamilialanches.com.br/catalog/cdn.webp').image, ['https://media.dafamilialanches.com.br/catalog/cdn.webp'], 'imagem do CDN tem prioridade');
eq(productSchema({ ...base, image: 'https://raw.githubusercontent.com/x/uai.webp' }, null).image, ['https://raw.githubusercontent.com/x/uai.webp'], 'sem CDN usa a imagem do catalogo');
eq(productSchema({ ...base, disponivel: false }).offers.availability, 'https://schema.org/OutOfStock', 'pausado = fora de estoque');
eq(productSchema({ ...base, price: NaN }), null, 'preco invalido nao gera schema');
eq(productSchema({ ...base, name: '' }), null, 'sem nome nao gera schema');
const route = fs.readFileSync('src/app/[section]/[slug]/page.tsx', 'utf8');
ok(route.includes('schema = product && verified ? productSchema(product, image) : null'), 'rota so emite com catalogo confirmado');
ok(route.includes('application/ld+json') && route.includes('jsonLd(schema)'), 'rota escapa o JSON-LD');
console.log(`PRODUCT_SCHEMA_PASS: ${n} verificacoes`);
