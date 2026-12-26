import fs from "node:fs";

const read = (p) => fs.readFileSync(p, "utf8");
const ok = (value, message) => {
  if (!value) throw new Error(`V27: ${message}`);
};

const page = read("src/app/admin/page.tsx");
const css = read("src/app/admin/admin.module.css");
const card = read("src/components/layout/OrderCard.tsx");
const cardCss = read("src/components/layout/OrderCard.module.css");
const hook = read("src/hooks/useAdminOrders.ts");
const pulse = read("src/components/admin/OrderPulse.tsx");
const pulseCss = read("src/components/admin/OrderPulse.module.css");

ok(page.includes("const queueContext ="), "contexto inteligente da fila");
ok(page.includes("onPriority={") && pulse.includes("onClick={onPriority}"), "prioridade abre o pedido");
ok(page.includes("queueContext.detail"), "descrição contextual da fila");
ok(page.includes("emptyIcon"), "estado vazio contextual");
ok(card.includes("styles.summaryMain") && card.includes("styles.summaryTotal"), "resumo com cliente e valor");
ok(card.includes("fulfillmentLabel"), "modalidade destacada");
ok(card.includes("itemCount"), "contagem de itens central");
ok(css.includes("position: sticky"), "navegação sticky mobile");
ok(pulseCss.includes("repeat(4, minmax(0, 1fr))"), "contagens cabem em uma linha no celular");
ok(/\.actions \.primary \{[^}]*min-height: 48px/.test(cardCss), "ação principal com alvo de toque");
ok((hook.match(/onSnapshot\s*\(/g) || []).length === 1, "listener único preservado");
ok(page.includes('searchParams.get("order")'), "deep-link interno preservado");
ok(card.includes("Abrir no Entregas"), "ponte DFL Entregas preservada");

console.log("V27 ADMIN FINAL EXPERIENCE — ZERO ERROS");
