// AD13: Relatórios começam pelas respostas (4 números) e depois os gráficos.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const r = fs.readFileSync("src/components/layout/RelatoriosAdmin.tsx", "utf8");
const css = fs.readFileSync("src/components/layout/RelatoriosAdmin.module.css", "utf8");
let n = 0; const ok = (v, l) => { assert.ok(v, "AD13 " + l); n++; console.log("OK:", l); };
const i = (t) => r.indexOf(t);
// R15 S08: o escopo ficou no rótulo (só concluídos).
for (const t of ["<span>Faturamento</span>", "<span>Pedidos concluídos</span>", "<span>Ticket médio</span>", "<span>Cancelamentos</span>"]) ok(i(t) > 0, "cartão " + t);
ok(i("<span>Cancelamentos</span>") < i("<h3>Vendas por dia</h3>"), "números vêm antes dos gráficos");
ok(i("<h3>Vendas por dia</h3>") < i("<h3>Faturamento por forma</h3>") && i("<h3>Faturamento por forma</h3>") < i("<h3>Mais vendidos</h3>"), "ordem: vendas, pagamentos, mais vendidos");
ok(i("<h3>Mais vendidos</h3>") < i("<h3>Composição das vendas</h3>"), "composição vai para o fim");
ok(r.includes("Consolidado Site + Entregas") && r.includes("Modo parcial · somente Site"), "aviso de fonte dos dados preservado");
ok(r.includes("Consolidado temporariamente indisponível."), "aviso de falha preservado");
// 27/12/2026: "materializada" era termo técnico; o estado vazio da origem agora fala em linguagem humana.
ok(r.includes("Ver todos os") && r.includes("Ainda não há pedidos com origem registrada"), "ranking e origem preservados");
for (const p of ["today", "yesterday", "7d", "30d", "all"]) ok(r.includes(`"${p}"`), "período " + p);
ok(r.includes("nos pedidos carregados"), "cancelamentos dizem de onde vêm");
ok(css.includes(".answers{") && !/\.answers[^{]*\{[^}]*font-size:(?:[0-9]|1[01])px/.test(css), "estilo e fonte mínima 12px");
console.log("AD13 OK", n);
