import fs from "node:fs";
const r=p=>fs.readFileSync(p,"utf8"),ok=(v,m)=>{if(!v)throw new Error("V12: "+m);console.log("OK:",m)};
// 26/12: o catálogo terminal de 500 em memória foi substituído pelo cursor (test-admin-history-cursor, no CI).
const hist=r("src/lib/server/adminHistory.ts"),hook=r("src/hooks/useAdminOrders.ts"),page=r("src/app/admin/page.tsx");
ok(hist.includes("HISTORY_MAX_READS = 400"),"leitura limitada por página");
ok(hist.includes("isTerminal(data.status)"),"somente pedidos terminais");
ok(hist.includes('.orderBy("data", "desc")'),"ordem estável");
ok(hook.includes("historyCursorRef"),"cursor mantido em memória");
ok(hist.includes("HISTORY_PAGE_SIZE = 20"),"20 em 20");
ok(hook.includes("setHistoryHasMore(page.hasMore)"),"fim real");
ok(page.includes("Fim do histórico carregado."),"rodapé informa o fim");
console.log("DFL ADMIN HISTORY V12 — CONTRATO OK");
