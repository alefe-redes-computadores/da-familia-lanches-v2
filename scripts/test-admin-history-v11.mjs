import fs from 'node:fs';
const route=fs.readFileSync('src/app/api/admin/orders/route.ts','utf8');
const page=fs.readFileSync('src/app/admin/page.tsx','utf8');
const hook=fs.readFileSync('src/hooks/useAdminOrders.ts','utf8');
const ok=(v,m)=>{if(!v)throw new Error('V11: '+m);console.log('OK',m)};
// 26/12: ordem pela criação, que não muda com o status (sem pular nem repetir entre páginas).
const hist=fs.readFileSync('src/lib/server/adminHistory.ts','utf8');
ok(hist.includes('.orderBy("data", "desc")')&&route.includes('readHistoryPage('),'histórico por cursor sem where composto');
ok(!route.includes('TERMINAL_STATUS_ALIASES.map(async (status)'), 'remove fanout por 9 aliases');
ok(hist.includes('found.length < HISTORY_PAGE_SIZE'), 'fallback legado bounded');
ok(hist.includes('scanned < HISTORY_MAX_READS'), 'scan bounded');
ok(page.includes('onClick={() => void refreshHistory()}>Tentar novamente'), 'retry chama refresh real');
ok(!page.includes('onClick={() => void loadMoreHistory()}>Tentar novamente'), 'retry não depende de hasMore');
ok(hook.includes('historyBusyRef'), 'trava de concorrência preservada');
console.log('DFL ADMIN HISTORY V11 — CONTRATO OK');
