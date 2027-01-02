import fs from "node:fs";
const read=p=>fs.readFileSync(p,"utf8");
// 26/12: o histórico passou a cursor em src/lib/server/adminHistory.ts (comportamento real: test-admin-history-cursor, no CI).
const hist=read("src/lib/server/adminHistory.ts"),api=read("src/app/api/admin/orders/route.ts"),hook=read("src/hooks/useAdminOrders.ts"),page=read("src/app/admin/page.tsx"),css=read("src/app/admin/admin.module.css");
const t=[
 ["cronologia pela criação",hist.includes('.orderBy("data", "desc")')],
 ["cursor estável",hist.includes('.orderBy(FieldPath.documentId(), "desc")') && hist.includes("base.startAfter(value, cursor.id)")],
 ["páginas de 20",hist.includes("HISTORY_PAGE_SIZE = 20")],
 ["limite de leitura",hist.includes("scanned < HISTORY_MAX_READS")],
 ["erro com nova tentativa",page.includes("void refreshHistory()") && hook.includes("setHistoryError")],
 ["situação do cartão preservada",read("src/components/layout/OrderCard.tsx").includes("data-tone={statusAtual") && read("src/components/layout/OrderCard.tsx").includes("terminalTone")],
];
let bad=false;for(const[n,o]of t){console.log(`${o?"OK":"ERRO"}: ${n}`);if(!o)bad=true}
if(bad)process.exit(1);
console.log("DFL ADMIN HISTORY V7 — CONTRATO OK");
