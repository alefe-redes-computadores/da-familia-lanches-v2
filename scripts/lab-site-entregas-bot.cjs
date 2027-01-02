/** Ensaio integrado Site × Entregas × BOT: código real dos três lados, dados fictícios, envio simulado.
 * Site e Entregas em bancos de memória separados; a fila do robô em PostgreSQL descartável (PGHOST=127.0.0.1).
 * Uso: node scripts/lab-site-entregas-bot.cjs <cópia do Entregas>. Nenhuma requisição externa.
 * Simulado: banco do Firestore, ações do operador (devolução e nova saída) e o provedor de WhatsApp. */
const fs = require("fs"), path = require("path"), assert = require("assert"), ts = require("typescript"), nodeCrypto = require("crypto");
const { execFile, execFileSync } = require("child_process");
if (process.env.PGHOST !== "127.0.0.1") throw Error("Somente banco descartável local (PGHOST=127.0.0.1).");
const peer = path.resolve(process.argv[2] || ""), DIR = "docs/integration/redelivery-bot";
assert.ok(fs.existsSync(path.join(peer, "lib/operation/redelivery-request.ts")), "cópia do Entregas ausente");
const PHONE = "5534900000000";

/* Firestore em memória: só o que o código exercitado usa. */
const clone = (v) => v === undefined ? v : structuredClone(v);
function firestore() {
  const docs = new Map();
  const snap = (p) => ({ id: p.split("/").pop(), ref: doc(p), exists: docs.has(p), data: () => clone(docs.get(p)), get: (f) => docs.get(p)?.[f], createTime: undefined, readTime: undefined });
  const write = (p, v, merge) => docs.set(p, merge ? { ...docs.get(p), ...clone(v) } : clone(v));
  const create = (p, v) => { if (docs.has(p)) throw Object.assign(Error("ALREADY_EXISTS"), { code: 6 }); write(p, v); };
  const update = (p, v) => { assert.ok(docs.has(p), "update sem documento " + p); const next = { ...docs.get(p) };
    for (const [k, value] of Object.entries(v)) { const parts = k.split("."); let at = next; for (const part of parts.slice(0, -1)) at = at[part] = { ...at[part] }; at[parts.at(-1)] = clone(value); } docs.set(p, next); };
  const doc = (p) => ({ path: p, id: p.split("/").pop(), get: async () => snap(p), set: async (v, o) => write(p, v, o?.merge), update: async (v) => update(p, v),
    create: async (v) => create(p, v), collection: (name) => collection(`${p}/${name}`) });
  const query = (name, filters, max) => ({
    where: (field, op, value) => query(name, [...filters, [field, op, value]], max), orderBy: () => query(name, filters, max),
    startAfter: () => query(name, filters, max), limit: (n) => query(name, filters, n), select: () => query(name, filters, max),
    get: async () => { const found = [...docs.keys()].filter((p) => p.startsWith(name + "/") && !p.slice(name.length + 1).includes("/"))
      .filter((p) => filters.every(([f, op, v]) => { const a = docs.get(p)[f]; return op === "==" ? a === v : op === "in" ? v.includes(a) : a !== undefined && (op === ">" ? a > v : op === ">=" ? a >= v : op === "<" ? a < v : a <= v); }))
      .slice(0, max).map(snap); return { docs: found, empty: !found.length, size: found.length }; },
  });
  const collection = (name) => ({ ...query(name, [], 10_000), doc: (id) => doc(`${name}/${id}`) });
  let queue = Promise.resolve();
  const db = { collection, runTransaction: (fn) => { const run = queue.then(async () => {
    const staged = [];
    const result = await fn({ get: async (r) => r.path ? snap(r.path) : r.get(), set: (r, v, o) => staged.push(() => write(r.path, v, o?.merge)),
      update: (r, v) => staged.push(() => update(r.path, v)), create: (r, v) => { if (docs.has(r.path)) throw Object.assign(Error("ALREADY_EXISTS"), { code: 6 }); staged.push(() => create(r.path, v)); } });
    staged.forEach((s) => s()); return result;
  }); queue = run.catch(() => {}); return run; } };
  return { db, docs, data: (p) => clone(docs.get(p)), patch: (p, v) => write(p, v, true), list: (name) => [...docs.entries()].filter(([p]) => p.startsWith(name + "/") && !p.slice(name.length + 1).includes("/")).map(([, v]) => clone(v)) };
}

/* Carrega os módulos reais de um repositório; `mocks` troca só as fronteiras. */
function loader(root, mocks, env, fetchImpl) {
  const cache = new Map();
  const resolve = (base) => [base + ".ts", base + ".tsx", path.join(base, "index.ts"), base].find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
  const load = (file) => {
    if (cache.has(file)) return cache.get(file).exports;
    const mod = { exports: {} }; cache.set(file, mod);
    const code = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    new Function("module", "exports", "require", "process", "fetch", "console", code)(mod, mod.exports, (id) => {
      if (id === "server-only") return {};
      for (const [pattern, value] of mocks) if (pattern.test(id)) return value;
      const base = id.startsWith("@/") ? path.join(root, fs.existsSync(path.join(root, "src")) ? "src" : "", id.slice(2)) : id.startsWith(".") ? path.join(path.dirname(file), id) : null;
      if (!base) return require(id);
      const found = resolve(base); assert.ok(found, `módulo não encontrado: ${id}`); return load(found);
    }, { env }, fetchImpl, { log() {}, warn() {}, error() {}, info() {} });
    return mod.exports;
  };
  return (relative) => load(path.join(root, relative));
}

const psql = (args, input) => execFileSync("psql", ["-X", "-q", "-v", "ON_ERROR_STOP=1", ...args], { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
const psqlA = (args, input) => new Promise((resolve, reject) => {
  const child = execFile("psql", ["-X", "-q", "-v", "ON_ERROR_STOP=1", ...args], { maxBuffer: 1 << 24 }, (error, out, err) => error ? reject(Error(err || error.message)) : resolve(out.trim()));
  child.stdin.end(input || "");
});
// Cliente mínimo no formato usado pelo robô, sobre o banco real (restrições e funções incluídas).
const lit = (v) => v === null || v === undefined ? "null" : typeof v === "number" || typeof v === "boolean" ? String(v)
  : "'" + String(typeof v === "object" ? JSON.stringify(v) : v).replace(/'/g, "''") + "'";
function table(name) {
  const q = { op: "select", where: [], cols: "*", tail: "" };
  const run = async (one) => {
    const where = q.where.length ? " where " + q.where.join(" and ") : "";
    let body;
    if (q.op === "insert") body = `insert into public.${name}(${Object.keys(q.values)}) values(${Object.values(q.values).map(lit)}) returning *`;
    else if (q.op === "update") body = `update public.${name} set ${Object.entries(q.values).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${lit(v)}`)}${where} returning *`;
    else body = `select * from public.${name}${where}${q.tail}`;
    try {
      const rows = JSON.parse(await psqlA(["-At"], `with t as (${body}) select coalesce(json_agg(t),'[]') from t;`));
      return { data: one ? rows[0] ?? null : rows, error: null };
    } catch (e) { return { data: null, error: { code: /duplicate key/.test(e.message) ? "23505" : "XX000", message: e.message } }; }
  };
  const api = {
    insert(values) { q.op = "insert"; q.values = values; return api; },
    update(values) { q.op = "update"; q.values = values; return api; },
    select() { return api; },
    eq(k, v) { q.where.push(`${k}=${lit(v)}`); return api; },
    lt(k, v) { q.where.push(`${k}<${lit(v)}`); return api; },
    lte(k, v) { q.where.push(`${k}<=${lit(v)}`); return api; },
    in(k, list) { q.where.push(`${k} in (${list.map(lit)})`); return api; },
    contains(k, v) { q.where.push(`${k} @> ${lit(v)}::jsonb`); return api; },
    order(k) { q.tail = ` order by ${k}` + q.tail; return api; },
    limit(n) { q.tail += ` limit ${n}`; return api; },
    single: () => run(true), maybeSingle: () => run(true),
    then: (ok, bad) => run(false).then(ok, bad),
  };
  return api;
}
const supabase = {
  from: table,
  async rpc(fn, args) {
    try {
      const out = await psqlA(["-At"], `select to_json(public.${fn}(${Object.entries(args).map(([k, v]) => `${k}=>${lit(v)}${k === "p_id" ? "::uuid" : ""}`)}));`);
      return { data: JSON.parse(out), error: null };
    } catch (e) { return { data: null, error: { message: e.message } }; }
  },
};

(async () => {
  psql([], `drop schema public cascade; create schema public;
    do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
    do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
    do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;
    create table public.dfl_messaging_outbox (
      id uuid primary key default gen_random_uuid(), source text not null check (source in ('site','entregas','manual','system')),
      source_event_id text not null, event_type text not null, order_id text, customer_phone text not null, customer_name text,
      payload jsonb not null default '{}', status text not null default 'pending' check (status in ('pending','processing','sent','failed','dead_letter')),
      attempts int not null default 0 check (attempts>=0), next_attempt_at timestamptz not null default now(), locked_at timestamptz, locked_by text,
      provider_message_id text, last_error text, sent_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
      unique (source, source_event_id));
    create table public.dfl_tracking_provider_attempts_v1(order_key_hmac text primary key,state text not null,requested_at timestamptz not null,updated_at timestamptz);`);
  for (const file of ["docs/integration/bot-sync-360/semantic-reservation.PROPOSAL.sql", `${DIR}/reserve-redelivery.PROPOSAL.sql`, "docs/integration/delivery-receipts/receipts.PROPOSAL.sql"]) psql(["-f", file]);

  const site = firestore(), shop = firestore(), sent = [];
  let providerMode = "ok", networkToShop = "ok";
  const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
  const botEnv = { SUPABASE_URL: "http://lab.invalid", SUPABASE_SERVICE_ROLE_KEY: "lab", DFL_MESSAGING_INGEST_TOKEN: "ingest-lab", DFL_MESSAGING_WORKER_TOKEN: "worker-lab",
    DFL_BOT_ROLLOUT_MODE: "general", DFL_BOT_GENERAL_RELEASE: "true", DFL_MESSAGING_ACTIVE: "true", DFL_BOT_REDELIVERY_ENABLED: "true",
    DFL_EVOLUTION_API_URL: "http://provider.invalid", DFL_EVOLUTION_INSTANCE: "lab", DFL_EVOLUTION_API_KEY: "lab" };
  const siteEnv = { DFL_SITE_TRACKING_REDELIVERY_ENABLED: "1", DFL_REDELIVERY_NOTICES: "1", DFL_MESSAGING_INGEST_URL: "http://lab.invalid/ingest", DFL_MESSAGING_INGEST_TOKEN: "ingest-lab",
    DFL_MESSAGING_R11_SITE_ENABLED: "true", DFL_MESSAGING_R11_KILL_SWITCH: "false", DFL_MESSAGING_R11_SCOPE: "consented_customers",
    DFL_MESSAGING_R11_ROLLOUT_APPROVED: "true", DFL_MESSAGING_R11_ACTIVATED_AT: "2026-12-01T00:00:00.000Z",
    DFL_MESSAGING_R11_APPROVED_EVENTS: ["order.redelivery_requested", "order.redelivery_fee_accepted", "delivery.redelivery_decided", "delivery.redelivery_fee_settled", "delivery.started", "delivery.next_stop", "delivery.completed"].join(",") };
  const shopEnv = { DFL_REDELIVERY_REQUEST_ENABLED: "1", DFL_DELIVERY_FAILED_EMIT: "1" };

  const supabaseMock = [[/supabase-js/, { createClient: () => supabase }]];
  let recipientCheck;
  function edge(file, env) {
    let handler;
    const code = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    new Function("module", "exports", "require", "Deno", "fetch", "console", code)({ exports: {} }, {}, (id) => supabaseMock[0][0].test(id) ? supabaseMock[0][1] : require(id),
      { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } }, botFetch, { log() {}, warn() {}, error() {} });
    return async (headers, body) => { const res = await handler(new Request("http://lab.invalid/", { method: "POST", headers, body: JSON.stringify(body) })); return { status: res.status, body: await res.json() }; };
  }
  const botFetch = async (url, init) => {
    const body = JSON.parse(init.body);
    if (String(url).startsWith("http://provider.invalid/")) {
      if (providerMode === "timeout") { sent.push({ text: body.text, uncertain: true }); throw Error("timeout simulado"); }
      sent.push({ text: body.text, id: `3EB0LAB${String(sent.length).padStart(6, "0")}` }); return reply({ key: { id: sent.at(-1).id } });
    }
    assert.match(String(url), /messaging-recipient-check$/); return reply(recipientCheck(body));
  };
  const ingest = edge(`${DIR}/ingest.ts.txt`, botEnv), worker = edge(`${DIR}/worker.ts.txt`, botEnv);
  const runBot = async () => { const before = sent.length; await worker({ "x-dfl-messaging-worker-token": "worker-lab" }, {}); return sent.slice(before).map((m) => m.text); };

  /* Site real: ações do cliente, decisões vindas do Entregas, projeção e fila de avisos. */
  let deliverToShop;
  const siteLoad = loader(process.cwd(), [
    [/(^|\/)admin$/, { adminDb: site.db }], [/\/relay$/, { drainIntegrationOutboxEvent: (id) => deliverToShop(id) }],
    [/analytics\/server\/projector/, { projectOrderById: async () => {} }], [/campaignStamp/, { campaignStamp: async () => ({}) }],
    [/^firebase-admin\/firestore$/, { Timestamp: { fromDate: (d) => d.toISOString(), fromMillis: (n) => new Date(n).toISOString(), now: () => new Date().toISOString() }, FieldValue: { serverTimestamp: () => new Date().toISOString(), delete: () => undefined, arrayUnion: (...v) => v, increment: (n) => n } }],
  ], siteEnv, async (url, init) => ingest(init.headers, JSON.parse(init.body)).then((r) => reply(r.body, r.status)));
  const policy = siteLoad("src/lib/integration/server/messagingR11Policy.ts"), noticeRules = siteLoad("src/lib/redeliveryNotice.ts");
  recipientCheck = (body) => {
    const order = site.data(`Pedidos/${body.orderId}`) || {};
    const blocked = noticeRules.isRedeliveryMessageEvent(body.eventType) ? noticeRules.redeliveryMessageBlock(order, body.redeliveryNotice) : null;
    return { ok: true, allowed: !(blocked || policy.r11SiteMessageGate({ eventType: body.eventType, sourceEventType: body.sourceEventType, phone: body.phone, order, env: siteEnv })) };
  };
  const siteRedelivery = siteLoad("src/lib/integration/server/redelivery.ts"), sitePersistence = siteLoad("src/lib/integration/server/reversePersistence.ts");

  /* Entregas real: recebimento do pedido do cliente, decisão da loja, fila reversa e acerto da taxa. */
  const shopLoad = loader(peer, [
    [/(^|\/)admin$/, { adminDb: shop.db }],
    [/^firebase-admin\/firestore$/, { FieldPath: { documentId: () => "__name__" }, FieldValue: { serverTimestamp: () => new Date().toISOString() }, Timestamp: {} }],
  ], shopEnv, async () => { throw Error("o Entregas não faz chamada externa neste ensaio"); });
  const shopReceive = shopLoad("lib/integration/server/siteRedelivery.ts"), shopRules = shopLoad("lib/operation/redelivery-request.ts");
  const shopFinance = shopLoad("lib/delivery-finance.ts"), reconciler = shopLoad("lib/integration/server/reverseReconciler.ts");
  const identity = shopLoad("lib/integration/identity.ts"), siteOrder = shopLoad("lib/integration/site-order.ts");

  deliverToShop = async (encodedId) => {
    const record = site.data(`integration_outbox/${encodedId}`) || site.data(`integration_outbox/${encodeURIComponent(encodedId)}`);
    assert.ok(record, "evento persistido no Site");
    if (networkToShop === "down") throw Error("rede simulada fora do ar");
    return shopReceive.consumeSiteRedelivery(structuredClone(record));
  };
  const delivered = new Set();
  /** Roda a fila reversa real do Entregas e entrega ao Site o que ainda não foi entregue. */
  const sync = async ({ replay } = {}) => {
    await reconciler.reconcileReverseTrackingOutbox({ recovery: false, analytics: false });
    const out = [];
    for (const record of shop.list("integration_outbox").sort((a, b) => a.occurred_at.localeCompare(b.occurred_at))) {
      if (!replay && delivered.has(record.event_id)) continue;
      delivered.add(record.event_id);
      const event = structuredClone(record);
      const result = /redelivery/.test(event.event_type) ? await siteRedelivery.consumeRedeliveryDecision(event) : await sitePersistence.consumeDflEntregasEvent(event);
      out.push({ type: event.event_type, result, payload: event.payload });
    }
    return out;
  };

  const create = (orderId) => {
    const id = siteOrder.siteDeliveryId(orderId), at = new Date().toISOString();
    site.patch(`Pedidos/${orderId}`, { sourceSystem: "dfl_site", status: "Saiu para entrega", tipoEntrega: "delivery", total: 63, metodoPagamento: "dinheiro",
      customerSnapshot: { phoneE164: PHONE, name: "Cliente Fictício" }, whatsappNotificationsConsent: true, whatsappNotificationsConsentAt: "2026-12-01T00:00:00.000Z" });
    shop.patch(`routes/rota-${orderId}`, { status: "in_progress", started_at: at, motoboy_id: "m1", motoboy_name: "Entregador Fictício" });
    shop.patch(`deliveries/${id}`, { source_system: "dfl_site", external_order_id: orderId, address_string: "Rua Fictícia, 1", value: 63, customer_charge: 63,
      fulfillment_mode: "delivery", completed: false, route_id: `rota-${orderId}`, updated_at: at });
    shop.patch(`${identity.INTEGRATION_COLLECTIONS.identities}/${identity.externalIdentityLinkId({ source_system: "dfl_site", external_entity_type: "order", external_entity_id: orderId })}`,
      { local_entity_id: id, external_entity_id: orderId, source_system: "dfl_site" });
    return id;
  };
  const delivery = (id) => shop.data(`deliveries/${id}`);
  /* Ações do operador, gravadas como o app as grava. */
  const returnToStore = (id, attempt) => shop.patch(`deliveries/${id}`, { return_to_store: { attempt_id: attempt, route_id: delivery(id).route_id, at: new Date().toISOString(), reason: "customer_absent" }, redispatch: null });
  const decide = (id, choice) => shop.patch(`deliveries/${id}`, { redelivery_request: shopRules.decideRedelivery(delivery(id), choice, new Date().toISOString()) });
  const leaveAgain = (id) => { assert.ok(!shopRules.redispatchNeedsAcceptance(delivery(id)), "sem aceite não sai"); shop.patch(`deliveries/${id}`, { redispatch: { after_attempt_id: delivery(id).return_to_store.attempt_id, at: new Date().toISOString() }, return_to_store: null, updated_at: new Date().toISOString() }); };
  const view = (orderId) => siteLoad("src/lib/redelivery.ts").redeliveryView(site.data(`Pedidos/${orderId}`));
  const ask = (orderId, input = {}) => siteRedelivery.customerRedelivery(orderId, { action: "request", input });
  const accept = (orderId, feeCents) => siteRedelivery.customerRedelivery(orderId, { action: "accept_fee", version: site.data(`Pedidos/${orderId}`).redelivery.version, feeCents });
  const tick = () => new Promise((r) => setTimeout(r, 5));

  const results = [];
  const check = async (name, fn) => { await fn(); results.push(name); console.log("PASSA", name); };
  const A = "PEDIDOINTEGRADO1", a = create(A);

  await check("devolução à loja chega ao Site e abre a oferta de nova tentativa", async () => {
    returnToStore(a, "tentativa-1");
    const out = await sync();
    assert.ok(out.some((e) => e.type === "delivery.failed"), "falha emitida pelo Entregas");
    assert.equal(view(A)?.state, "offer");
  });
  await check("solicitação do cliente chega à loja e gera um aviso", async () => {
    await ask(A, { note: "Portão azul" });
    assert.equal(delivery(a).redelivery_request.note, "Portão azul");
    assert.equal(view(A).state, "waiting");
    const out = await runBot(); assert.equal(out.length, 1); assert.match(out[0], /Recebemos sua solicitação/);
  });
  await check("proposta com taxa volta ao Site; a loja não sai sem o aceite", async () => {
    await tick(); decide(a, { decision: "confirmed", feeCents: 500 });
    assert.ok(shopRules.redispatchNeedsAcceptance(delivery(a)));
    await sync();
    assert.deepEqual([view(A).state, view(A).feeCents], ["fee_pending", 500]);
    const out = await runBot(); assert.equal(out.length, 1); assert.match(out[0], /R\$ 5,00/);
    assert.throws(() => leaveAgain(a), /sem aceite/);
  });
  await check("aceite do valor visto chega à loja; valor divergente é recusado", async () => {
    await assert.rejects(accept(A, 100), /REDELIVERY_CONFLICT/);
    await accept(A, 500);
    assert.equal(delivery(a).redelivery_request.fee_state, "accepted");
    assert.match((await runBot())[0], /Recebemos seu aceite/);
    assert.equal(site.data(`Pedidos/${A}`).total, 63, "total do pedido preservado");
  });
  await check("repetição de eventos dos dois lados não duplica nada", async () => {
    const before = JSON.stringify([site.data(`Pedidos/${A}`), delivery(a)]);
    for (const record of site.list("integration_outbox")) assert.equal((await shopReceive.consumeSiteRedelivery(structuredClone(record))).already_processed, true);
    for (const e of await sync({ replay: true })) assert.equal(e.result?.already_processed, true, `${e.type} ${JSON.stringify(e.result)}`);
    await accept(A, 500);
    assert.equal(JSON.stringify([site.data(`Pedidos/${A}`).redelivery, delivery(a)]), JSON.stringify([JSON.parse(before)[0].redelivery, JSON.parse(before)[1]]));
    assert.deepEqual(await runBot(), []);
  });
  await check("segunda saída: o Site reabre o acompanhamento e o robô avisa uma vez", async () => {
    await tick(); leaveAgain(a);
    const out = await sync();
    const order = site.data(`Pedidos/${A}`);
    assert.equal(order.deliveryResumedAttemptId, "tentativa-1");
    assert.equal(order.deliveryTrackingEvent === "delivery.failed", false);
    assert.equal(view(A), null, "oferta encerrada");
    assert.ok(out.some((e) => e.type === "delivery.out_for_delivery"));
    const told = await runBot(); assert.equal(told.length, 1, JSON.stringify([told, site.list("integration_notification_intents").map((i) => [i.intent_type, i.status, i.suppressed_reason])])); assert.match(told[0], /saiu|a caminho|próxim/i, told[0]);
  });
  await check("conclusão: taxa só é confirmada depois de recebida, uma vez", async () => {
    await tick();
    shop.patch(`deliveries/${a}`, { completed: true, completed_at: new Date().toISOString(), site_completion_sync_pending: true, updated_at: new Date().toISOString() });
    await sync();
    assert.equal(site.data(`Pedidos/${A}`).redelivery.feeState, "accepted", "entrega concluída não é taxa paga");
    await runBot();
    shop.patch(`deliveries/${a}`, { redelivery_fee_receipts: shopFinance.receiveRedeliveryFee(delivery(a), "dinheiro", new Date().toISOString()), redelivery_fee_sync_pending: true });
    await sync();
    assert.equal(site.data(`Pedidos/${A}`).redelivery.feeState, "paid");
    const out = await runBot(); assert.equal(out.length, 1); assert.match(out[0], /Pagamento da taxa de R\$ 5,00 confirmado/);
    assert.throws(() => shopFinance.receiveRedeliveryFee(delivery(a), "dinheiro", new Date().toISOString()), /Não há taxa/);
    await sync({ replay: true }); assert.deepEqual(await runBot(), []);
  });
  await check("recusa da loja chega ao cliente sem nova oferta", async () => {
    const id = create("PEDIDOINTEGRADO2"); returnToStore(id, "tentativa-2"); await sync();
    await ask("PEDIDOINTEGRADO2"); await runBot();
    await tick(); decide(id, { decision: "declined" }); await sync();
    assert.equal(view("PEDIDOINTEGRADO2").state, "declined");
    const out = await runBot(); assert.equal(out.length, 1); assert.match(out[0], /não conseguimos aprovar/);
  });
  await check("concorrência: dois toques e dois robôs geram um pedido e uma mensagem", async () => {
    const id = create("PEDIDOINTEGRADO3"); returnToStore(id, "tentativa-3"); await sync();
    await Promise.all([ask("PEDIDOINTEGRADO3", { note: "Interfone" }), ask("PEDIDOINTEGRADO3", { note: "Interfone" })]);
    assert.equal(site.data("Pedidos/PEDIDOINTEGRADO3").redelivery.version, 1);
    assert.equal(delivery(id).redelivery_request.version, 1);
    const before = sent.length;
    await Promise.all([1, 2, 3].map(() => worker({ "x-dfl-messaging-worker-token": "worker-lab" }, {})));
    assert.equal(sent.length - before, 1);
  });
  await check("recuperação: rede fora do ar mantém o pedido na fila e o reenvio entrega uma vez", async () => {
    const id = create("PEDIDOINTEGRADO4"); returnToStore(id, "tentativa-4"); await sync();
    networkToShop = "down";
    await ask("PEDIDOINTEGRADO4");
    assert.equal(delivery(id).redelivery_request, undefined);
    networkToShop = "ok";
    const pending = site.list("integration_outbox").filter((r) => r.entity_id === "PEDIDOINTEGRADO4");
    assert.equal(pending.length, 1);
    assert.equal((await shopReceive.consumeSiteRedelivery(structuredClone(pending[0]))).already_processed, false);
    assert.equal((await shopReceive.consumeSiteRedelivery(structuredClone(pending[0]))).already_processed, true);
    assert.equal(delivery(id).redelivery_request.version, 1);
    await runBot();
  });
  await check("falha do provedor não reenvia sozinha e fica marcada para revisão", async () => {
    const id = create("PEDIDOINTEGRADO5"); returnToStore(id, "tentativa-5"); await sync();
    await ask("PEDIDOINTEGRADO5");
    providerMode = "timeout"; assert.equal((await runBot()).length, 1); providerMode = "ok";
    assert.deepEqual(await runBot(), []);
    assert.equal(psql(["-At", "-c", "select status from public.dfl_messaging_outbox where order_id='PEDIDOINTEGRADO5'"]), "dead_letter");
  });
  await check("recibo do provedor avança o estado só das mensagens aceitas", async () => {
    const id = sent.find((m) => m.id).id;
    const record = async (state) => (await supabase.rpc("dfl_bot_record_receipt_v1", { p_provider_id: id, p_state: state })).data;
    assert.equal(await record("delivered"), true); assert.equal(await record("server"), false);
  });
  assert.ok(sent.every((m) => !/undefined|NaN|#\s|\{/.test(m.text)));
  console.log(`\nENSAIO INTEGRADO: ${results.length} cenários; ${sent.length} chamadas ao provedor simulado; nenhuma requisição externa.`);
})().catch((e) => { console.error(e); process.exit(1); });
