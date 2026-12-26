import fs from "node:fs";
const r=fs.readFileSync("src/app/api/admin/orders/route.ts","utf8");
const c=fs.readFileSync("src/app/admin/admin.module.css","utf8");
// 26/12: o histórico passou a cursor em src/lib/server/adminHistory.ts (comportamento real: test-admin-history-cursor, no CI).
const hist=fs.readFileSync("src/lib/server/adminHistory.ts","utf8");
const tests=[
 ["fila ativa por status",r.includes('.where("status", "==", status)') && r.includes("readActiveOrders")],
 ["somente pedidos terminais",r.includes("readHistoryPage(") && r.includes('["Finalizado", "Cancelado"].includes(looseStatus(status))')],
 ["varredura por ID só com pedido sem data",hist.includes("!(await hasUndated(orders))")],
 ["sem scan legado 50",!r.includes("HISTORY_SCAN_SIZE")],
 ["teto de leituras por página",hist.includes("scanned < HISTORY_MAX_READS")],
 ["cursor verdadeiro",hist.includes("hasMore: cursor !== null")],
 ["mobile 4 colunas",c.includes("repeat(4,minmax(0,1fr))")],
 ["filtros rolam no celular",/\.filters\{[^}]*overflow-x:auto/.test(c)],
];
let fail=false;
for(const [n,ok] of tests){console.log(`${ok?"OK":"ERRO"}: ${n}`);if(!ok)fail=true}
if(fail)process.exit(1);
console.log("\nDFL ADMIN HISTORY V2 — CONTRATO OK");
