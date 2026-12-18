// AD05: Histórico em cartões resumidos: valor, pagamento e botão Detalhes visíveis; ficha completa só ao tocar.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const tsx = fs.readFileSync("src/components/layout/OrderCard.tsx", "utf8");
const css = fs.readFileSync("src/components/layout/OrderCard.module.css", "utf8");
let n = 0; const ok = (v, l) => { assert.ok(v, "AD05 " + l); n++; console.log("OK:", l); };
const i = css.indexOf("DFL ADMIN AD05"); ok(i > 0, "bloco de estilo do histórico");
const blk = css.slice(i);
ok(tsx.includes("terminal && !inspector ?") && tsx.includes("styles.historyFoot"), "rodapé do cartão terminal");
ok(tsx.includes('"Pix confirmado"') && tsx.includes('"Pix pendente"'), "situação do Pix no cartão");
ok(tsx.includes("paymentLabel(pedido.metodoPagamento)"), "outras formas de pagamento no cartão");
ok(tsx.includes('statusAtual !== "Cancelado" && isPixOrder(pedido)'), "pedido cancelado não mostra Pix como cobrança");
ok(tsx.includes('{isExpanded ? "Fechar" : "Detalhes"}'), "botão Detalhes / Fechar");
ok(/summaryTotal[^{]*\{display:block/.test(blk), "valor do pedido volta a aparecer no cartão fechado");
ok(!tsx.includes("AdminPixConfirmation key={pedido.id} order={pedido}/>}\n") || tsx.includes("isPixOrder(pedido)&&!terminal&&<AdminPixConfirmation"), "sem Conferir Pix em pedido finalizado");
ok(tsx.includes("toggleDetails"), "ficha completa abre ao tocar");
ok(/min-height:40px/.test(blk), "alvo de toque do botão Detalhes");
ok(!/font-size:(?:[0-9]|1[01])px/.test(blk), "fonte mínima 12px");
console.log("AD05 OK", n);
