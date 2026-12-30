'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const file = path.resolve(__dirname, '../src/lib/integration/server/messagingProjection.ts');
const source = fs.readFileSync(file, 'utf8');
const transpiled = ts.transpileModule(source, {
  fileName: file,
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  reportDiagnostics: true,
});
assert(!(transpiled.diagnostics || []).some((d) => d.category === ts.DiagnosticCategory.Error), 'messagingProjection.ts transpile');

const srcLine = source.split('\n').find((line) => line.includes('change_for:'));
assert.ok(srcLine, 'change_for projection line present');
assert.match(
  srcLine,
  /eventType==='order\.payment_confirmed'\|\|eventType==='order\.pix_copied'\|\|text\(order\.metodoPagamento\)\.toLowerCase\(\)\.includes\('pix'\)\?null:order\.trocoPara\?\?null/,
  'change_for must be suppressed on Pix confirmation/copied events and Pix orders',
);

const sandbox = new Function(
  'eventType',
  'order',
  'text',
  `return { ${srcLine.trim().replace(/,$/, '')} };`,
);
const text = (v) => (typeof v === 'string' ? v.trim() : '');

assert.equal(sandbox('order.payment_confirmed', { metodoPagamento: 'dinheiro', trocoPara: '100,00' }, text).change_for, null);
assert.equal(sandbox('order.pix_copied', { metodoPagamento: 'dinheiro', trocoPara: '50,00' }, text).change_for, null);
assert.equal(sandbox('order.created', { metodoPagamento: 'pix', trocoPara: '100,00' }, text).change_for, null);
assert.equal(sandbox('order.created', { metodoPagamento: 'Pix na entrega', trocoPara: '100,00' }, text).change_for, null);
assert.equal(sandbox('order.created', { metodoPagamento: 'dinheiro', trocoPara: '100,00' }, text).change_for, '100,00');
assert.equal(sandbox('order.created', { metodoPagamento: 'dinheiro' }, text).change_for, null);

console.log('R25 SITE PIX NO CHANGE PASS: stale trocoPara never leaks into Pix messaging payloads; cash preserved.');
