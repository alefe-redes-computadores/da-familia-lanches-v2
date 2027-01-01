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
  await order("JORNADA-PERGUNTAR", { metodoPagamento: "card", endereco: "", userPhone: "34900000000" });
  await order("JORNADA-ANTECIPADO", { pixMoment: "antecipado", status: "Pronto", userName: "Cliente Antecipado" });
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

  await scenario("Pix sem escolha: aceite segue sem pergunta e nada financeiro é inventado", async () => {
    const got = await call("POST", "/api/admin/orders/accept", { token: admin, body: { orderId: "JORNADA-SEM-MOMENTO" } });
    assert.equal(got.status, 200, got.text);
    const saved = (await db.doc("Pedidos/JORNADA-SEM-MOMENTO").get()).data();
    assert.ok(saved.acceptedAt && !saved.isPaid && saved.paymentStatus !== "paid" && !saved.pixMoment);
  });

  await scenario("Admin autorizado: diagnósticos respondem e não expõem telefone", async () => {
    await db.doc("integration_notification_intents/jornada-intent").set({ status: "failed", order_id: "JORNADA-SEM-MOMENTO", phone: "5534999999999", customer_phone: "5534999999999", last_error: "timeout 5534999999999", created_at: new Date().toISOString() });
    for (const route of ["/api/admin/messaging", "/api/admin/operation-health", "/api/admin/dfl360-operations", "/api/admin/dfl360-certification", "/api/admin/messaging-ready-audit?orderId=JORNADA-SEM-MOMENTO"]) {
      const got = await call("GET", route, { token: admin });
      assert.equal(got.status, 200, `${route}: ${got.status} ${got.text.slice(0, 120)}`);
      assert.doesNotMatch(got.text, /34999999999/, `${route} expõe telefone`);
    }
  });

  await scenario("envios reais desligados: reenvio e recuperação recusam até o administrador", async () => {
    const retry = await call("POST", "/api/admin/messaging/retry", { token: admin, body: { action: "retry", id: "jornada-intent" } });
    assert.equal(retry.json?.error, "MANUAL_RETRY_OFF");
    const recovery = await call("POST", "/api/admin/orders/messaging-recovery", { token: admin, body: { action: "review", orderId: "JORNADA-SEM-MOMENTO" } });
    assert.equal(recovery.json?.code, "OFF");
    assert.equal((await call("GET", "/api/integration/outbox/drain")).json?.enabled, false);
  });

  await scenario("revisão de pedido sem confirmação do Entregas não altera o pedido", async () => {
    const before = (await db.doc("Pedidos/JORNADA-SEM-MOMENTO").get()).data();
    // Laboratório sem ligação configurada com o Entregas: a revisão fica indisponível e nada é gravado.
    for (const body of [{ capability: true }, { base: "x", attempt: "jornada-tentativa-0001", lines: [] }]) {
      const got = await call("POST", "/api/admin/orders/revise", { token: admin, body: { orderId: "JORNADA-SEM-MOMENTO", ...body } });
      assert.equal(got.json?.error, "REVISION_UNAVAILABLE", got.text);
    }
    const after = (await db.doc("Pedidos/JORNADA-SEM-MOMENTO").get()).data();
    assert.deepEqual([after.total, after.itens], [before.total, before.itens]);
  });

  await scenario("chave Pix copiada registra a cópia, nunca o pagamento, e só para o dono do pedido", async () => {
    const sha = (value) => require("node:crypto").createHash("sha256").update(value).digest("hex");
    const key = "chave-ficticia-jornada-0001", uid = `guest_${sha(key).slice(0, 24)}`, id = `site_${sha(`${uid}:${key}`).slice(0, 40)}`;
    await db.doc(`Pedidos/${id}`).set({ userId: uid, clientRequestId: key, customerMode: "guest", checkoutChannel: "site", sourceSystem: "dfl_site", metodoPagamento: "pix", total: 29.99, status: "Pendente" });
    const other = await call("POST", "/api/customer/pix-key-copied", { body: { orderId: id, trackingKey: "outra-chave-ficticia-0002" } });
    assert.equal(other.status, 404);
    const own = await call("POST", "/api/customer/pix-key-copied", { body: { orderId: id, trackingKey: key } });
    assert.equal(own.status, 200, own.text);
    const saved = (await db.doc(`Pedidos/${id}`).get()).data();
    assert.ok(saved.pixKeyCopiedAt && !saved.isPaid && saved.paymentStatus !== "paid" && saved.status === "Pendente");
    const told = await call("POST", "/api/customer/pix-key-copied", { body: { orderId: id, trackingKey: key, informed: true } });
    assert.equal(told.status, 200, told.text);
    const informed = (await db.doc(`Pedidos/${id}`).get()).data();
    assert.ok(informed.pixPaymentInformedAt && !informed.isPaid && informed.paymentStatus !== "paid" && !informed.pixConfirmationStatus, "avisar não é pagar");
    // Contrato com o Entregas: mesmo pedido, só o horário, uma vez.
    await call("POST", "/api/customer/pix-key-copied", { body: { orderId: id, trackingKey: key, informed: true } });
    const event = (await db.doc(`integration_outbox/pix-informed-v1-${sha(id)}`).get()).data();
    assert.equal(event.event_type, "order.pix_payment_informed");
    assert.equal(event.entity_id, id);
    assert.deepEqual(event.payload, { orderId: id, deliveryId: `site-order-v1__${id}`, informedAt: informed.pixPaymentInformedAt });
    assert.equal(event.occurred_at, informed.pixPaymentInformedAt);

    // Comprovante: só a loja registra; registrar não é receber.
    assert.equal((await call("POST", "/api/admin/orders/pix-proof", { body: { orderId: id } })).status, 401);
    assert.equal((await call("POST", "/api/admin/orders/pix-proof", { token: await signIn("cliente-ficticio@example.invalid"), body: { orderId: id } })).status, 403);
    const admin = await signIn(adminEmail);
    const proof = await call("POST", "/api/admin/orders/pix-proof", { token: admin, body: { orderId: id } });
    assert.equal(proof.status, 200, proof.text);
    const again = await call("POST", "/api/admin/orders/pix-proof", { token: admin, body: { orderId: id } });
    assert.equal(again.json.changed, false);
    const proved = (await db.doc(`Pedidos/${id}`).get()).data();
    assert.ok(proved.pixProofReceivedAt && proved.pixProofReceivedBy.uid && !proved.isPaid && !proved.pago && proved.paymentStatus !== "paid", "comprovante não é pagamento");
  });

  await scenario("sinal do Bão: aceita termo válido e recusa o que foge do formato", async () => {
    assert.equal((await call("POST", "/api/customer/bao-signal", { body: { kind: "search", term: "x-bacon" } })).status, 204);
    assert.equal((await call("POST", "/api/customer/bao-signal", { body: { kind: "outro", term: "x" } })).status, 400);
    assert.equal((await call("POST", "/api/customer/bao-signal", { body: { kind: "search", term: "a".repeat(400) } })).status, 413);
  });

  const browser = await chromium.launch();
  const weigh = async (route, width = 412) => {
    const context = await browser.newContext({ ...devices["Pixel 7"], viewport: { width, height: 800 }, serviceWorkers: "block" });
    const page = await context.newPage();
    const errors = []; page.on("pageerror", (error) => errors.push(error.message));
    let bytes = 0;
    page.on("response", async (response) => {
      if (response.url().startsWith(base) && /\.js(\?|$)/.test(response.url())) {
        // Somar depois do await: antes, respostas simultâneas se sobrescreviam.
        const size = (await response.body().catch(() => Buffer.alloc(0))).length; bytes += size;
      }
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

  // As duas ações do achado R19, medidas nas telas reais: mesma anatomia nos dois temas.
  const contextual = {};
  const anatomy = (locator) => locator.evaluate((element) => {
    const style = getComputedStyle(element), box = element.getBoundingClientRect();
    return { height: Math.round(box.height), radius: style.borderTopLeftRadius, border: style.borderTopWidth, font: style.fontSize, weight: style.fontWeight, icons: element.querySelectorAll("svg").length, background: style.backgroundColor };
  });

  // Admin no celular: parecer Muse reprovou densidade e marca cortada em 360px.
  const openAdmin = async (width) => {
    const view = await weigh("/", width), page = view.page;
    const key = /apiKey: "([^"]+)"/.exec(fs.readFileSync(`${ROOT}/src/lib/firebaseAuth.ts`, "utf8"))[1];
    const session = await (await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=local`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: adminEmail, password: "teste-local-123", returnSecureToken: true }),
    })).json();
    await page.evaluate(async ({ key, email, session }) => {
      const database = await new Promise((done, fail) => { const request = indexedDB.open("firebaseLocalStorageDb", 1); request.onupgradeneeded = () => request.result.createObjectStore("firebaseLocalStorage", { keyPath: "fbase_key" }); request.onsuccess = () => done(request.result); request.onerror = () => fail(request.error); });
      await new Promise((done, fail) => {
        const transaction = database.transaction("firebaseLocalStorage", "readwrite");
        transaction.objectStore("firebaseLocalStorage").put({ fbase_key: `firebase:authUser:${key}:[DEFAULT]`, value: { uid: session.localId, email, emailVerified: true, isAnonymous: false, providerData: [], stsTokenManager: { refreshToken: session.refreshToken, accessToken: session.idToken, expirationTime: Date.now() + 3600000 }, createdAt: String(Date.now()), lastLoginAt: String(Date.now()), apiKey: key, appName: "[DEFAULT]" } });
        transaction.oncomplete = done; transaction.onerror = () => fail(transaction.error);
      });
    }, { key, email: adminEmail, session });
    await page.goto(`${base}/admin`, { waitUntil: "load" }); await page.locator("main button").filter({ visible: true }).first().waitFor({ timeout: 30000 }); await page.waitForTimeout(5000);
    await page.screenshot({ path: path.join(EVIDENCE, `admin-aberto-${width}.png`) });
    assert.match(await page.locator("body").innerText(), /COMMAND/, "o painel não abriu");
    return view;
  };
  // Referências controladas de tela: mudam só por edição deliberada deste arquivo, nunca sozinhas.
  const reference = JSON.parse(fs.readFileSync(`${ROOT}/scripts/data/visual-reference.json`, "utf8"));
  const measure = (page, selectors) => page.evaluate((list) => Object.fromEntries(list.map(([name, selector]) => {
    const element = [...document.querySelectorAll(selector)].find((item) => item.getBoundingClientRect().width > 0);
    if (!element) return [name, null];
    const box = element.getBoundingClientRect(), style = getComputedStyle(element);
    return [name, { height: Math.round(box.height), font: Math.round(parseFloat(style.fontSize)) }];
  })), selectors);
  const compare = (screen, got) => {
    console.log("     medidas", screen, JSON.stringify(got));
    const wrong = [];
    for (const [name, expected] of Object.entries(reference.screens[screen].expected)) {
      const actual = got[name];
      if (!actual) wrong.push(`${name}: sumiu`);
      else if (Math.abs(actual.height - expected.height) > reference.tolerancePx || actual.font !== expected.font) wrong.push(`${name}: ${actual.height}px/${actual.font}px, referência ${expected.height}px/${expected.font}px`);
    }
    assert.deepEqual(wrong, [], screen);
  };

  await scenario("referência: medidas da vitrine a 360px", async () => {
    const view = await weigh("/", 360);
    compare("vitrine", await measure(view.page, reference.screens.vitrine.selectors));
    await view.context.close();
  });
  await scenario("Admin a 360px: sem rolagem lateral, sem texto cortado, marca inteira e medidas de referência", async () => {
    const view = await openAdmin(360), page = view.page;
    await page.screenshot({ path: path.join(EVIDENCE, "admin-pedidos-360.png") });
    // Com o alarme tocando, a configuração do aparelho não disputa o topo.
    if (await page.locator("[data-order-alarm]").count()) assert.equal(await page.locator('[aria-label="Configuração do DFL COMMAND"]:visible').count(), 0, "dois avisos no topo");
    assert.equal(await page.getByText("--/-- --:--").count(), 0, "data ausente impressa como traços");
    const got = await geometry(page);
    const cut = await page.evaluate(() => [...document.querySelectorAll("header *, main *")].filter((element) => {
      const style = getComputedStyle(element);
      return !element.children.length && element.textContent.trim() && element.getBoundingClientRect().width > 4 && style.overflow === "hidden" && element.scrollWidth > element.clientWidth + 2;
    }).map((element) => element.textContent.trim().slice(0, 40)));
    assert.ok(got.overflow <= 0, `rolagem lateral ${got.overflow}px`); assert.deepEqual(cut, [], "texto cortado"); assert.deepEqual(view.errors, []);
    compare("admin", await measure(page, reference.screens.admin.selectors));
    const ask = page.getByRole("button", { name: "Perguntar ao cliente" }).first();
    await ask.scrollIntoViewIfNeeded(); contextual.admin = await anatomy(ask);
    await page.screenshot({ path: path.join(EVIDENCE, "acao-contextual-admin.png") });
    const check = page.getByRole("button", { name: "Conferir Pix" }).first();
    await check.scrollIntoViewIfNeeded(); assert.equal((await anatomy(check)).icons, 2, "Conferir Pix é a ação contextual");
    await page.screenshot({ path: path.join(EVIDENCE, "admin-conferir-pix.png") });
    assert.equal(await page.getByText(/sem momento/).count(), 0, "escolher Pix não vira pendência");
    const held = page.getByRole("button", { name: "Preencha o que falta" }).first();
    assert.equal(await held.isDisabled(), true);
    assert.deepEqual(await held.evaluate((element) => { const style = getComputedStyle(element); return [style.backgroundImage, style.backgroundColor]; }), ["none", "rgb(35, 38, 43)"], "ação bloqueada parece disponível");
    // Uma ocorrência, um lugar: o antecipado sem confirmação aparece só no bloco do Pix.
    await page.getByRole("button", { name: /Expedição/ }).first().click(); await page.waitForTimeout(1200);
    const waiting = page.getByRole("button", { name: "Aguardando o Pix" }).first(); await waiting.scrollIntoViewIfNeeded();
    assert.equal(await waiting.isDisabled(), true, "antecipado sem confirmação não sai");
    assert.equal(await page.getByText("Pix antecipado · confirme para liberar").count(), 0, "o cartão fechado repetia o mesmo aviso");
    assert.equal(await page.getByText("Pix antecipado ainda não confirmado").count(), 0, "pendência repetida");
    assert.equal(await page.getByText("Aguardando o Pix para liberar", { exact: true }).count(), 0, "segundo aviso do mesmo Pix");
    await page.screenshot({ path: path.join(EVIDENCE, "admin-antecipado.png") });
    await view.context.close();
  });

  await scenario("página inicial com Pix pendente: um cartão do pedido, sem pesquisa nem convite disputando", async () => {
    const context = await browser.newContext({ ...devices["Pixel 7"], viewport: { width: 360, height: 780 } });
    const page = await context.newPage();
    await page.addInitScript(() => {
      localStorage.setItem("dfl:guest-orders:v1", JSON.stringify([{ id: "site_" + "a".repeat(40), status: "Em Produção", total: 38.99, metodoPagamento: "pix", pixMoment: "antecipado", pixConfirmed: false, trackingKey: "chave-ficticia-home-0001", createdAt: Date.now(), deliveryMode: "delivery", customerName: "Cliente Fictício", items: [{ name: "Uai", quantity: 1 }] }]));
      localStorage.setItem("dfl:customer-pwa-visits-v2", "4");
    });
    await page.goto(base + "/", { waitUntil: "load" });
    await page.getByText("Pix antecipado ainda não confirmado").first().waitFor();
    await page.waitForTimeout(3000);
    assert.equal(await page.getByText("Pix antecipado ainda não confirmado").count(), 1, "um aviso só");
    assert.equal(await page.getByRole("region", { name: "Pesquisa de experiência" }).count(), 0, "pesquisa disputando com a pendência");
    assert.equal(await page.getByText("Da Família sempre à mão").count(), 0, "convite disputando com a pendência");
    await page.screenshot({ path: path.join(EVIDENCE, "inicio-pix-pendente.png") });
    await context.close();
  });

  await scenario("desempenho: peso de JavaScript da vitrine e do Admin dentro do orçamento", async () => {
    const budget = JSON.parse(fs.readFileSync(`${ROOT}/scripts/data/performance-budget.json`, "utf8"));
    const measured = {};
    for (const [route, limit] of Object.entries(budget.javascriptBytes)) {
      // Parte do código baixa depois da abertura: espera fixa antes de somar.
      const view = await weigh(route); await view.page.waitForTimeout(12000);
      measured[route] = view.bytes(); await view.context.close();
      console.log("     peso", route, measured[route], "limite", limit);
      assert.ok(measured[route] > 0 && measured[route] <= limit, `${route}: ${measured[route]} bytes, limite ${limit}`);
    }
  });

  await scenario("checkout e Bão no navegador: frete honesto, sacola com cupom e perguntas duplas", async () => {
    // R293: com a loja aberta, a ação "Agendar" abre diretamente o seletor.
    // Medir "Ver horários disponíveis" exige o estado fechado, não o relógio do CI.
    // A fixture é isolada no emulador e restaurada antes das jornadas seguintes.
    const storeRef = db.doc("settings/loja"), originalStore = await storeRef.get();
    let view;
    try {
      await storeRef.set({ mode: "force_closed" }, { merge: true });
      view = await weigh("/");
      const page = view.page;
      await page.getByRole("button", { name: "Ver e personalizar Combo Família Uai" }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: /Adicionar/ }).last().click(); await page.waitForTimeout(1200);
      await page.getByText(/^(Carrinho|Sacola)$/).last().click(); await page.waitForTimeout(1500);
      await page.getByRole("button", { name: /Finalizar|Continuar|Fechar pedido|Ir para/ }).last().click(); await page.waitForTimeout(2000);
      const dialog = () => page.locator("[role=dialog]").last();
      await dialog().getByText("Loja fechada agora", { exact: true }).waitFor({ state: "visible" });
      const schedule = dialog().getByRole("button", { name: "Ver horários disponíveis", exact: true });
      await schedule.scrollIntoViewIfNeeded(); contextual.client = await anatomy(schedule);
      await page.screenshot({ path: path.join(EVIDENCE, "acao-contextual-cliente.png") });
      const district = async (name) => { await page.getByLabel(/^Bairro/).first().fill(name); await page.getByLabel(/^Bairro/).first().blur(); await page.waitForTimeout(2000); return dialog().innerText(); };
      assert.match(await district("Jardim Fic"), /Total estimado/i, "bairro fora da tabela não fecha o total");
      const listed = await district("Jardim Fictício");
      assert.match(listed, /Total · entrega R\$\s*5,00/); assert.doesNotMatch(listed, /Total estimado/);
      await page.screenshot({ path: path.join(EVIDENCE, "checkout.png") });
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
      // S19-R03: correções sucessivas na conversa real valem sobre o que foi dito antes.
      await ask("somos 3, até 60 conto");
      const raised = await ask("pode aumentar 10 reais");
      console.log("     bão corrigido", JSON.stringify(raised.slice(0, 260)));
      assert.match(raised, /R\$\s*70/, "o limite somado vale"); assert.doesNotMatch(raised, /R\$\s*10,00/, "variação virou limite");
      await page.screenshot({ path: path.join(EVIDENCE, "bao-correcoes.png") });
      // Parecer do Muse: correção composta numa frase só, sobre um grupo de quatro.
      await ask("somos 4 pessoas até 80 reais");
      await ask("correção 2 teto38 bebida sem queijo presunto");
      const summary = await dialog().innerText();
      const reply = summary.slice(summary.lastIndexOf("correção 2 teto38")).replace(/\s+/g, " ");
      assert.match(reply, /Casal|2 pessoas/, "resposta para duas pessoas: " + reply);
      assert.match(reply, /R\$\s*38,00/, "teto corrigido: " + reply);
      assert.doesNotMatch(reply, /4 pessoas|4 ×|R\$\s*80/, "contexto anterior substituído: " + reply);
      assert.doesNotMatch(await dialog().locator("details summary").filter({ hasText: "Sua compra" }).innerText(), /4 pessoas|80,00/, "a barra Sua compra acompanha a correção");
      await page.screenshot({ path: path.join(EVIDENCE, "bao-composta.png") });
      assert.deepEqual(view.errors, [], "erro de tela");
    } catch (error) {
      if (view) await view.page.screenshot({ path: path.join(EVIDENCE, "checkout-bao-falha.png") }).catch(() => {});
      throw error;
    } finally {
      try { if (view) await view.context.close(); }
      finally {
        if (originalStore.exists) await storeRef.set(originalStore.data());
        else await storeRef.delete();
      }
    }
  });

  await scenario("Pix no checkout e na confirmação: na retirada já vem marcado e antecipar é opcional", async () => {
    const view = await weigh("/"), page = view.page;
    await page.getByRole("button", { name: "Ver e personalizar Combo Família Uai" }).first().click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: /Adicionar/ }).last().click(); await page.waitForTimeout(1200);
    await page.getByText(/^(Carrinho|Sacola)$/).last().click(); await page.waitForTimeout(1500);
    await page.getByRole("button", { name: /Finalizar|Continuar|Fechar pedido|Ir para/ }).last().click(); await page.waitForTimeout(2000);
    // A forma de pagamento fica na segunda etapa; na retirada não há endereço para preencher.
    await page.getByRole("button", { name: /Retirada|Retirar/ }).first().click();
    await page.getByLabel(/nome/i).first().fill("Cliente Fictício"); await page.getByLabel(/WhatsApp|telefone|celular/i).first().fill("34900000000");
    const slots = page.getByRole("button", { name: "Ver horários disponíveis" });
    if (await slots.count()) { await slots.click(); await page.waitForTimeout(2500); await page.getByRole("button", { name: /\b\d{2}:\d{2}\b/ }).first().click(); await page.waitForTimeout(800); }
    await page.getByRole("button", { name: "Continuar" }).last().click(); await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(EVIDENCE, "checkout-etapa2.png") });
    await page.getByRole("button", { name: "Pix", exact: true }).click();
    const onDelivery = page.getByRole("button", { name: "Pagar na retirada" }); await onDelivery.scrollIntoViewIfNeeded();
    assert.equal(await onDelivery.getAttribute("aria-pressed"), "true", "pagar ao receber já vem marcado");
    assert.equal(await page.getByRole("button", { name: "Antecipar pagamento" }).getAttribute("aria-pressed"), "false");
    assert.equal(await page.getByRole("button", { name: "Confirmar pedido" }).isDisabled(), false, "escolher Pix não trava a compra");
    await page.getByText(/Pode ficar tranquilo/).scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(EVIDENCE, "checkout-pix.png") });
    // Pedido fictício no emulador: a confirmação diz "na retirada", oferece antecipar e não mostra a chave sem pedido.
    await page.getByRole("button", { name: "Confirmar pedido" }).click(); await page.waitForTimeout(5000);
    await page.screenshot({ path: path.join(EVIDENCE, "pedido-confirmado.png") });
    // R22-S04: a compra nova do combo grava o que vem nele, na ficha que a cozinha, a impressão e o Entregas leem.
    const bought = (await db.collection("Pedidos").get()).docs.map((d) => d.data()).flatMap((o) => (o.itens ?? []).filter((i) => /Combo Família Uai/.test(i.name)));
    assert.ok(bought.length > 0, "o pedido do combo foi gravado");
    for (const item of bought) {
      assert.ok(item.components?.length > 1, "o combo leva os componentes: " + JSON.stringify(item.components));
      assert.ok(item.components.every((c) => c.name && c.quantity > 0));
      assert.ok(item.components.some((c) => /bebida|refrigerante/i.test(c.category ?? "") || /kuat|coca|guaran|refri|suco/i.test(c.name)), "a bebida vai junto: " + item.components.map((c) => c.name).join(", "));
      assert.equal(item.compositionMissingCount ?? 0, 0, "nada ficou sem identificar");
    }
    await page.getByRole("button", { name: "Antecipar o Pix" }).first().waitFor();
    assert.equal(await page.getByRole("button", { name: /Copiar chave/ }).count(), 0, "a chave só aparece para quem pede para antecipar");
    await page.getByRole("button", { name: "Antecipar o Pix" }).first().click(); await page.getByRole("button", { name: /Copiar chave/ }).waitFor();
    await page.getByRole("button", { name: /Copiar chave/ }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(EVIDENCE, "pedido-antecipar.png") });
    // S19-R01/R02: avisar que pagou não tira o cliente do pedido, e o aviso sobrevive à recarga.
    const here = page.url();
    await page.getByRole("button", { name: "Já fiz o Pix" }).first().click(); await page.waitForTimeout(2500);
    assert.equal(page.url(), here, "avisar o Pix não muda de página");
    await page.getByRole("link", { name: "Enviar comprovante no WhatsApp" }).first().waitFor();
    assert.equal(await page.getByRole("button", { name: "Já fiz o Pix" }).count(), 0, "o aviso não é pedido de novo");
    assert.equal(await page.getByText("Pague pelo QR Code ao receber").count(), 0, "depois do aviso não manda pagar de novo");
    await page.screenshot({ path: path.join(EVIDENCE, "pix-avisado.png") });
    await page.getByRole("button", { name: "Acompanhar meu pedido" }).click(); await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(EVIDENCE, "meus-pedidos-pix.png") });
    await page.reload({ waitUntil: "load" }); await page.waitForTimeout(3000);
    assert.equal(await page.getByRole("button", { name: "Já fiz o Pix" }).count(), 0, "após recarregar, o aviso segue registrado");
    assert.deepEqual(view.errors, [], "erro de tela");
    await view.context.close();
  });

  await scenario("convidado: a página inicial avisa o agendado atrasado e acompanha a loja sem abrir Meus pedidos", async () => {
    const context = await browser.newContext({ ...devices["Pixel 7"], viewport: { width: 360, height: 780 } });
    const page = await context.newPage();
    let status = "Agendado";
    await page.route("**/api/customer/guest-order-status", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, status }) }));
    await page.addInitScript(() => {
      localStorage.setItem("dfl:guest-orders:v1", JSON.stringify([{ id: "site_" + "b".repeat(40), status: "Agendado", scheduledFor: new Date(Date.now() - 9 * 3600000).toISOString(), scheduledLabel: "hoje", total: 38.99, trackingKey: "chave-ficticia-home-0002", createdAt: Date.now() - 10 * 3600000, deliveryMode: "delivery", customerName: "Cliente Fictício", items: [{ name: "Uai", quantity: 1 }] }]));
      localStorage.setItem("dfl:customer-pwa-visits-v2", "4");
    });
    await page.goto(base + "/", { waitUntil: "load" });
    await page.getByText("Agendamento atrasado").first().waitFor();
    await page.screenshot({ path: path.join(EVIDENCE, "inicio-agendado-atrasado.png") });
    status = "Em Produção";
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await page.getByText("Em preparo").first().waitFor();
    assert.equal(await page.getByText("Agendamento atrasado").count(), 0);
    await context.close();
  });

  await scenario("ação contextual: mesma anatomia no Cliente e no Admin, cada um no seu tema", async () => {
    console.log("     contextual", JSON.stringify(contextual));
    assert.ok(contextual.admin && contextual.client, "as duas telas precisam ter sido medidas");
    assert.deepEqual(contextual.client, contextual.admin);
    assert.equal(contextual.client.icons, 2, "ícone e seta"); assert.ok(contextual.client.height >= 48);
  });
  await browser.close();
  const failed = results.filter((result) => !result.ok);
  console.log(`Jornadas: ${results.length - failed.length} de ${results.length} passaram`);
  process.exit(failed.length ? 1 : 0);
})().catch((error) => { console.error(error); process.exit(1); });
