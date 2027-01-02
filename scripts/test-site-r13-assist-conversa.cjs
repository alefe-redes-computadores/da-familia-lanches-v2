'use strict';
// 26/12: a conversa substituiu o formulário (test-site-bao-momentos cobre o comportamento no CI).
require('./lib/feature-source.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const o=fs.readFileSync('src/components/layout/DFLAssistOffers.tsx','utf8');
assert(o.includes('id="dfl-assist-ingredients"'),'campo de pergunta identificado');
assert(o.includes('disabled={!draft.trim()}'),'não envia pergunta vazia');
assert(o.includes('aria-label="Enviar ao Bão"'),'envio acessível');
assert(o.includes('confirmedProducts: products'),'só oferece o que está confirmado no cardápio');
assert(!/fetch\(\s*["']https:\/\//.test(o),'conversa sem serviço externo');
console.log('R13 ASSIST CONVERSA: garantias atuais OK');
