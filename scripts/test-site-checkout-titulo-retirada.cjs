require("./lib/feature-source.cjs");
const s=require('fs').readFileSync('src/components/ui/CheckoutModal.tsx','utf8');
if(!s.includes('isPickup ? "Seus dados para retirada" : "Seus dados de entrega"')) throw new Error('na retirada o formulario nao pode dizer "dados de entrega"');
console.log('Checkout: titulo dos dados acompanha retirada/entrega OK');
const r=require('fs').readFileSync('src/lib/checkoutReviewSafety.ts','utf8');
if(!/input\.pickup\?"Confira itens, desconto e forma de pagamento\./.test(r)) throw new Error('revisao na retirada nao pode pedir para conferir endereco e taxa');
console.log('Checkout: revisao na retirada sem endereco/taxa OK');
