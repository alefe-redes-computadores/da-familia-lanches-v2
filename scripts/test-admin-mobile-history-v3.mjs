import fs from "node:fs";
const read=p=>fs.readFileSync(p,"utf8");
// 26/12: o histórico passou a cursor em src/lib/server/adminHistory.ts (comportamento real: test-admin-history-cursor, no CI).
const hist=read("src/lib/server/adminHistory.ts"),api=read("src/app/api/admin/orders/route.ts"),hook=read("src/hooks/useAdminOrders.ts"),page=read("src/app/admin/page.tsx"),css=read("src/app/admin/admin.module.css");
const t=[
 ["métricas em quatro colunas",css.includes("grid-template-columns: repeat(4, minmax(0,1fr));")],
 ["sem remendo antigo",!css.includes("DFL ADMIN MOBILE + HISTORY FINAL") && !css.includes("MOBILE OPERATION STRIP V2")],
 ["fila ativa por status",api.includes('.where("status", "==", status)')],
 ["histórico sem amostra cega",!api.includes(".limit(80)") && !api.includes("statusSample")],
 ["leitura limitada",hist.includes("scanned < HISTORY_MAX_READS")],
 ["versão da autoridade informada",api.includes("authorityVersion: 13")],
];
let bad=false;for(const[n,o]of t){console.log(`${o?"OK":"ERRO"}: ${n}`);if(!o)bad=true}
if(bad)process.exit(1);
console.log("DFL ADMIN MOBILE + HISTORY V3 — CONTRATO OK");
