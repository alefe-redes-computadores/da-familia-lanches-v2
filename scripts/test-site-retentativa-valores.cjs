// G01: quem já pagou não pode ler o total somado como nova cobrança.
const fs=require('fs'),assert=require('assert');
const box=fs.readFileSync('src/components/ui/RedeliveryBox.tsx','utf8');
const rules=fs.readFileSync('src/lib/deliveryTracking.ts','utf8');
const orders=fs.readFileSync('src/components/ui/OrdersModal.tsx','utf8');
assert(/export function isOrderPaid/.test(rules),'uma regra só para "pago"');
assert(!/comprovante|receipt/i.test(rules.slice(rules.indexOf('isOrderPaid'),rules.indexOf('export function paymentGuidance'))),'comprovante não vale como pago');
assert(/[{:]\s*paid\s*\?[\s\S]*?<dd>\{money\(current\.feeCents \/ 100\)\}<\/dd>/.test(box),'pago: o valor em destaque é só a taxa');
assert(box.includes('Você não precisa pagar o pedido de novo.'));
assert(box.includes('falta só a nova taxa'),'sem confirmação: avisa antes de cobrar em dobro');
assert.equal(orders.split('<RedeliveryBox').length-1,orders.split('paid={isOrderPaid(').length-1,'toda tela informa se já foi pago');
// Taxa paga mostra a conta fechada; "nada pendente" só quando o pedido também consta pago.
assert(/fee_paid"\s*\?\s*<div data-total="true"><dt>Total atualizado/.test(box),'pago: total atualizado à vista');
assert(/fee_paid"\s*\?\s*paid && <p[^>]*>Nenhum valor pendente/.test(box),'sem pedido confirmado como pago não se afirma que nada falta');
console.log('RETENTATIVA_VALORES_OK');
