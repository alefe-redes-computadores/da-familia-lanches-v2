// AD02: navegação operacional fixa na parte de baixo no celular, sem perder nenhum botão.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const page = fs.readFileSync("src/app/admin/page.tsx", "utf8");
const css = fs.readFileSync("src/app/admin/admin.module.css", "utf8");
let n = 0; const ok = (v, l) => { assert.ok(v, "AD02 " + l); n++; console.log("OK:", l); };
const i = css.indexOf("DFL ADMIN AD02");
ok(i > 0, "bloco da barra inferior existe");
const blk = css.slice(i);
ok(/max-width: 820px/.test(blk), "só no celular/tablet; computador mantém a lateral");
ok(/\.operationBar \{[^}]*position: fixed( !important)?;[^}]*bottom: 0/.test(blk), "barra fixa embaixo");
ok(/env\(safe-area-inset-bottom\)/.test(blk), "respeita a área segura do celular");
ok(/z-index: 70/.test(blk) && !/z-index: (9[89]|1\d\d)/.test(blk), "fica abaixo das folhas de pedido (z 98/99)");
ok(/padding-bottom: calc\(86px/.test(blk), "conteúdo não fica escondido atrás da barra");
ok(/min-height: 56px/.test(blk), "alvo de toque grande");
ok(/#eec65e/.test(blk), "dourado só no item ativo");
for (const [t, label] of [["cozinha", "Cozinha"], ["agendados", "Agendados"], ["expedicao", "Expedição"], ["concluidos", "Histórico"]])
  ok(page.includes(`data-active={tab === "${t}"}`) && page.includes(`<span>${label}</span>`), "botão " + label);
ok(page.includes("data-active={managementActive}") && page.includes("<span>Gestão</span>"), "botão Gestão");
ok(page.includes('<nav className={styles.primaryNav} aria-label="Operação">'), "navegação com nome acessível");
ok(!/\{ ?font-size: ?(?:[0-9]|1[01])(?:\.\d+)?px/.test(blk), "fonte mínima 12px");
console.log("AD02 OK", n);
