import fs from "node:fs";
const h=fs.readFileSync("src/hooks/useAnalyticsReportsV2.ts","utf8"),r=fs.readFileSync("src/components/layout/RelatoriosAdmin.tsx","utf8");
const ok=(v,m)=>{if(!v)throw new Error("V13.3: "+m);console.log("OK",m)};
// Períodos fechados leem documento a documento; só "Tudo" lista a coleção, para não cortar o histórico em 366 dias.
ok(/getDoc\(doc\(db,"analytics_daily_v2",dk\(d\)\)\)/.test(h),"leitura direta por documento");
ok(h.split('getDocs(').length===2&&h.includes('history==="all"?getDocs('),"coleção inteira só em Tudo");
// Orçamento de leituras dos períodos fechados: 31 ou 61 documentos.
ok(/history==="double"\?61:31/.test(h),"orçamento 31/61 preservado");
ok(h.includes('getDoc(doc(db,"analytics_daily_v2",dk(d)))'),"analytics diário sem índice composto");
ok(!h.includes("orderBy(documentId()"),"query dependente de índice removida");
ok(r.includes("Consolidado temporariamente indisponível."),"erro técnico ocultado");
ok(!r.includes("Integração de relatórios: {persistentError}"),"detalhe Firestore não exposto");
console.log("DFL RELATÓRIOS V13.3 — CONTRATO OK");
