// R23: resposta perdida, acesso vencido ou demora não viram "falhou" nem "gravado" sem conferir.
const fs = require("fs"), ts = require("typescript"), assert = require("node:assert/strict");
const mod = { exports: {} };
new Function("module", "exports", ts.transpileModule(fs.readFileSync("src/lib/adminOrderRequest.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(mod, mod.exports);
const { sendAdminAction } = mod.exports;
const reply = (status, body) => ({ ok: status < 300, status, json: async () => { if (body === null) throw new Error("html"); return body; } });
const run = async (answers, saved = null) => {
  const tokens = []; let sent = 0, read = 0;
  const result = await sendAdminAction({ path: "/x", body: "{}", timeoutMs: 1000, expected: "Pronto",
    token: async (force) => { tokens.push(force); return "t"; },
    confirm: async () => { read += 1; return saved; },
    send: async () => { const next = answers[sent++]; if (next instanceof Error) throw next; return next; } }).catch((error) => ({ error: error.message }));
  return { result, tokens, sent, read };
};
(async () => {
  const done = reply(200, { ok: true, changed: false, status: "Pronto" });
  let r = await run([new Error("timeout"), done]);
  assert.equal(r.sent, 2); assert.equal(r.result.data.ok, true); assert.equal(r.result.retried, true);
  r = await run([reply(401, { ok: false, error: "UNAUTHORIZED" }), done]);
  assert.deepEqual(r.tokens, [false, true], "401 renova o acesso antes de repetir");
  r = await run([reply(409, { ok: false, error: "ORDER_STATUS_CONFLICT" }), done]);
  assert.equal(r.sent, 1, "recusa fundamentada não se repete");
  r = await run([new Error("a"), new Error("b")], "Pronto");
  assert.equal(r.result.data.status, "Pronto", "gravado no servidor é sucesso mesmo sem resposta");
  r = await run([new Error("a"), new Error("b")], "Em Produção");
  assert.match(r.result.error, /não consta gravada/, "sem registro, nunca afirma que gravou");
  r = await run([reply(502, null), reply(502, null)]);
  assert.equal(r.result.httpOk, false);
  const repo = fs.readFileSync("src/lib/orderRepository.ts", "utf8");
  assert.equal(repo.split("await sendAdminAction(").length - 1, 2, "aceite e etapa passam pela mesma autoridade");
  console.log("OK confirmação de etapa do Admin");
})().catch((error) => { console.error(error); process.exit(1); });
