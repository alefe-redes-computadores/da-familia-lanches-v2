#!/usr/bin/env node
// Jornadas reais (emulador + app compilado + navegador). Cobre as reincidências do parecer Muse 2fb029f,
// as rotas sem teste, geometria de tela (Q02) e orçamento de peso (Q07). Só dados sintéticos, só local.
// Uso: node scripts/test-site-jornadas-emulador.cjs <porta>   (dentro de `firebase emulators:exec`)
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const ROOT = path.resolve(__dirname, "..");
const { chromium, devices } = require(process.env.DFL_PLAYWRIGHT || "playwright");
const { initializeApp } = require(`${ROOT}/node_modules/firebase-admin/lib/app`);
const { getFirestore, Timestamp } = require(`${ROOT}/node_modules/firebase-admin/lib/firestore`);
const { getAuth } = require(`${ROOT}/node_modules/firebase-admin/lib/auth`);

const port = process.argv[2] || "3111", base = `http://127.0.0.1:${port}`;
assert.ok(process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST, "só roda contra emuladores");
const app = initializeApp({ projectId: "da-familia-lanches" }, "jornadas");
const db = getFirestore(app);
const EVIDENCE = process.env.DFL_JOURNEY_EVIDENCE || path.join(ROOT, "platform-browser-evidence", "jornadas");
fs.mkdirSync(EVIDENCE, { recursive: true });

const results = [];
async function scenario(name, run) {
  try { await run(); results.push({ name, ok: true }); console.log("OK   ", name); }
  catch (error) { results.push({ name, ok: false }); console.log("FALHA", name, "—", String(error.message).split("\n")[0].slice(0, 300)); }
}

async function signIn(email) {
  try { await getAuth(app).createUser({ email, emailVerified: true, password: "teste-local-123" }); } catch { /* já existe */ }
  const response = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=local`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "teste-local-123", returnSecureToken: true }),
  });
  return (await response.json()).idToken;
}
async function call(method, route, { token, body } = {}) {
  const response = await fetch(base + route, {
    method, redirect: "manual",
    headers: { ...(body ? { "content-type": "application/json" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  let json = null; try { json = JSON.parse(text); } catch { /* não é JSON */ }
  return { status: response.status, json, text };
}

async function seed() {
  const day = 86400000, now = Date.now();
  await db.doc("settings/commercial").set({ freeDeliveryEnabled: true, globalMinimum: 60, neighborhoodMinimum: 30, freeNeighborhoods: ["Centro Teste"] });
  await db.doc("TaxasDeEntrega/bairros/lista/tabela").set({ data: [{ nome: "Centro Teste", taxa: 0 }, { nome: "Jardim Fictício", taxa: 5 }] });
  await db.doc("Cupons/HML10").set({ ativo: true, tipo: "percent", valor: 10, minOrder: 40 });
  await db.doc("Cupons/HMLFUTURO").set({ ativo: true, tipo: "percent", valor: 10, inicio: Timestamp.fromMillis(now + 300 * day) });
  const order = (id, extra) => db.doc(`Pedidos/${id}`).set({
    sourceSystem: "dfl_site", userId: "cliente-ficticio", userName: "Cliente Fictício", tipoEntrega: "delivery",
    endereco: "Rua Fictícia, 100 - Jardim Fictício", itens: [{ name: "Uai", quantity: 1, price: 24.99 }], total: 29.99,
    metodoPagamento: "pix", status: "Pendente", data: Timestamp.now(), createdAt: Timestamp.now(), ...extra,
  });
  await order("JORNADA-SEM-MOMENTO", {});
}

/** Rotas sem teste próprio: sem credencial nenhuma entrega dado nem quebra. `expected` é o contrato observado. */
const ANONYMOUS = JSON.parse(fs.readFileSync(`${ROOT}/scripts/data/anonymous-route-contract.json`, "utf8"));

(async () => {
  await seed();
  const adminEmail = /email:'([^']+)'/.exec(fs.readFileSync(`${ROOT}/tools/admin-local/seed.cjs`, "utf8"))[1];
  const admin = await signIn(adminEmail), stranger = await signIn("cliente-ficticio@example.invalid");

  await scenario("rotas: sem credencial respondem pelo contrato, sem erro interno", async () => {
    const wrong = [];
    for (const [key, expected] of Object.entries(ANONYMOUS.routes)) {
      const [method, route] = key.split(" ");
      const got = await call(method, route, method === "POST" ? { body: {} } : {});
      if (got.status !== expected || got.status === 500) wrong.push(`${key}: ${got.status} (esperado ${expected})`);
    }
    assert.deepEqual(wrong, []);
  });
  await scenario("rotas do Admin: conta comum não entra", async () => {
    const open = [];
    for (const key of Object.keys(ANONYMOUS.routes).filter((entry) => entry.includes(" /api/admin/"))) {
      const [method, route] = key.split(" ");
      const got = await call(method, route, { token: stranger, ...(method === "POST" ? { body: {} } : {}) });
      if (got.status < 400 || got.status === 500) open.push(`${key}: ${got.status}`);
    }
    assert.deepEqual(open, []);
  });

  await scenario("cupom futuro é recusado pelo servidor e o vigente vale", async () => {
    const lines = [{ productId: "p", category: "lanches", unitPrice: 59.99, quantity: 1 }];
    const future = await call("POST", "/api/coupons/quote", { body: { code: "HMLFUTURO", lines } });
    assert.equal(future.json?.ok, false); assert.match(future.json?.message ?? "", /não começou/);
    const valid = await call("POST", "/api/coupons/quote", { body: { code: "HML10", lines } });
    assert.equal(valid.json?.ok, true);
  });

  await scenario("Pix sem momento: aceite exige conferência e nunca marca pago", async () => {
    const first = await call("POST", "/api/admin/orders/accept", { token: admin, body: { orderId: "JORNADA-SEM-MOMENTO" } });
    assert.equal(first.status, 409); assert.match(first.json.gaps.join(), /sem momento/);
    const second = await call("POST", "/api/admin/orders/accept", { token: admin, body: { orderId: "JORNADA-SEM-MOMENTO", confirmed: true } });
    assert.equal(second.status, 200, second.text);
    const saved = (await db.doc("Pedidos/JORNADA-SEM-MOMENTO").get()).data();
    assert.ok(saved.acceptedAt && !saved.isPaid && saved.paymentStatus !== "paid" && !saved.pixMoment, "nada financeiro foi inventado");
  });

  const browser = await chromium.launch();
  const weigh = async (route, width = 412) => {
    const context = await browser.newContext({ ...devices["Pixel 7"], viewport: { width, height: 800 }, serviceWorkers: "block" });
    const page = await context.newPage();
    const errors = []; page.on("pageerror", (error) => errors.push(error.message));
    let bytes = 0;
    page.on("response", async (response) => {
      if (response.url().startsWith(base) && /\.js(\?|$)/.test(response.url())) bytes += (await response.body().catch(() => Buffer.alloc(0))).length;
    });
    await page.goto(base + route, { waitUntil: "load" }); await page.waitForTimeout(3500);
    return { context, page, errors, bytes: () => bytes };
  };
  const geometry = (page) => page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    clipped: [...document.querySelectorAll("header strong, header b, button, h1, h2, h3")].filter((element) => {
      const style = getComputedStyle(element), box = element.getBoundingClientRect();
      return box.width > 0 && style.textOverflow === "ellipsis" && element.scrollWidth > element.clientWidth + 1;
    }).map((element) => element.textContent.trim().slice(0, 40)),
  }));

  for (const width of [320, 360, 412]) {
    await scenario(`visual: vitrine e privacidade sem rolagem lateral nem título cortado em ${width}px`, async () => {
      for (const route of ["/", "/privacidade"]) {
        const view = await weigh(route, width);
        const got = await geometry(view.page);
        await view.page.screenshot({ path: path.join(EVIDENCE, `${route === "/" ? "vitrine" : "privacidade"}-${width}.png`) });
        assert.deepEqual(view.errors, [], "erro de tela"); assert.ok(got.overflow <= 0, `rolagem lateral ${got.overflow}px em ${route}`);
        assert.deepEqual(got.clipped, [], `cortado em ${route}`);
        await view.context.close();
      }
    });
  }

  await scenario("desempenho: peso de JavaScript da vitrine e do Admin dentro do orçamento", async () => {
    const budget = JSON.parse(fs.readFileSync(`${ROOT}/scripts/data/performance-budget.json`, "utf8"));
    const measured = {};
    for (const [route, limit] of Object.entries(budget.javascriptBytes)) {
      const view = await weigh(route); measured[route] = view.bytes(); await view.context.close();
      console.log("     peso", route, measured[route], "limite", limit);
      assert.ok(measured[route] > 0 && measured[route] <= limit, `${route}: ${measured[route]} bytes, limite ${limit}`);
    }
  });

  await scenario("checkout e Bão no navegador: frete honesto, sacola com cupom e perguntas duplas", async () => {
    const view = await weigh("/"), page = view.page;
    await page.getByRole("button", { name: "Ver e personalizar Combo Família Uai" }).first().click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: /Adicionar/ }).last().click(); await page.waitForTimeout(1200);
    await page.getByText(/^(Carrinho|Sacola)$/).last().click(); await page.waitForTimeout(1500);
    await page.getByRole("button", { name: /Finalizar|Continuar|Fechar pedido|Ir para/ }).last().click(); await page.waitForTimeout(2000);
    const dialog = () => page.locator("[role=dialog]").last();
    const district = async (name) => { await page.getByLabel(/^Bairro/).first().fill(name); await page.getByLabel(/^Bairro/).first().blur(); await page.waitForTimeout(2000); return dialog().innerText(); };
    assert.match(await district("Jardim Fic"), /Total estimado/i, "bairro fora da tabela não fecha o total");
    const listed = await district("Jardim Fictício");
    assert.match(listed, /Total · entrega R\$\s*5,00/); assert.doesNotMatch(listed, /Total estimado/);
    await page.screenshot({ path: path.join(EVIDENCE, "checkout.png") });
    await page.getByRole("button", { name: /Fechar/ }).last().click(); await page.waitForTimeout(800);
    for (let i = 0; i < 3 && await page.locator("[role=dialog]").count(); i++) { await page.keyboard.press("Escape"); await page.waitForTimeout(600); }
    await page.evaluate(() => window.dispatchEvent(new Event("dfl:assist-open"))); await page.waitForTimeout(2500);
    const ask = async (question) => {
      const box = page.locator("#dfl-assist-ingredients"); await box.fill(question); await box.press("Enter"); await page.waitForTimeout(4500);
      const text = await dialog().innerText(); return text.slice(text.lastIndexOf(question.slice(0, 20)));
    };
    const bag = await ask("quanto fica minha sacola?");
    assert.match(bag, /Sua sacola: R\$\s*59,99/); assert.doesNotMatch(bag, /não achei/i);
    await ask("quanto é o frete pro Centro Teste e vocês aceitam cartão?"); await page.waitForTimeout(3000);
    const both = await dialog().innerText();
    assert.match(both, /sem taxa para Centro Teste/i, "o bairro citado é respondido"); assert.match(both, /cartão/i);
    await page.screenshot({ path: path.join(EVIDENCE, "bao.png") });
    assert.deepEqual(view.errors, [], "erro de tela");
    await view.context.close();
  });

  await browser.close();
  const failed = results.filter((result) => !result.ok);
  console.log(`Jornadas: ${results.length - failed.length} de ${results.length} passaram`);
  process.exit(failed.length ? 1 : 0);
})().catch((error) => { console.error(error); process.exit(1); });
