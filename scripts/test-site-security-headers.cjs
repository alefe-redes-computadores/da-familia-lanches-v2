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
  assert.equal(rules.length, 1, 'uma regra global');
  const keys = Object.fromEntries(rules[0].headers.map((h) => [h.key, h.value]));
  assert.equal(keys['X-Content-Type-Options'], 'nosniff');
  assert.equal(keys['X-Frame-Options'], 'SAMEORIGIN');
  assert.equal(keys['Referrer-Policy'], 'strict-origin-when-cross-origin');
  assert.match(keys['Permissions-Policy'], /camera=\(\)/);
  assert.match(keys['Permissions-Policy'], /microphone=\(\)/);
  assert.match(keys['Permissions-Policy'], /geolocation=\(\)/);
  assert.ok(!('Content-Security-Policy' in keys), 'sem CSP global (exige Report-Only antes)');
  // Mesma semantica do path-to-regexp do Next: o lookahead exclui apenas /acompanhar.
  const re = new RegExp('^' + rules[0].source.replace(/^\//, '/') + '$');
  for (const ok of ['/', '/lanches/uai', '/api/orders', '/privacidade']) assert.ok(re.test(ok), 'cobre ' + ok);
  for (const no of ['/acompanhar', '/acompanhar/abc']) assert.ok(!re.test(no), 'exclui ' + no);
  // O middleware continua dono da politica restritiva do /acompanhar.
  const mw = fs.readFileSync('middleware.ts', 'utf8');
  assert.match(mw, /frame-ancestors 'none'/);
  assert.match(mw, /X-Frame-Options', 'DENY'/);
  console.log('SECURITY HEADERS: 11 verificacoes aprovadas.');
})().catch((e) => { console.error(e); process.exit(1); });
