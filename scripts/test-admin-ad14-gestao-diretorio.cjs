// AD14: Gestão como diretório em 3 grupos, sem perder nenhuma ferramenta existente.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const page = fs.readFileSync("src/app/admin/page.tsx", "utf8");
const css = fs.readFileSync("src/app/admin/admin.module.css", "utf8");
let n = 0;
const ok = (v, l) => { assert.ok(v, "AD14 " + l); n++; console.log("OK:", l); };

ok(/type Tab = "diretorio"/.test(page), "existe a tela de diretório");
for (const g of ["Comercial", "Operação", "Recursos e suporte"]) ok(page.includes(`["${g}", [`), "grupo " + g);
// Toda ferramenta que existia continua alcançável pelo diretório.
for (const [key, label] of [
  ["catalogo", "Cardápio"], ["campanhas", "Campanhas"], ["cupons", "Cupons"], ["fidelidade", "Fidelidade"],
  ["operacao", "Loja e horários"], ["agendamentos", "Agendamentos"], ["frete", "Entregas"],
  ["relatorios", "Relatórios"], ["gestao", "Saúde da operação"], ["cancelados", "Cancelados"],
  ["midia", "Central de mídia"], ["mensageria", "Mensageria"], ["notificacoes", "Notificações"], ["preferencias", "Preferências"],
]) ok(page.includes(`["${key}", "${label}",`), `item ${label}`);
ok(page.includes('setTab("diretorio")'), "botão Gestão abre o diretório");
ok(!/data-active=\{managementActive && tab !== "gestao"\} onClick=\{\(\) => \{ setTab\("operacao"\)/.test(page), "menu lateral não pula direto para Loja");
ok(page.includes('className={styles.directoryBack}'), "botão de voltar para a Gestão dentro das ferramentas");
ok(page.includes('managementActive && tab !== "diretorio" && ('), "seletor de ferramenta não aparece em cima do diretório");
ok(page.includes("<ChevronRight") && page.includes("aria-hidden=\"true\""), "setas decorativas escondidas de leitores de tela");
ok(css.includes(".directoryGroup button{") || css.includes(".directoryGroup button{width:100%"), "estilo do diretório");
ok(/\.directoryGroup button\{[^}]*min-height:56px/.test(css), "alvo de toque grande");
ok(!/\.directory[A-Za-z]*\{[^}]*font-size:(?:[0-9]|1[01])px/.test(css), "fonte mínima 12px");
ok(page.includes("className={styles.directoryStore}") && page.includes("setStoreQuickOpen(true)"), "cartão da loja no topo abre o controle rápido");
ok(!page.includes("Trocar ferramenta") && !page.includes("managementToolsOpen"), "botão Trocar ferramenta removido");
for (const hint of ["Agenda e funcionamento", "Comunicação com clientes", "Descontos e ofertas", "Imagens e materiais", "Diagnóstico e integrações"]) ok(page.includes(hint), "subtítulo: " + hint);
ok(css.includes(".directoryText small{") , "estilo do subtítulo");
ok(css.includes("directoryGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))"), "grade de 2 colunas (DV01)");
ok(page.includes('dfl-admin-density-v1') && page.includes('data-density={density}') && fs.readFileSync("src/components/admin/PreferencesAdmin.tsx","utf8").includes('role="radiogroup"'), "preferência de densidade Compacto/Confortável");
console.log("AD14 OK", n);
