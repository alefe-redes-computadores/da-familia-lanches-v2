/* Laboratório integrado da retentativa (D03): Site → ingest → fila → worker → provedor SIMULADO.
 * Usa o código candidato do robô (docs/integration/redelivery-bot), as regras reais do Site e um
 * PostgreSQL descartável em 127.0.0.1. Nenhuma requisição sai da máquina: fetch é substituído.
 * Requer PGHOST=127.0.0.1, PGPORT, PGUSER, PGDATABASE (banco vazio e descartável) e o cliente psql. */
const fs = require("fs"), assert = require("assert"), ts = require("typescript"), { execFile } = require("child_process");

if (process.env.PGHOST !== "127.0.0.1") throw Error("Somente banco descartável local (PGHOST=127.0.0.1).");
const psql = (args, input) => new Promise((resolve, reject) => {
  const child = execFile("psql", ["-X", "-q", "-v", "ON_ERROR_STOP=1", ...args], { maxBuffer: 1 << 24 }, (error, out, err) => error ? reject(Error(err || error.message)) : resolve(out.trim()));
  child.stdin.end(input || "");
});
const DIR = "docs/integration/redelivery-bot";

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
      const rows = JSON.parse(await psql(["-At"], `with t as (${body}) select coalesce(json_agg(t),'[]') from t;`));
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
      const out = await psql(["-At"], `select to_json(public.${fn}(${Object.entries(args).map(([k, v]) => `${k}=>${lit(v)}${k === "p_id" ? "::uuid" : ""}`)}));`);
      return { data: JSON.parse(out), error: null };
    } catch (e) { return { data: null, error: { message: e.message } }; }
  },
};

const load = (file, deps, globals = {}) => {
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function("module", "exports", "require", ...Object.keys(globals), code)(mod, mod.exports, (id) => {
    if (id in deps) return deps[id];
    throw Error(`dependência não simulada: ${id}`);
  }, ...Object.values(globals));
  return mod.exports;
};
function edge(file, env, fetch) {
  let handler;
  load(file, { "https://esm.sh/@supabase/supabase-js@2": { createClient: () => supabase } },
    { Deno: { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } }, fetch, console: { error() {}, warn() {}, log() {} } });
  return async (headers, body) => {
    const res = await handler(new Request("http://lab.invalid/", { method: "POST", headers, body: JSON.stringify(body) }));
    return { status: res.status, body: await res.json() };
  };
}

const notice = load("src/lib/redeliveryNotice.ts", {});
const redelivery = load("src/lib/redelivery.ts", {});
const policy = load("src/lib/integration/server/messagingR11Policy.ts", {});

(async () => {
  await psql([], `
    drop schema public cascade; create schema public;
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
  await psql(["-f", "docs/integration/bot-sync-360/semantic-reservation.PROPOSAL.sql"]);
  await psql(["-f", `${DIR}/reserve-redelivery.PROPOSAL.sql`]);

  const PHONE = "5534900000000"; // fictício
  const orders = new Map();
  const env = {
    SUPABASE_URL: "http://lab.invalid", SUPABASE_SERVICE_ROLE_KEY: "lab", DFL_MESSAGING_INGEST_TOKEN: "ingest-lab", DFL_MESSAGING_WORKER_TOKEN: "worker-lab",
    DFL_BOT_ROLLOUT_MODE: "general", DFL_BOT_GENERAL_RELEASE: "true", DFL_MESSAGING_ACTIVE: "true",
    DFL_EVOLUTION_API_URL: "http://provider.invalid", DFL_EVOLUTION_INSTANCE: "lab", DFL_EVOLUTION_API_KEY: "lab",
  };
  const siteEnv = { DFL_MESSAGING_R11_SITE_ENABLED: "true", DFL_MESSAGING_R11_KILL_SWITCH: "false", DFL_MESSAGING_R11_SCOPE: "consented_customers",
    DFL_MESSAGING_R11_ROLLOUT_APPROVED: "true", DFL_MESSAGING_R11_APPROVED_EVENTS: [...notice.REDELIVERY_MESSAGE_EVENTS, "delivery.started"].join(",") };
  const sent = []; let providerMode = "ok";
  const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
  const fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    if (String(url).startsWith("http://provider.invalid/")) {
      if (providerMode === "timeout") { sent.push({ uncertain: true, text: body.text }); throw Error("timeout simulado"); }
      sent.push({ text: body.text });
      return reply({ key: { id: `lab-${sent.length}` } });
    }
    assert.match(String(url), /\/api\/integration\/messaging-recipient-check$/);
    const order = orders.get(body.orderId) || {};
    const state = notice.isRedeliveryMessageEvent(body.eventType) ? notice.redeliveryMessageBlock(order, body.redeliveryNotice) : null;
    const reason = state || policy.r11SiteMessageGate({ eventType: body.eventType, sourceEventType: body.sourceEventType, phone: body.phone, order, env: siteEnv });
    return reply({ ok: true, allowed: !reason });
  };
  const ingest = edge(`${DIR}/ingest.ts.txt`, env, fetch), worker = edge(`${DIR}/worker.ts.txt`, env, fetch);

  const queue = (orderId, eventType, payload) => ingest({ "x-dfl-messaging-token": "ingest-lab" }, {
    source: "site", source_event_id: `evt-${Math.random().toString(36).slice(2)}`, event_type: eventType, order_id: orderId,
    customer_phone: PHONE, customer_name: "Cliente Fictício",
    payload: { order_number: orderId.slice(-8).toUpperCase(), source_event_type: eventType, source_event_occurred_at: new Date().toISOString(), fulfillment_mode: "delivery", ...payload },
  });
  const run = async () => { const before = sent.length; await worker({ "x-dfl-messaging-worker-token": "worker-lab" }, {}); return sent.slice(before).map((m) => m.text); };
  /** Muda o pedido como o Site muda e devolve o envio do aviso correspondente. */
  const step = (orderId, eventType, next) => {
    const order = orders.get(orderId);
    orders.set(orderId, { ...order, redelivery: next });
    const value = notice.redeliveryNotice(eventType, next);
    return queue(orderId, eventType, { redelivery_notice: value });
  };
  const now = () => new Date().toISOString();
  const failed = (orderId, attemptId) => orders.set(orderId, { ...(orders.get(orderId) || {}), sourceSystem: "dfl_site", status: "Saiu para entrega", tipoEntrega: "delivery",
    deliveryTrackingEvent: "delivery.failed", deliveryFailedAttemptId: attemptId, deliveryRedeliveryContract: redelivery.REDELIVERY_CONTRACT,
    customerSnapshot: { phoneE164: PHONE }, whatsappNotificationsConsent: true, whatsappNotificationsConsentAt: "2026-12-01T00:00:00.000Z" });
  const ask = (orderId) => step(orderId, "order.redelivery_requested", redelivery.requestRedelivery(orders.get(orderId), {}, now()));
  const decide = (orderId, decision, feeCents) => {
    const order = orders.get(orderId), current = order.redelivery;
    const next = redelivery.applyRedeliveryDecision(order, { attemptId: current.attemptId, version: current.version, decision, feeCents }, now());
    return step(orderId, "delivery.redelivery_decided", next);
  };
  const results = [];
  const check = async (name, fn) => { await fn(); results.push(name); console.log("PASSA", name); };

  await check("desligado por padrão: nada entra na fila", async () => {
    failed("PEDIDOAA1", "attempt-1");
    const r = await ask("PEDIDOAA1");
    assert.deepEqual([r.status, r.body.error], [403, "REDELIVERY_OFF"]);
    assert.equal(await psql(["-At", "-c", "select count(*) from public.dfl_messaging_outbox"]), "0");
  });
  env.DFL_BOT_REDELIVERY_ENABLED = "true";
  const A = "PEDIDOBB1", n = "EDIDOBB1";
  await check("solicitação, taxa, aceite e pagamento com os textos aprovados", async () => {
    failed(A, "attempt-1");
    await ask(A);
    assert.deepEqual(await run(), [`Olá! Recebemos sua solicitação de nova entrega do pedido #${n}. Vamos conferir e avisaremos por aqui assim que tivermos uma resposta.`]);
    await decide(A, "adjusted", 500);
    assert.deepEqual(await run(), [`Podemos realizar uma nova entrega do seu pedido #${n} com uma taxa de R$ 5,00. Acesse Meus pedidos para conferir e aceitar a proposta.`]);
    await step(A, "order.redelivery_fee_accepted", redelivery.acceptRedeliveryFee(orders.get(A), { version: 1, feeCents: 500 }, now()));
    assert.deepEqual(await run(), [`Recebemos seu aceite da taxa de R$ 5,00 para a nova entrega do pedido #${n}.`]);
  });
  await check("a mesma decisão repetida não gera segunda mensagem", async () => {
    const before = orders.get(A).redelivery;
    const again = await queue(A, "order.redelivery_fee_accepted", { redelivery_notice: notice.redeliveryNotice("order.redelivery_fee_accepted", before) });
    assert.equal(again.body.duplicate, true);
    assert.deepEqual(await run(), []);
  });
  await check("pagamento confirmado sai mesmo depois de o pedido ser entregue; nunca sem pagamento", async () => {
    const early = notice.redeliveryNotice("delivery.redelivery_fee_settled", orders.get(A).redelivery);
    assert.equal(early, null, "aceite não é pagamento");
    const order = orders.get(A);
    const paid = redelivery.applyRedeliveryFeeSettlement(order, { attemptId: "attempt-1", version: 1, feeCents: 500 }, now());
    orders.set(A, { ...order, status: "Finalizado", deliveryTrackingEvent: "delivery.completed", deliveryOperationalCompleted: true });
    await step(A, "delivery.redelivery_fee_settled", paid);
    assert.deepEqual(await run(), [`Pagamento da taxa de R$ 5,00 confirmado para a nova entrega do pedido #${n}. Obrigado!`]);
  });
  await check("decisão tomada antes do envio descarta o aviso de 'vamos conferir'", async () => {
    failed("PEDIDOCC1", "attempt-1");
    await ask("PEDIDOCC1");
    await decide("PEDIDOCC1", "confirmed");
    assert.deepEqual(await run(), ["Tudo certo! A nova entrega do seu pedido #EDIDOCC1 foi aprovada sem custo adicional. Avisaremos quando sair para entrega. ❤️"]);
  });
  await check("recusa: uma mensagem, sem oferecer nova tentativa", async () => {
    failed("PEDIDODD1", "attempt-1");
    await ask("PEDIDODD1"); await run();
    await decide("PEDIDODD1", "declined");
    const out = await run();
    assert.deepEqual(out, ["No momento, não conseguimos aprovar uma nova entrega do pedido #EDIDODD1. Caso precise de ajuda, fale com nossa equipe de atendimento."]);
  });
  await check("proposta alterada: o valor antigo não sai, o novo sai uma vez", async () => {
    failed("PEDIDOEE1", "attempt-1");
    await ask("PEDIDOEE1"); await run();
    await decide("PEDIDOEE1", "adjusted", 500);
    await new Promise((r) => setTimeout(r, 5));
    await decide("PEDIDOEE1", "adjusted", 700);
    const out = await run();
    assert.equal(out.length, 1); assert.match(out[0], /R\$ 7,00/);
  });
  await check("dois robôs ao mesmo tempo enviam uma vez só", async () => {
    failed("PEDIDOFF1", "attempt-1");
    await ask("PEDIDOFF1");
    const before = sent.length;
    await Promise.all([1, 2, 3].map(() => worker({ "x-dfl-messaging-worker-token": "worker-lab" }, {})));
    assert.equal(sent.length - before, 1);
  });
  await check("segunda devolução do mesmo pedido volta a avisar", async () => {
    failed("PEDIDOBB1", "attempt-2");
    orders.set(A, { ...orders.get(A), deliveryOperationalCompleted: false });
    await ask(A);
    assert.equal((await run()).length, 1);
  });
  await check("nova saída não é descartada como repetição da primeira, e não repete", async () => {
    const order = { ...orders.get("PEDIDOCC1"), status: "Saiu para entrega", deliveryTrackingEvent: "delivery.started", deliveryFailedAttemptId: null };
    orders.set("PEDIDOCC1", order);
    await queue("PEDIDOCC1", "delivery.started", {});
    assert.equal((await run()).length, 1, "primeira saída");
    await queue("PEDIDOCC1", "delivery.started", { redelivery_attempt_id: "attempt-1" });
    assert.equal((await run()).length, 1, "nova saída");
    const again = await queue("PEDIDOCC1", "delivery.started", { redelivery_attempt_id: "attempt-1" });
    assert.equal(again.body.duplicate, true);
    assert.deepEqual(await run(), []);
  });
  await check("falha de comunicação com o provedor não reenvia sozinha", async () => {
    failed("PEDIDOGG1", "attempt-1");
    await ask("PEDIDOGG1");
    providerMode = "timeout";
    assert.equal((await run()).length, 1);
    providerMode = "ok";
    assert.deepEqual(await run(), []);
    assert.equal(await psql(["-At", "-c", "select o.status||' '||f.send_state from public.dfl_messaging_outbox o join public.dfl_messaging_semantic_fence_v1 f on f.outbox_id=o.id where o.order_id='PEDIDOGG1'"]), "dead_letter delivery_uncertain");
  });
  await check("mensagem de campanha vai ao fim do aviso, uma vez, e sem ela nada muda", async () => {
    failed("PEDIDOII1", "attempt-1");
    await ask("PEDIDOII1");
    const [plain] = await run();
    failed("PEDIDOII2", "attempt-1");
    const next = redelivery.requestRedelivery(orders.get("PEDIDOII2"), {}, now());
    orders.set("PEDIDOII2", { ...orders.get("PEDIDOII2"), redelivery: next });
    await queue("PEDIDOII2", "order.redelivery_requested", { redelivery_notice: notice.redeliveryNotice("order.redelivery_requested", next), campaign_message: { campaign_id: "natal", moment: "received", text: "<b>Feliz Natal</b> da *família*!" } });
    const [seasonal] = await run();
    assert.ok(seasonal.endsWith("\n\nFeliz Natal da família!"), seasonal);
    assert.equal(seasonal.replace("\n\nFeliz Natal da família!", "").replace("PEDIDOII2".slice(-8), ""), plain.replace("PEDIDOII1".slice(-8), ""));
  });
  await check("sem consentimento ou com momento trocado nada é enviado", async () => {
    failed("PEDIDOHH1", "attempt-1");
    orders.set("PEDIDOHH1", { ...orders.get("PEDIDOHH1"), whatsappNotificationsConsent: false });
    await ask("PEDIDOHH1");
    assert.deepEqual(await run(), []);
    const forged = await queue("PEDIDOHH1", "order.redelivery_requested", { redelivery_notice: { moment: "fee_paid", version: 1, attempt_id: "attempt-1", fee_cents: 500 } });
    assert.equal(forged.status, 422);
  });
  assert.ok(sent.every((m) => !/undefined|NaN|#\s|\{/.test(m.text)));
  console.log(`\nLABORATÓRIO D03: ${results.length} cenários; ${sent.length} chamadas ao provedor simulado; nenhuma requisição externa.`);
})().catch((e) => { console.error(e); process.exit(1); });
