// AD05: Histórico em cartões resumidos: valor, pagamento e botão Detalhes visíveis; ficha completa só ao tocar.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const tsx = fs.readFileSync("src/components/layout/OrderCard.tsx", "utf8");
const css = fs.readFileSync("src/components/layout/OrderCard.module.css", "utf8");
let n = 0; const ok = (v, l) => { assert.ok(v, "AD05 " + l); n++; console.log("OK:", l); };
// 22/12: cartão reescrito; protege-se o comportamento (valor visível, alvo de toque, letra legível), não um bloco de CSS.
ok(tsx.includes("terminal && !inspector && (") && tsx.includes("styles.historyFoot"), "rodapé do cartão terminal");
ok(tsx.includes('"Pix confirmado"') && tsx.includes('"Pix pendente"'), "situação do Pix no cartão");
ok(tsx.includes("paymentLabel(pedido.metodoPagamento)"), "outras formas de pagamento no cartão");
ok(tsx.includes('statusAtual !== "Cancelado" && isPixOrder(pedido)'), "pedido cancelado não mostra Pix como cobrança");
ok(tsx.includes('{isExpanded ? "Fechar" : "Detalhes"}'), "botão Detalhes / Fechar");
ok(tsx.includes("<strong>{formatBRL(total)}</strong>") && /\.summaryTotal \{[^}]*display:\s*flex/.test(css) && !/\.summaryTotal[^{]*\{[^}]*display:\s*none/.test(css), "valor do pedido aparece no cartão fechado");
// 28/12/2026 (regra do dono): Pix na entrega é recebido depois; no finalizado, só esse caso pendente, e só com a ficha aberta.
ok(tsx.includes('isPixOrder(pedido)&&(!terminal||(statusAtual==="Finalizado"&&!pixPaid(pedido)&&pixMomentOf(pedido)==="entrega"&&isExpanded))&&<AdminPixConfirmation'), "finalizado só confere Pix na entrega pendente");
ok(tsx.includes("toggleDetails"), "ficha completa abre ao tocar");
ok(/\.historyFoot \{[^}]*min-height: 44px/.test(css), "alvo de toque do botão Detalhes");
ok(!/font-size:\s*(?:[0-9]|1[01])(?:\.\d+)?px/.test(css), "fonte mínima 12px no cartão inteiro");
console.log("AD05 OK", n);
