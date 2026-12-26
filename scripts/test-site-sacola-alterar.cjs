'use strict';
// Alterar uma linha da sacola substitui o item (não duplica) e nunca vale para oferta promocional.
const assert=require('node:assert/strict'),fs=require('node:fs');
const cart=fs.readFileSync('src/components/ui/CartModal.tsx','utf8'),modal=fs.readFileSync('src/components/ui/ProductDetailsModal.tsx','utf8');
assert.ok(cart.includes('item.upsellSourceId || !catalogConfirmed) return null'),'oferta e cardápio não confirmado não são alteráveis');
assert.ok(cart.includes('editCartId: item.cartId'),'a sacola informa qual linha está mudando');
assert.ok(modal.includes('if (original) removeItem(original.cartId);'),'a linha antiga sai antes da nova');
assert.ok(modal.includes('restoreItem(original)'),'falha não faz o cliente perder o item');
assert.ok(modal.includes('if (intent?.editCartId) return;'),'alterar não grava rascunho por cima');
assert.ok(modal.indexOf('if(!addOk)')<modal.indexOf('if (original) removeItem'),'só troca depois de validar as escolhas');
console.log('Sacola: alterar item OK.');
