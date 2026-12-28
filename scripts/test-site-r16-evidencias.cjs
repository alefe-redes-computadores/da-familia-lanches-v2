// R16 (evidências do Muse, 28/12): pedido antigo gravado como "Entregue" conta como concluído em todas as contas,
// o atalho leva até a parte prometida e a busca não aponta para algo que não está na tela.
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

const list = (file) => [...read(file).match(/const isFinal=[^\n]*?\[([^\]]+)\]/)[1].matchAll(/"([a-z]+)"/g)].map((m) => m[1]).sort();
assert.deepEqual(list('src/hooks/useAnalyticsReportsV2.ts'), list('src/lib/analytics/server/projector.ts'), 'relatório no aparelho e no servidor contam os mesmos estados');
assert(list('src/hooks/useAnalyticsReportsV2.ts').includes('entregue'));

for (const file of ['src/app/api/customer/order-summary/route.ts', 'src/lib/rewards.ts', 'src/lib/integration/server/reversePersistence.ts']) {
  assert(/"in",\s*\["Finalizado",\s*"Entregue"\]/.test(read(file)), `${file}: fidelidade conta "Entregue"`);
  assert(!/"==",\s*"Finalizado"\)/.test(read(file)), `${file}: sem contagem só pela grafia atual`);
}
const summary = read('src/app/api/customer/order-summary/route.ts');
assert(summary.includes('data.spellingsCounted === true') && summary.includes('spellingsCounted: true'), 'recontagem acontece uma única vez');
assert(summary.includes('completedOrders: Math.max(completed.data().count, Number(data.completedOrders) || 0)'), 'recontagem nunca tira pedido do cliente');

const switcher = read('src/components/admin/AdminQuickSwitcher.tsx');
assert(switcher.includes('anchor:"pref-team"') && switcher.includes('if (entry.anchor) scrollWhenReady(entry.anchor);'), '"Equipe e acesso" abre na equipe');
assert(read('src/components/admin/PreferencesAdmin.tsx').includes('id="pref-team"'));
assert(read('src/app/HomeView.tsx').includes('aria-controls={search.trim() ? "dfl-search-results" : undefined}'), 'busca só aponta para resultados existentes');
console.log('ok R16 evidencias');
