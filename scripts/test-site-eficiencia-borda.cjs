'use strict';
// Eficiência computacional: o que é público e repetido sai da borda; mudança do Gestor apaga na hora;
// o checkout e o painel nunca passam por lá; o monitor continua enxergando a origem.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
globalThis.AsyncLocalStorage = require('node:async_hooks').AsyncLocalStorage;
const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
function load(file, mocks = {}) {
  const out = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const mod = new Module(file); mod.paths = Module._nodeModulePaths(root);
  const original = mod.require.bind(mod);
  mod.require = (id) => (id in mocks ? mocks[id] : original(id));
  mod._compile(out, path.join(root, file));
  return mod.exports;
}
const passed = [];
const check = (name, fn) => Promise.resolve().then(fn).then(() => { passed.push(name); });

(async () => {
  const purged = [];
  let failPurge = false;
  const edge = load('src/lib/server/edgeCache.ts', { 'server-only': {}, '@vercel/functions': { dangerouslyDeleteByTag: async (tag) => { if (failPurge) throw Error('fora do ar'); purged.push(tag); } } });
  const now = Date.parse('2026-12-28T12:00:00Z');
  const at = (minutes) => new Date(now - minutes * 60_000).toISOString();

  await check('validade do cardápio na borda nunca passa do que o aplicativo aceita', () => {
    assert.equal(edge.catalogEdgeSeconds(at(0), now), 300);
    assert.equal(edge.catalogEdgeSeconds(at(57), now), 120);
    assert.equal(edge.catalogEdgeSeconds(at(59), now), 0);
    assert.equal(edge.catalogEdgeSeconds(at(90), now), 0);
    assert.equal(edge.catalogEdgeSeconds('sem data', now), 0);
    assert.deepEqual(edge.edgeCacheHeaders('x', 0), {});
  });
  await check('falha na purga é informada, nunca escondida nem derruba a gravação', async () => {
    assert.equal(await edge.purgeEdge(edge.EDGE_TAGS.catalog), true);
    failPurge = true;
    const warn = console.warn; console.warn = () => {};
    assert.equal(await edge.purgeEdge(edge.EDGE_TAGS.catalog), false);
    console.warn = warn; failPurge = false;
    assert.deepEqual(purged, ['dfl-catalog']);
  });

  class NextResponse { static json(body, init = {}) { return { body, status: init.status || 200, headers: new Headers(init.headers) }; } }
  const trace = { startRouteTrace: () => ({ id: 't' }), finishRouteTrace() {}, errorCode: () => 'x' };
  const catalogRoute = (snapshot) => load('src/app/api/public/catalog/route.ts', {
    'next/server': { NextResponse }, '@/lib/server/edgeCache': edge, '@/lib/server/observability': trace,
    '@/lib/integration/server/publicCatalogSnapshot': { getPublicCatalogSnapshot: snapshot },
  });
  await check('cardápio: borda com etiqueta; navegador sem cópia; erro nunca guardado', async () => {
    const ok = await catalogRoute(async () => ({ products: [], addons: [], categories: [], generatedAt: new Date().toISOString() })).GET();
    assert.match(ok.headers.get('Vercel-CDN-Cache-Control'), /max-age=(300|2\d\d)$/);
    assert.equal(ok.headers.get('Vercel-Cache-Tag'), 'dfl-catalog');
    assert.match(ok.headers.get('Cache-Control'), /no-store/);
    const error = console.error; console.error = () => {};
    const down = await catalogRoute(async () => { throw Error('banco fora'); }).GET();
    console.error = error;
    assert.equal(down.status, 503);
    assert.equal(down.headers.get('Vercel-CDN-Cache-Control'), null);
  });
  await check('toda gravação administrativa do cardápio e das campanhas purga a borda', () => {
    const catalog = read('src/app/api/admin/catalog/route.ts');
    const writes = catalog.match(/await invalidate\(\)/g) || [];
    assert(writes.length >= 1);
    assert.match(catalog, /async function invalidate\(\)\{[\s\S]*?await purgeEdge\(EDGE_TAGS\.catalog\)/);
    assert.match(read('src/app/api/admin/visual-campaigns/route.ts'), /purgeEdge\(EDGE_TAGS\.campaigns\)/);
    assert.match(read('src/lib/integration/server/christmasLaunch.ts'), /purgeEdge\(EDGE_TAGS\.campaigns\)/);
  });
  await check('depois de mudança ou recusa do pedido o aplicativo pede direto à origem', () => {
    const client = read('src/lib/publicCatalogClient.ts');
    assert.match(client, /export function reloadPublicCatalog\(\)\{?[\s\S]{0,200}?load\(true, true\)/);
    assert.match(client, /\/api\/public\/catalog\?atual=/);
  });
  await check('checkout relê preço e disponibilidade do cadastro, dentro da transação', () => {
    const orders = read('src/app/api/orders/route.ts');
    assert.match(orders, /tx\.get\(adminDb\.collection\("CatalogoProdutos"\)/);
    assert.match(orders, /tx\.get\(adminDb\.collection\("CatalogoAdicionais"\)/);
    assert.doesNotMatch(orders, /getPublicCatalogSnapshot|api\/public\/catalog/);
  });

  const config = load('next.config.ts').default;
  const rules = (await config.headers()).filter((rule) => rule.headers.some((h) => h.key === 'Vercel-CDN-Cache-Control'));
  const { pathToRegexp } = require('next/dist/compiled/path-to-regexp');
  const matching = (url) => rules.filter((rule) => pathToRegexp(rule.source).test(url));
  await check('só páginas públicas vão para a borda, nunca no endereço administrativo', () => {
    for (const url of ['/', '/sitemap.xml', '/combos-artesanais/combo-casal', '/promocoes/oferta-um', '/lanches/x-tudo']) assert.equal(matching(url).length, 1, url);
    for (const url of ['/admin', '/admin/atualizacoes', '/acompanhar', '/api/orders', '/api/admin', '/p/abc', '/ir/whats', '/hml', '/atualizacoes', '/img/combo1.webp', '/checkout']) assert.equal(matching(url).length, 0, url);
    for (const rule of rules) assert.deepEqual(rule.missing, [{ type: 'host', value: 'admin.dafamilialanches.com.br' }]);
  });
  const { unstable_doesMiddlewareMatch: matches } = require('next/experimental/testing/server');
  const middleware = load('middleware.ts');
  await check('filtro de entrada só onde há trabalho', () => {
    const run = (url, host = 'dafamilialanches.com.br') => matches({ config: middleware.config, url, headers: { host } });
    for (const url of ['/acompanhar', '/acompanhar/api/status', '/admin', '/admin/atualizacoes']) assert.equal(run(url), true, url);
    for (const url of ['/', '/combos-artesanais/combo-casal', '/sitemap.xml', '/p/abc', '/privacidade']) assert.equal(run(url), false, url);
    for (const url of ['/', '/pedidos']) assert.equal(run(url, 'admin.dafamilialanches.com.br'), true, url);
  });
  await check('monitor de disponibilidade nunca lê cópia guardada', () => {
    assert.match(read('contingency/cloudflare-failover/worker.mjs'), /ORIGIN\+'\/api\/public\/catalog\?monitor='\+now/);
  });
  await check('quem grava direto no banco também apaga a cópia guardada', async () => {
    const route = read('src/app/api/admin/publicar-cardapio/route.ts');
    assert.match(route, /isAdminEmail\(admin\.email\)/);
    assert.match(route, /purgeEdge\(EDGE_TAGS\.catalog\)/);
    const writers = fs.readdirSync(path.join(root, 'src/components/admin')).filter((f) => f.endsWith('.tsx'));
    for (const file of writers) {
      const code = read('src/components/admin/' + file);
      const direct = /(setDoc|updateDoc|deleteDoc|writeBatch|runTransaction)\(/.test(code);
      const publicContent = /CATALOG_(PRODUCTS|ADDONS|CATEGORIES)_COLLECTION/.test(code);
      if (direct && publicContent) assert.match(code, /publicarMudancaNoSite\(\)/, file);
    }
  });
  await check('salvar no painel expira o cardápio na hora, sem servir a cópia antiga uma última vez', () => {
    assert.match(read('src/app/api/admin/catalog/route.ts'), /revalidateTag\("public-catalog",\{expire:0\}\)/);
  });
  console.log(`EFICIENCIA_BORDA_PASS: ${passed.length} verificações`);
})().catch((error) => { console.error(error); process.exit(1); });
