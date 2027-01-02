'use strict';
// R16 (histórico com zero finalizados): pedido gravado como "Entregue" não pode sumir das listas.
const assert = require('node:assert');
const fs = require('node:fs');
const { loadTs } = require('./lib/ts-module-loader.cjs');
const { normalizarStatus } = loadTs('src/lib/orderUtils.ts');

for (const s of ['Entregue', 'entregue', 'ENTREGUE', 'Pedido entregue']) assert.strictEqual(normalizarStatus(s), 'Finalizado', s);
for (const s of ['Saiu para Entrega', 'saiu para entrega', 'Em rota de entrega']) assert.strictEqual(normalizarStatus(s), 'Saiu para Entrega', s);
assert.strictEqual(normalizarStatus('Pendente'), 'Pendente');

// A consulta do cliente e a do Admin procuram a grafia gravada no banco: precisam incluir a antiga.
const hook = fs.readFileSync('src/hooks/useCustomerOrders.ts', 'utf8');
assert.match(hook, /TERMINAL_STATUSES=\[[^\]]*"Entregue"/);
const route = fs.readFileSync('src/app/api/admin/orders/route.ts', 'utf8');
assert.match(route, /normalized\.includes\("entregue"\)/);
console.log('OK: histórico reconhece a grafia antiga "Entregue"');
