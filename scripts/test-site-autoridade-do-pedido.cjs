/** F7: Cliente e Admin leem o mesmo pedido, e o Admin não transforma histórico não lido em zero. Laboratório: tools/lab-pedido. */
const assert = require('node:assert/strict'), fs = require('node:fs');
const read = (f) => fs.readFileSync(f, 'utf8');
const hook = read('src/hooks/useAdminOrders.ts'), page = read('src/app/admin/page.tsx');
assert.match(hook, /const \[historyReady, setHistoryReady\] = useState\(false\)/);
assert.equal((hook.match(/setHistoryReady\(true\)/g) || []).length, 2, 'só a leitura confirmada libera a contagem');
assert.match(hook, /if \(!reconnecting\) setHistoryError\(/, 'falha na primeira leitura aparece');
assert.match(page, /!ordersReady\|\|!historyReady\?"—":counts\.concluidos/);
assert.match(page, /historyReady \? counts\.concluidos : null/);
assert.match(page, /historyReady \? counts\.cancelados : null/);
// Uma só coleção e o mesmo campo de valor nas duas telas; a lista do cliente não aceita cópia do aparelho como confirmada.
assert.match(read('src/hooks/useCustomerOrders.ts'), /collection\(db,"Pedidos"\)/);
assert.match(hook, /collection\(db, "Pedidos"\)/);
assert.match(read('src/hooks/useCustomerOrders.ts'), /fromCache\|\|snapshot\.metadata\.hasPendingWrites/);
assert.match(hook, /snapshot\.metadata\.fromCache/);
console.log('ok autoridade do pedido e do histórico');
