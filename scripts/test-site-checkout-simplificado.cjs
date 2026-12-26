require("./lib/feature-source.cjs");
// Design DNA ONE: checkout sem aviso prematuro, sem ação duplicada e sem caixa dentro de caixa.
const fs=require('fs'),assert=require('assert');
const c=fs.readFileSync('src/components/ui/CheckoutModal.tsx','utf8'),css=fs.readFileSync('src/components/ui/CheckoutModal.module.css','utf8');
assert(/readiness\.next&&Boolean\(customerName\.trim\(\)\|\|userPhone\.trim\(\)\|\|bairro\.trim\(\)\|\|rua\.trim\(\)\|\|numero\.trim\(\)\|\|scheduledFor\)/.test(c),'dica do próximo campo só depois de o cliente começar a preencher');
assert(/\{!maintenance&&!shopClosed&&<DflRow icon=\{<Clock/.test(c),'loja fechada: o agendamento tem um único ponto de entrada, no bloco próprio');
assert(/Ver horários disponíveis/.test(c)&&/LOJA FECHADA AGORA|Loja fechada agora/i.test(c),'o bloco de agendamento da loja fechada continua presente');
assert(!/Salve uma vez e os próximos pedidos ficam mais rápidos\."}<\/small>/.test(c),'mensagem repetida removida do cartão de endereço');
assert(!c.includes('newAddressIntro')&&!css.includes('newAddressIntro'),'introdução redundante do endereço foi removida (sem caixa aninhada)');
console.log('OK checkout simplificado');
