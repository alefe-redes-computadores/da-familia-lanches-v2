const { spawn, execSync } = require('child_process'); const http = require('http'); const fs = require('fs'); const assert = require('assert/strict'), path = require('path');
// Bancada de consumo e de invalidação do cache (ver LEIA-ME.md). C: pasta com as versões já compiladas; R: repositório.
const C = path.resolve(process.env.LAB_ROOT || '.'), R = path.resolve(__dirname, '../../..');
const BUILDS = (process.env.LAB_BUILDS || 'main,hotfix').split(',');
// Conta de serviço descartável, gerada a cada execução: só conversa com o emulador local.
const { privateKey } = require('crypto').generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
for (const key of ['FIREBASE_SERVICE_ACCOUNT_JSON']) process.env[key] = JSON.stringify({ type: 'service_account', project_id: 'demo-cpu', client_email: 'lab@demo-cpu.iam.gserviceaccount.com', private_key: privateKey });
for (const key of ['FIRESTORE_EMULATOR_HOST', 'FIREBASE_AUTH_EMULATOR_HOST']) if (!process.env[key]) throw new Error('rode dentro de "firebase emulators:exec": falta ' + key);
const admin = require(R + '/node_modules/firebase-admin/lib/app'); const fsdb = require(R + '/node_modules/firebase-admin/lib/firestore'); const au = require(R + '/node_modules/firebase-admin/lib/auth');
admin.initializeApp({ projectId: 'demo-cpu' }); const db = fsdb.getFirestore(), auth = au.getAuth();
const PORT = 3222, BASE = 'http://127.0.0.1:' + PORT;
const edge = new Map(); const purges = [];
let purgeBroken = false;
function purge(tags) { purges.push(tags); if (purgeBroken) return; for (const [k, v] of edge) if (v.tags.some((t) => tags.includes(t))) edge.delete(k); }
const purgeServer = http.createServer((q, s) => { purge(new URL(q.url, 'http://x').searchParams.get('tag').split(',')); s.end('ok'); });
function raw(path, { method = 'GET', headers = {}, body } = {}) { return new Promise((ok, no) => { const q = http.request({ host: '127.0.0.1', port: PORT, path, method, headers }, (s) => { const parts = []; s.on('data', (d) => parts.push(d)); s.on('end', () => ok({ status: s.statusCode, headers: s.headers, body: Buffer.concat(parts).toString() })); }); q.on('error', no); if (body) q.write(body); q.end(); }); }
let origin = 0, hits = 0;
async function viaEdge(t, path, opts) {
  const get = !opts || !opts.method || opts.method === 'GET';
  const e = get && edge.get(path);
  if (e && t < e.until) { hits++; return e.res; }
  origin++; const res = await raw(path, opts);
  const m = /max-age=(\d+)/.exec(res.headers['vercel-cdn-cache-control'] || '');
  if (get && res.status === 200 && m) edge.set(path, { until: t + Number(m[1]), tags: String(res.headers['vercel-cache-tag'] || '').split(','), res });
  return res;
}
function tree(pid) { const all = execSync('ps -eo pid=,ppid=').toString().trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number)); const out = [pid]; for (let i = 0; i < out.length; i++) for (const [p, pp] of all) if (pp === out[i]) out.push(p); return out; }
const cpuMs = (pid) => tree(pid).reduce((sum, p) => { try { const f = fs.readFileSync(`/proc/${p}/stat`, 'utf8').split(') ')[1].split(' '); return sum + (Number(f[11]) + Number(f[12])) * 10; } catch { return sum; } }, 0);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let running;
async function start(build) {
  let busy = false; try { await raw('/api/health'); busy = true; } catch {} if (busy) throw new Error('porta ocupada por outro servidor');
  const child = running = spawn('node', ['--require', __dirname + '/preload.cjs', R + '/node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], { cwd: C + '/' + build, env: { ...process.env, LAB_PURGE_URL: 'http://127.0.0.1:3333/' }, stdio: ['ignore', fs.openSync(`${C}/next-${build}.log`, 'a'), fs.openSync(`${C}/next-${build}.log`, 'a')] });
  for (let i = 0; i < 100; i++) { try { await raw('/api/health'); return child; } catch { await wait(100); } }
  throw new Error('não subiu');
}
async function stop(child) { const pids = tree(child.pid); for (const p of pids.reverse()) { try { process.kill(p); } catch {} } await wait(800); }
async function seed() {
  const batch = db.batch();
  for (let i = 1; i <= 60; i++) { const cat = i <= 36 ? 'lanches' : i <= 48 ? 'bebidas' : 'combos'; batch.set(db.doc('CatalogoProdutos/p' + i), { name: (cat === 'combos' ? 'Combo Teste ' : cat === 'bebidas' ? 'Bebida Teste ' : 'Lanche Teste ') + i, description: 'Item fictício de laboratório com descrição de tamanho realista para medir o custo de montagem das páginas.', price: 10 + (i % 20), category: cat, image: '/img/combo1.webp', disponivel: true, sortOrder: i, detailsItems: ['pão', 'carne', 'queijo', 'alface'] }); }
  for (let i = 1; i <= 12; i++) batch.set(db.doc('CatalogoAdicionais/a' + i), { name: 'Adicional ' + i, price: 2 + i, disponivel: true });
  batch.set(db.doc('settings/loja'), { mode: 'test_open', testAllowedEmails: ['cliente@lab.test'] });
  await batch.commit();
}
async function workload(build, visitsPerHour) {
  await db.doc('public_materialized/catalog_v1').delete(); edge.clear();
  const t0 = Date.now(); const child = await start(build);
  const bootCpu = cpuMs(child.pid);
  const sitemap = (await raw('/sitemap.xml')).body; const product = new URL([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).find((u) => new URL(u).pathname.split('/').length === 3)).pathname;
  const worker = { method: 'POST', headers: { authorization: 'Bearer lab-worker-secret' } };
  for (const p of ['/', product, '/api/public/catalog', '/api/public/visual-campaigns']) await raw(p);
  await raw('/api/integration/worker', worker); await wait(1500);
  const events = []; const gap = 3600 / visitsPerHour;
  for (let i = 0; i < visitsPerHour; i++) { const t = i * gap + 1; events.push([t, '/'], [t + 1, '/api/public/catalog'], [t + 1, '/api/public/visual-campaigns']); if (i % 3 === 0) events.push([t + 20, product], [t + 21, '/api/public/catalog']); }
  for (let t = 0; t < 3600; t += 300) events.push([t + 7, '/'], build === 'after' ? [t + 7, '/api/public/catalog?monitor=' + t] : [t + 7, '/api/public/catalog']);
  for (let t = 0; t < 3600; t += 900) events.push([t + 11, '/api/integration/worker', worker]);
  for (let t = 0; t < 3600; t += 600) events.push([t + 13, '/sitemap.xml']);
  events.sort((a, b) => a[0] - b[0]);
  origin = 0; hits = 0; const before = cpuMs(child.pid); const byRoute = {};
  for (const [t, path, opts] of events) { const h = hits; const r = await viaEdge(t, path, opts); assert.ok(r.status < 400, `${path} ${r.status}`); const k = path === product ? '/produto' : path.split('?monitor=')[0] + (path.includes('?monitor=') ? ' (monitor)' : ''); byRoute[k] ??= { pedidos: 0, funcao: 0 }; byRoute[k].pedidos++; if (hits === h) byRoute[k].funcao++; }
  await wait(1500); const cpu = cpuMs(child.pid) - before;
  await stop(child);
  return { build, visitsPerHour, requests: events.length, origin, hits, cpuMs: cpu, bootCpuMs: bootCpu, byRoute };
}
// Custo por rota, sem borda: onde o processamento é gasto (e arranque a frio).
async function perRoute(build) {
  const child = await start(build); const sitemap = (await raw('/sitemap.xml')).body; const product = new URL([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).find((u) => new URL(u).pathname.split('/').length === 3)).pathname;
  const out = {};
  for (const [name, path, opts] of [['inicial /', '/'], ['produto', product], ['api cardápio', '/api/public/catalog'], ['api campanhas', '/api/public/visual-campaigns'], ['sitemap', '/sitemap.xml'], ['worker integração', '/api/integration/worker', { method: 'POST', headers: { authorization: 'Bearer lab-worker-secret' } }], ['worker mensageria (sem credencial)', '/api/integration/messaging/worker', { method: 'POST' }], ['saúde da comunicação', '/api/public/communication-health']]) {
    for (let i = 0; i < 5; i++) await raw(path, opts); await wait(500);
    const n = 60, a = cpuMs(child.pid); for (let i = 0; i < n; i++) await raw(path, opts); await wait(500); out[name] = Math.round((cpuMs(child.pid) - a) / n * 10) / 10;
  }
  await stop(child); return out;
}

async function token(email) {
  try { await auth.createUser({ email, password: 'lab-senha-123', emailVerified: true }); } catch {}
  const r = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'lab-senha-123', returnSecureToken: true }) });
  return (await r.json()).idToken;
}
async function routing(build) {
  const child = await start(build); const out = {};
  for (const [name, path, host] of [['vitrine', '/'], ['acompanhar', '/acompanhar'], ['painel', '/admin'], ['endereço admin', '/', 'admin.dafamilialanches.com.br'], ['produto endereço admin', '/combos/combo-teste-49', 'admin.dafamilialanches.com.br'], ['campanha', '/p/nao-existe'], ['api pedidos', '/api/health']]) {
    const r = await raw(path, { headers: host ? { host } : {} });
    out[name] = { s: r.status, robots: r.headers['x-robots-tag'] || null, csp: /default-src 'none'/.test(r.headers['content-security-policy'] || ''), frame: r.headers['x-frame-options'] || null, referrer: r.headers['referrer-policy'] || null, titulo: (/<title>([^<]*)/.exec(r.body) || [])[1] || null, borda: r.headers['vercel-cdn-cache-control'] || null };
  }
  await stop(child); return out;
}

async function certify(build) {
  await db.doc('public_materialized/catalog_v1').delete(); edge.clear(); purges.length = 0;
  await db.doc('settings/loja').set({ mode: 'test_open', testAllowedEmails: ['cliente@lab.test'] });
  for (const [id, price] of [['p1', 11], ['p2', 12]]) await db.doc('CatalogoProdutos/' + id).set({ price, disponivel: true }, { merge: true });
  const child = await start(build); const ok = (m) => console.log(build, '|', m);
  const catalog = async (t) => JSON.parse((await viaEdge(t, '/api/public/catalog')).body);
  const item = (c, list, id) => c[list].find((p) => p.id === id)?.data;
  const admin_ = await token('contato@dafamilialanches.com.br'), customer = await token('cliente@lab.test');
  const json = { authorization: 'Bearer ' + admin_, 'content-type': 'application/json' };
  const save = async (action, id, data) => { const r = await raw('/api/admin/catalog', { method: 'POST', headers: json, body: JSON.stringify({ action, id, data }) }); assert.equal(r.status, 200, r.body); };
  let n = Date.now() % 100000;
  const order = async (id, value, addons = []) => { const r = await raw('/api/orders', { method: 'POST', headers: { authorization: 'Bearer ' + customer, 'content-type': 'application/json' }, body: JSON.stringify({ subtotal: value, order: { itens: [{ id, quantity: 1, selectedAddons: addons, observation: '' }], clientRequestId: 'lab-pedido-ficticio-' + build + (n++), tipoEntrega: 'pickup', metodoPagamento: 'dinheiro', subtotal: value, total: value, taxaEntrega: 0, desconto: 0, userName: 'Cliente Lab', userPhone: '37999990000', customerSnapshot: { name: 'Cliente Lab', phone: '37999990000' }, telefone: '37999990000' } }) }); return r.status < 300 ? 'ACEITO' : (JSON.parse(r.body).error || r.body.slice(0, 60)); };
  const p1 = (await db.doc('CatalogoProdutos/p1').get()).data(), p2 = (await db.doc('CatalogoProdutos/p2').get()).data();
  await catalog(0); hits = 0; await catalog(5); assert.equal(hits, 1); ok('cardápio repetido sai da borda');
  const productPath = '/lanches/' + new URL([...(await raw('/sitemap.xml')).body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).find((u) => new URL(u).pathname.split('/').length === 3)).pathname.split('/')[2];
  await save('saveProduct', 'p1', { ...p1, price: 37.45 });
  assert.equal(item(await catalog(6), 'products', 'p1').price, 37.45); ok('PREÇO novo aparece na hora depois de salvar no painel');
  assert.equal(await order('p1', 11), 'PRICE_CHANGED'); assert.equal(await order('p1', 37.45), 'ACEITO'); ok('CHECKOUT recusa preço antigo e aceita o atual');
  await save('toggleProduct', 'p2', { ...p2, disponivel: false });
  assert.equal(item(await catalog(8), 'products', 'p2').disponivel, false); assert.equal(await order('p2', 12), 'PRODUCT_UNAVAILABLE'); ok('PAUSA aparece na hora e o checkout recusa o item');
  await save('toggleProduct', 'p2', { ...p2, disponivel: true });
  assert.equal(item(await catalog(9), 'products', 'p2').disponivel, true); ok('REATIVAÇÃO aparece na hora');
  await save('saveAddon', 'a1', { name: 'Adicional 1', price: 9.9, disponivel: true });
  assert.equal(item(await catalog(10), 'addons', 'a1').price, 9.9);
  await save('toggleAddon', 'a1', { name: 'Adicional 1', price: 9.9, disponivel: false });
  assert.equal(item(await catalog(11), 'addons', 'a1').disponivel, false);
  assert.equal(await order('p1', 47.35, [{ id: 'a1', quantity: 1 }]), 'ADDON_UNAVAILABLE'); ok('ADICIONAL: preço e pausa na hora; checkout recusa adicional pausado');
  const before = JSON.parse((await raw('/api/admin/visual-campaigns', { headers: json })).body);
  const items = before.items.map((c, i) => i ? c : { ...c, name: 'Campanha de laboratorio' });
  await viaEdge(12, '/api/public/visual-campaigns'); hits = 0; await viaEdge(13, '/api/public/visual-campaigns'); assert.equal(hits, 1);
  const posted = await raw('/api/admin/visual-campaigns', { method: 'POST', headers: json, body: JSON.stringify({ items, expectedRevision: before.revision }) }); assert.equal(posted.status, 200, posted.body);
  hits = 0; const campaigns = (await viaEdge(14, '/api/public/visual-campaigns')).body; assert.equal(hits, 0); assert.ok(campaigns.includes('Campanha de laboratorio'), 'campanha antiga'); ok('CAMPANHA salva aparece na hora');
  await db.collection('CatalogoProdutos').doc('p3').set({ name: 'Renomeado direto no banco' }, { merge: true });
  assert.equal((await raw('/api/admin/publicar-cardapio', { method: 'POST' })).status, 401);
  assert.equal((await raw('/api/admin/publicar-cardapio', { method: 'POST', headers: { authorization: 'Bearer ' + customer } })).status, 401);
  await catalog(15); const pub = await raw('/api/admin/publicar-cardapio', { method: 'POST', headers: json }); assert.equal(pub.status, 200, pub.body);
  assert.equal(item(await catalog(16), 'products', 'p3').name, 'Renomeado direto no banco'); ok('GRAVAÇÃO direta + aviso ao servidor: atualiza na hora; cliente comum não consegue chamar');
  edge.clear(); await catalog(100);
  purgeBroken = true; await save('saveProduct', 'p1', { ...p1, price: 50 }); purgeBroken = false;
  assert.equal(item(await catalog(399), 'products', 'p1').price, 37.45); assert.equal(await order('p1', 37.45), 'PRICE_CHANGED'); assert.equal(item(await catalog(401), 'products', 'p1').price, 50); ok('SE A PURGA FALHAR: tela atrasa no máximo 5 min; o checkout já recusa o preço velho');
  await db.doc('settings/loja').set({ mode: 'force_closed' });
  const closed = await order('p1', 50); assert.notEqual(closed, 'ACEITO'); ok('LOJA fechada: checkout recusa na hora (' + closed + ')');
  await stop(child);
}
async function cold() {
  await db.doc('public_materialized/catalog_v1').delete().catch(() => {});
  const build = process.env.LAB_BUILDS || 'main';
  for (const path of ['/api/public/catalog', '/api/public/catalog', '/']) {
    const first = [], warm = [];
    for (let i = 0; i < 4; i++) {
      const child = await start(build); // servidor recém-iniciado: representa instância fria
      const t0 = 0; await raw(path); await new Promise((r) => setTimeout(r, 1500)); const t1 = cpuMs(child.pid);
      for (let k = 0; k < 10; k++) await raw(path);
      await new Promise((r) => setTimeout(r, 500)); const t2 = cpuMs(child.pid);
      first.push(Math.round(t1 - 0)); warm.push(Math.round((t2 - t1) / 10));
      await stop(child);
    }
    console.log(JSON.stringify({ build, path, cpuMsInicioMaisPrimeira: first, cpuMsQuente: warm }));
  }
}
(async () => {
  await new Promise((r) => purgeServer.listen(3333, r)); await seed();
  if (process.env.LAB_MODE === 'fn') { for (const b of BUILDS) await certify(b); purgeServer.close(); process.exit(0); }
  const results = [];
  for (let rep = 0; rep < 3; rep++) for (const v of [30, 360]) for (const build of BUILDS) results.push(await workload(build, v));
  const med = (a) => a.sort((x, y) => x - y)[1];
  for (const v of [30, 360]) for (const build of BUILDS) { const r = results.filter((x) => x.build === build && x.visitsPerHour === v); console.log(JSON.stringify({ build, visitsPerHour: v, pedidos: r[0].requests, execucoes: r[0].origin, daBorda: r[0].hits, cpuMs: med(r.map((x) => x.cpuMs)), repeticoes: r.map((x) => x.cpuMs) })); }
  purgeServer.close(); process.exit(0);
})().catch(async (e) => { console.error(e); if (running) await stop(running); process.exit(1); });
