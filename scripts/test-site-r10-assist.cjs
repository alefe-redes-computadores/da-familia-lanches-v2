require("./lib/feature-source.cjs");
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const rd=p=>fs.readFileSync(p,'utf8');
const header=rd('src/components/layout/Header.tsx'),menu=rd('src/components/layout/MobileDrawerMenu.tsx'),shell=rd('src/components/layout/AppShell.tsx'),a=rd('src/components/layout/DFLAssist.tsx'),css=rd('src/components/layout/DFLAssist.module.css');
assert(header.includes('dfl:assist-open')&&header.includes('Abrir o Bão'));
assert(menu.includes('dfl:assist-open')&&menu.includes('<b>Converse com o Bão</b>')&&!/DFL Assist/.test(menu+header));
assert(shell.includes('<DFLAssist />')&&shell.includes('import { DFLAssist }'));
assert(a.includes('window.addEventListener("dfl:assist-open"')&&a.includes('window.removeEventListener("dfl:assist-open"'));
assert(a.includes('CATALOG_SEARCH_EVENT')&&a.includes('dfl:pending-catalog-search'));
// O Bão agora divide a conversa em módulos: sacola no shell, WhatsApp na ajuda e nas ofertas. O contrato (abrir sacola e falar com a loja) continua protegido no conjunto.
const bao=a+rd('src/components/layout/DFLAssistOffers.tsx')+rd('src/components/layout/DFLAssistHelpDesk.tsx');
assert(a.includes('openModal("cart")')&&bao.includes('businessWhatsAppUrl('));
assert(!bao.includes('createCustomerOrder')&&!bao.includes('api/orders')&&!/\bfetch\(/.test(bao),'o Bão nunca registra pedido nem chama a rede por conta própria');
assert(bao.includes('não confirma nem cria um pedido')&&/não são enviados/.test(bao),'o WhatsApp é atendimento: não cria pedido e não envia carrinho nem dados');
assert(css.includes('safe-area-inset-bottom')&&css.includes('focus-visible'));
console.log('R10 DFL ASSIST GLOBAL — 9 contratos OK');
