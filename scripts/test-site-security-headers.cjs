/** Cabecalhos de seguranca do site: presentes no padrao, ausentes do /acompanhar (politica propria no middleware). */
'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require('typescript');
const src = fs.readFileSync('next.config.ts', 'utf8');
const out = ts.transpileModule(src, { fileName: 'next.config.ts', compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
const mod = { exports: {} };
new Function('module', 'exports', 'require', out)(mod, mod.exports, require);
const config = mod.exports.default;
(async () => {
  const rules = await config.headers();
  assert.equal(rules.length, 5, 'regra global + regra de CSP Report-Only + três de cache na borda');
  // As regras de cache só definem cache: nunca acrescentam, trocam ou retiram um cabeçalho de segurança.
  for (const rule of rules.slice(2)) assert.deepEqual(rule.headers.map((h) => h.key), ['Vercel-CDN-Cache-Control', 'Vercel-Cache-Tag']);
  const keys = Object.fromEntries(rules[0].headers.map((h) => [h.key, h.value]));
  assert.equal(keys['X-Content-Type-Options'], 'nosniff');
  assert.equal(keys['X-Frame-Options'], 'SAMEORIGIN');
  assert.equal(keys['Referrer-Policy'], 'strict-origin-when-cross-origin');
  assert.match(keys['Permissions-Policy'], /camera=\(\)/);
  assert.match(keys['Permissions-Policy'], /microphone=\(\)/);
  // Só o próprio site (envio opcional de localização na nova tentativa); nunca terceiros nem curinga.
  assert.match(keys['Permissions-Policy'], /geolocation=\(self\)(,|$)/);
  // CSP: somente Report-Only. Nenhuma regra pode carregar o cabecalho que bloqueia.
  for (const rule of rules) for (const h of rule.headers) assert.notEqual(h.key.toLowerCase(), 'content-security-policy', 'CSP nao pode estar em modo de bloqueio');
  const cspRule = rules[1];
  const csp = Object.fromEntries(cspRule.headers.map((h) => [h.key, h.value]));
  const policy = csp['Content-Security-Policy-Report-Only'];
  assert.ok(policy, 'Report-Only presente');
  assert.equal(csp['Reporting-Endpoints'], 'csp="/api/csp-report"');
  for (const d of ["default-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'self'", 'report-uri /api/csp-report', 'report-to csp']) assert.ok(policy.includes(d), 'diretiva ' + d);
  assert.ok(!policy.includes('unsafe-eval'), 'sem unsafe-eval');
  for (const host of ['firestore.googleapis.com', 'identitytoolkit.googleapis.com', 'securetoken.googleapis.com', 'viacep.com.br', 'static.cloudflareinsights.com', 'apis.google.com', 'da-familia-lanches.firebaseapp.com', 'accounts.google.com']) assert.ok(policy.includes(host), 'origem ' + host);
  assert.deepEqual(cspRule.missing, [{ type: 'host', value: 'admin.dafamilialanches.com.br' }], 'fora do host admin');
  const cspRe = new RegExp('^' + cspRule.source + '$');
  for (const ok of ['/', '/lanches/uai', '/privacidade']) assert.ok(cspRe.test(ok), 'CSP cobre ' + ok);
  for (const no of ['/acompanhar/x', '/admin', '/admin/pedidos', '/api/orders']) assert.ok(!cspRe.test(no), 'CSP exclui ' + no);
  // Mesma semantica do path-to-regexp do Next: o lookahead exclui apenas /acompanhar.
  const re = new RegExp('^' + rules[0].source.replace(/^\//, '/') + '$');
  for (const ok of ['/', '/lanches/uai', '/api/orders', '/privacidade']) assert.ok(re.test(ok), 'cobre ' + ok);
  for (const no of ['/acompanhar', '/acompanhar/abc']) assert.ok(!re.test(no), 'exclui ' + no);
  // O middleware continua dono da politica restritiva do /acompanhar.
  const mw = fs.readFileSync('middleware.ts', 'utf8');
  assert.match(mw, /frame-ancestors 'none'/);
  assert.match(mw, /X-Frame-Options', 'DENY'/);
  console.log('SECURITY HEADERS: verificacoes aprovadas (inclui CSP Report-Only).');
})().catch((e) => { console.error(e); process.exit(1); });
