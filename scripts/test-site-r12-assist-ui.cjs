'use strict';
// 26/12: o formulário de ofertas virou a conversa do Bão. Mesmas garantias sobre a autoridade atual
// (comportamento coberto no CI por test-site-bao-momentos e test-site-bao-fundacao).
require('./lib/feature-source.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
const a=read('src/components/layout/DFLAssist.tsx'),o=read('src/components/layout/DFLAssistOffers.tsx'),css=read('src/components/layout/DFLAssist.module.css');
assert(a.includes('import { DFLAssistOffers }')&&a.includes('<DFLAssistOffers onFindProduct={search}'),'o Bão abre o produto pela busca do cardápio');
assert(o.includes('useCatalog({ sellable: true')&&o.includes('confirmedProducts: products'),'preço só do cardápio confirmado');
assert(o.includes('onFindProduct'),'produto sugerido é clicável');
assert(o.includes('maxLength={240}'),'pergunta com tamanho limitado');
assert(css.includes('focus-visible')&&css.includes('@media(max-width:360px)'),'foco visível e telas estreitas');
console.log('R12 ASSIST UI: garantias atuais OK');
