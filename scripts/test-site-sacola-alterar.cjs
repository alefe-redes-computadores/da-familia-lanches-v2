'use strict';
// Alterar uma linha da sacola substitui o item (não duplica) e nunca vale para oferta promocional.
const assert=require('node:assert/strict'),fs=require('node:fs');
const cart=fs.readFileSync('src/components/ui/CartModal.tsx','utf8'),modal=fs.readFileSync('src/components/ui/ProductDetailsModal.tsx','utf8');
assert.ok(cart.includes('item.upsellSourceId || !catalogConfirmed) return null'),'oferta e cardápio não confirmado não são alteráveis');
assert.ok(cart.includes('editCartId: item.cartId'),'a sacola informa qual linha está mudando');
assert.ok(modal.includes('editItem(intent.editCartId, product, quantity, selectedAddons, orderNote, commercial)'),'a linha antiga é substituída de forma atômica');
assert.ok(modal.includes('if (!editItem(intent.editCartId')&&modal.includes('Sua sacola continua como estava.'),'falha não faz o cliente perder o item');
assert.ok(modal.includes('if (intent?.editCartId) return;'),'alterar não grava rascunho por cima');
assert.ok(modal.indexOf('if(!addOk)')<modal.indexOf('editItem(intent.editCartId'),'só troca depois de validar as escolhas');
console.log('Sacola: alterar item OK.');
