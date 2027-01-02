import fs from "node:fs";
const read=p=>fs.readFileSync(p,"utf8");
// 26/12: o histórico passou a cursor em src/lib/server/adminHistory.ts (comportamento real: test-admin-history-cursor, no CI).
const hist=read("src/lib/server/adminHistory.ts"),api=read("src/app/api/admin/orders/route.ts"),hook=read("src/hooks/useAdminOrders.ts"),page=read("src/app/admin/page.tsx"),css=read("src/app/admin/admin.module.css");
const t=[
 ["paginação por cursor",api.includes("readHistoryPage(") && hist.includes("startAfter")],
 ["páginas de 20",hist.includes("HISTORY_PAGE_SIZE = 20")],
 ["sem amostra cega",!api.includes("statusSample") && !api.includes(".limit(80)")],
 ["busca por identificador",api.includes("searchHistoryIdentifier")],
 ["carregar mais sob pedido",page.includes("Carregar mais 20 pedidos") && page.includes("loadMoreHistory()")],
];
let bad=false;for(const[n,o]of t){console.log(`${o?"OK":"ERRO"}: ${n}`);if(!o)bad=true}
if(bad)process.exit(1);
console.log("DFL ADMIN HISTORY FINAL V6 — CONTRATO OK");
