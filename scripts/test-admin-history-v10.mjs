import fs from 'node:fs';
const read=p=>fs.readFileSync(p,'utf8');
const api=read('src/app/api/admin/orders/route.ts');
const hook=read('src/hooks/useAdminOrders.ts');
const card=read('src/components/layout/OrderCard.tsx');
const page=read('src/app/admin/page.tsx');
const css=read('src/app/admin/admin.module.css');
const ok=(v,m)=>{if(!v)throw new Error(`V10: ${m}`)};
// 26/12: o histórico ordena pela criação (cursor estável), não pela transição de status.
ok(api.includes('readHistoryPage(')&&read('src/lib/server/adminHistory.ts').includes('.orderBy("data", "desc")'),'histórico sem ordem estável');
ok(api.includes('authorityVersion: 13'),'versão da autoridade não informada');
ok(hook.includes('historyBusyRef'),'trava anti-loop ausente');
ok(!hook.includes('[currentUser, historyLoading, publish]'),'refresh ainda depende de historyLoading');
ok(card.includes('customer.name'),'fallback de nome legado ausente');
ok(card.includes('!inspector && !terminal'),'botão Detalhes terminal ainda presente');
ok(page.includes('styles.historyCount'),'contador premium ausente');
ok(css.includes('.historyCount'),'CSS do contador ausente');
console.log('DFL ADMIN HISTORY V10 — CONTRATO OK');
