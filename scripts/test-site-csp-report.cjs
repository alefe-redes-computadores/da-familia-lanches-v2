/** Endpoint e parser de relatorios de CSP: dois formatos, sem query/fragmento, limites, nada persistido. */
'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require('typescript');
const out = ts.transpileModule(fs.readFileSync('src/lib/cspReport.ts', 'utf8'), { fileName: 'cspReport.ts', compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
const mod = { exports: {} };
new Function('module', 'exports', out)(mod, mod.exports);
const { parseCspReports, stripUrl } = mod.exports;
let n = 0; const ok = (c, l) => { assert.ok(c, l); n++; }; const eq = (a, b, l) => { assert.deepEqual(a, b, l); n++; };

// report-uri (application/csp-report)
const legacy = JSON.stringify({ 'csp-report': { 'document-uri': 'https://dafamilialanches.com.br/lanches/uai?token=SEGREDO#x', 'violated-directive': 'img-src', 'effective-directive': 'img-src', 'blocked-uri': 'https://exemplo.com/a.png?u=1', 'source-file': 'https://dafamilialanches.com.br/_next/static/a.js', 'line-number': 42, disposition: 'report' } });
const a = parseCspReports(legacy);
eq(a.length, 1, 'um relatorio'); eq(a[0].directive, 'img-src', 'diretiva');
eq(a[0].blocked, 'https://exemplo.com/a.png', 'sem query no blocked');
eq(a[0].document, 'https://dafamilialanches.com.br/lanches/uai', 'sem query/fragmento no documento');
ok(!JSON.stringify(a).includes('SEGREDO'), 'query nao vaza'); eq(a[0].line, 42, 'linha');

// report-to (application/reports+json), varios itens
const modern = JSON.stringify([
  { type: 'csp-violation', body: { documentURL: 'https://dafamilialanches.com.br/', effectiveDirective: 'script-src-elem', blockedURL: 'inline', disposition: 'report', lineNumber: 7 } },
  { type: 'deprecation', body: { id: 'x' } },
]);
const b = parseCspReports(modern);
eq(b.length, 1, 'ignora tipos que nao sao CSP'); eq(b[0].blocked, 'inline', 'palavra-chave preservada'); eq(b[0].directive, 'script-src-elem', 'effectiveDirective');

// robustez
eq(parseCspReports(''), [], 'vazio'); eq(parseCspReports('{nao json'), [], 'json invalido');
eq(parseCspReports('x'.repeat(20000)), [], 'corpo grande descartado');
eq(parseCspReports(JSON.stringify({ foo: 1 })), [], 'sem relatorio');
eq(parseCspReports(JSON.stringify(Array.from({ length: 50 }, () => JSON.parse(legacy)))).length, 10, 'no maximo 10 por requisicao');
eq(stripUrl('data'), 'data', 'keyword'); eq(stripUrl('https://x.com/p?q=1#f'), 'https://x.com/p', 'url');
eq(stripUrl('a'.repeat(500)).length <= 40, true, 'texto longo cortado');

// rota: contrato estatico
const route = fs.readFileSync('src/app/api/csp-report/route.ts', 'utf8');
ok(/status:\s*204/.test(route), '204'); ok(/status:\s*413/.test(route), '413 acima do limite'); ok(/status:\s*405/.test(route), 'GET 405');
ok(/seen\.has\(key\)/.test(route), 'deduplica'); ok(!/firebase|firestore|supabase|fetch\(/i.test(route), 'nada persistido nem chamada externa');
ok(/console\.warn\("\[csp-report\]"/.test(route), 'log compacto');
console.log(`CSP REPORT: ${n} verificacoes aprovadas.`);
