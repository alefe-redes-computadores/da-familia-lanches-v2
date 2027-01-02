"use strict";
// Variação explicada só com dias encerrados e sem atribuir causa.
const assert=require("node:assert/strict"),fs=require("node:fs");
const {compareReportPeriod:c}=require("./lib/ts-module-loader.cjs").loadTs("src/lib/reportComparison.ts");
const d=(dateKey,sales,revenue)=>({dateKey,sales,revenue});
const days=[d("2026-12-22",9,900),d("2026-12-21",2,100),d("2026-12-14",4,160)];
const r=c(days,"yesterday","2026-12-22");
assert.equal(r.detail,"R$ 60,00 a menos (−38%): 2 pedidos a menos e valor médio R$ 10,00 maior.");
assert.equal(c(days,"7d","2026-12-22").detail.startsWith("R$ 60,00 a menos"),true,"hoje fica de fora");
assert.equal(c(days,"today","2026-12-22"),null);
assert.equal(c(days,"30d","2026-12-22"),null,"sem 60 dias não compara");
assert.equal(c([d("2026-12-21",2,100)],"yesterday","2026-12-22"),null,"sem base não inventa variação");
assert(fs.readFileSync("src/components/layout/RelatoriosAdmin.tsx","utf8").includes("compareReportPeriod("));
console.log("OK: variação dos relatórios");

// Produto que mais mudou: só com diferença real, sem atribuir causa.
{const day=(dateKey,products)=>({dateKey,sales:2,revenue:100,products});
const out=c([day("2026-12-22",{Bitela:6,Trem:1}),day("2026-12-15",{Bitela:2,Trem:5})],"yesterday","2026-12-23");
assert.match(out.detail,/Mais subiu: Bitela \(\+4 un\.\)\. Mais caiu: Trem \(−4 un\.\)\./);
assert.doesNotMatch(c([day("2026-12-22",{Bitela:2}),day("2026-12-15",{Bitela:1})],"yesterday","2026-12-23").detail,/subiu|caiu/);}

// 30 dias: compara mês com mês quando o histórico cobre a janela anterior.
{const out=c([d("2026-12-20",10,500),d("2026-11-20",5,200),d("2026-10-25",1,20)],"30d","2026-12-23");
assert.equal(out.title,"Últimos 30 dias encerrados contra os 30 anteriores");assert.match(out.detail,/a mais/);
assert.equal(c([d("2026-12-20",10,500),d("2026-11-20",5,200)],"30d","2026-12-23"),null,"janela anterior pela metade não compara");}
