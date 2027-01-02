/** F7: Cliente e Admin mostram o mesmo pedido? Só emulador. Uso: node equivalencia.cjs <porta> (dentro do lab.sh). */
const path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '../..');
const { chromium, devices } = require('playwright');
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'; process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
const lib = ROOT + '/node_modules/firebase-admin/lib/';
const { initializeApp } = require(lib + 'app'); const { getFirestore, Timestamp } = require(lib + 'firestore'); const { getAuth } = require(lib + 'auth');
const app = initializeApp({ projectId: 'da-familia-lanches' }); const db = getFirestore(app);
const ts = require(ROOT + '/node_modules/typescript');
const load = (f) => { const m = { exports: {} }; new Function('module', 'exports', 'require', ts.transpileModule(fs.readFileSync(path.join(ROOT, f), 'utf8'), { compilerOptions: { module: 1, target: 9 } }).outputText)(m, m.exports, require); return m.exports; };
const API = 'AIzaSyATQBcbYuzKpKlSwNlbpRiAM1XyHqhGeak';
const signIn = async (email) => fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'teste-local-123', returnSecureToken: true }) }).then((r) => r.json());
const user = async (email) => { await getAuth(app).createUser({ email, password: 'teste-local-123', emailVerified: true, displayName: 'Teste' }).catch(() => {}); return (await getAuth(app).getUserByEmail(email)).uid; };

(async () => {
  const base = 'http://localhost:' + process.argv[2];
  const clientEmail = 'cliente.lab@exemplo.invalid';
  const uid = await user(clientEmail); await user('alefejohsefe@gmail.com');
  for (const d of (await db.collection('Pedidos').get()).docs) await d.ref.delete();
  // Os mesmos pedidos sintéticos da homologação, na conta de teste.
  for (const doc of load('src/lib/hmlSeed/policy.ts').buildOrders(Date.now(), uid)) {
    const { at, ...data } = doc.data; const t = Timestamp.fromMillis(at);
    await db.doc(doc.path).set({ ...data, data: t, createdAt: t });
  }
  await db.doc('settings/loja').set({ mode: 'force_open' }, { merge: true });
  const browser = await chromium.launch();
  const session = async (email, url) => {
    const r = await signIn(email); const context = await browser.newContext({ ...devices['Pixel 7'], reducedMotion: 'reduce' }); const page = await context.newPage();
    page.on('pageerror', (e) => console.log('LAB erro de página', e.message.slice(0, 140)));
    await page.goto(base + url, { waitUntil: 'load' });
    await page.evaluate(async ({ r, API }) => { await new Promise((res, rej) => { const q = indexedDB.open('firebaseLocalStorageDb', 1); q.onupgradeneeded = () => q.result.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' }); q.onsuccess = () => { const t = q.result.transaction('firebaseLocalStorage', 'readwrite'); t.objectStore('firebaseLocalStorage').put({ fbase_key: `firebase:authUser:${API}:[DEFAULT]`, value: { uid: r.localId, email: r.email, emailVerified: true, isAnonymous: false, providerData: [], apiKey: API, appName: '[DEFAULT]', stsTokenManager: { refreshToken: r.refreshToken, accessToken: r.idToken, expirationTime: Date.now() + 3500000 }, createdAt: String(Date.now()), lastLoginAt: String(Date.now()) } }); t.oncomplete = res; t.onerror = rej; }; }); }, { r, API });
    await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(6000);
    return { context, page };
  };
  const flat = (s) => s.replace(/\s+/g, ' ').trim();
  const openOrders = async (page) => {
    const ok = page.getByRole('button', { name: 'Entendi' }); if (await ok.count()) await ok.first().click().catch(() => {});
    // A janela pode voltar aberta sozinha depois de recarregar.
    if (!(await page.locator('[data-order-id]').count())) await page.getByRole('button', { name: /meus pedidos|acompanhar/i }).first().evaluate((el) => el.click()).catch(() => console.log('  (botão Meus pedidos ausente)'));
    await page.waitForSelector('[data-order-id]', { timeout: 15000 }).catch(async () => console.log('  (sem cartões; janela:', flat(await page.locator('[role=dialog]').last().innerText().catch(() => 'nenhuma')).slice(0, 220), ')'));
  };
  const clientCard = async (page, id) => { const card = page.locator(`[data-order-id="${id}"]`).first(); return (await card.count()) ? flat(await card.innerText()).slice(0, 260) : '(não aparece)'; };
  const stage = async (page, name) => { await page.locator('button[data-stage-active]').filter({ hasText: name }).first().evaluate((el) => el.click()); await page.waitForTimeout(3000); };
  const adminText = async (page) => flat(await page.locator('main').first().innerText());
  const report = async (label, c, a) => {
    const doc = (await db.doc('Pedidos/HML-1001').get()).data();
    console.log(`\n## ${label}\n  banco   : ${doc.status} · R$ ${doc.total.toFixed(2)} · aceito=${Boolean(doc.acceptedAt)}`);
    console.log('  cliente :', await clientCard(c.page, 'HML-1001'));
    const text = await adminText(a.page); const i = text.indexOf('1001');
    console.log('  admin   :', i < 0 ? '(cartão não está na tela)' : text.slice(Math.max(0, i - 40), i + 220));
    console.log('  contagem:', (text.match(/(Recebidos|Cozinha|Expedição|Histórico)\s*\d+/g) || []).join(' | '));
  };
  let client = await session(clientEmail, '/'), admin = await session('alefejohsefe@gmail.com', '/admin');
  await openOrders(client.page);
  await report('1. pedido sintético recém-criado', client, admin);
  await db.doc('Pedidos/HML-1001').update({ status: 'Em Produção', acceptedAt: Timestamp.now() });
  await client.page.waitForTimeout(4000); await report('2. em preparo, sem recarregar', client, admin);
  await db.doc('Pedidos/HML-1001').update({ itens: [{ name: 'Uai', quantity: 2, price: 24.99 }, { name: 'Coca-Cola 1L', quantity: 1, price: 9 }], subtotal: 58.98, taxaEntrega: 6.99, total: 65.97 });
  await client.page.waitForTimeout(4000); await report('3. valor revisado para 65,97, sem recarregar', client, admin);
  await client.page.reload(); await admin.page.reload(); await client.page.waitForTimeout(6000); await openOrders(client.page); await report('4. depois de recarregar', client, admin);
  await client.context.close(); await admin.context.close();
  client = await session(clientEmail, '/'); admin = await session('alefejohsefe@gmail.com', '/admin'); await openOrders(client.page);
  await report('5. sessões novas', client, admin);
  // Cache do aparelho do cliente: o banco muda com o cliente desligado da rede e a tela não pode dar o antigo como atual.
  await client.context.setOffline(true);
  await db.doc('Pedidos/HML-1001').update({ status: 'Pronto' });
  await client.page.waitForTimeout(3000); await stage(admin.page, 'Expedição'); await report('6. cliente sem rede, banco já mudou', client, admin);
  console.log('  aviso   :', (flat(await client.page.locator('[role=dialog]').last().innerText()).match(/[^.]*(atualiz|confirm|conex|sem rede)[^.]*\./i) || ['(sem aviso)'])[0].slice(0, 200));
  await client.context.setOffline(false); await client.page.waitForTimeout(8000); await report('7. rede de volta', client, admin);
  await db.doc('Pedidos/HML-1001').update({ status: 'Finalizado' });
  await client.page.reload(); await admin.page.reload(); await client.page.waitForTimeout(6000); await openOrders(client.page);
  await client.page.locator('[role=dialog] button').filter({ hasText: /^Histórico/ }).first().evaluate((el) => el.click()); await client.page.waitForTimeout(2500);
  await stage(admin.page, 'Histórico'); await report('8. finalizado, nos dois históricos', client, admin);
  // Consulta do histórico fora do ar: o painel não pode afirmar que não há nada.
  await admin.context.close(); admin = await session('alefejohsefe@gmail.com', '/');
  await admin.context.route('**/api/admin/orders**', (route) => route.fulfill({ status: 500, body: '{}' }));
  await admin.page.goto(base + '/admin'); await admin.page.waitForTimeout(8000);
  console.log('\n## 9. consulta do histórico fora do ar\n  contagem:', ((await adminText(admin.page)).match(/(Recebidos|Cozinha|Expedição|Histórico)\s*(\d+|—)/g) || []).join(' | '));
  await stage(admin.page, 'Histórico'); console.log('  tela    :', ((await adminText(admin.page)).match(/(Histórico não carregado|Nenhum pedido carregado|Não foi possível carregar o histórico)/g) || ['(sem aviso)']).join(' | '));
  await browser.close();
})().catch((e) => { console.log('LAB falhou', e.message.slice(0, 400)); process.exit(1); });
