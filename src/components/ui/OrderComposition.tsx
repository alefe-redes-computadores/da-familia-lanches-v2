import { CirclePlus, ShieldCheck } from "lucide-react";
import { composeOrder, moneyFromCents, type CompositionItem } from "@/lib/orderComposition";
import styles from "./OrderComposition.module.css";

const money = (cents: number | null) => cents === null ? "Não registrado" : moneyFromCents(cents);
const summaryOf = (item: CompositionItem) => [
  item.sandwiches > 1 ? `${item.sandwiches} lanches` : "",
  item.drinks > 0 ? `${item.drinks === 1 ? "bebida inclusa" : `${item.drinks} bebidas inclusas`}` : "",
].filter(Boolean).join(" · ");

/** Composição contratada: o que o pedido gravou, com adicionais cobrados à vista e total preservado. */
export function OrderComposition({ order, tone = "light", totals = true }: { order: unknown; tone?: "light" | "dark"; totals?: boolean }) {
  const view = composeOrder(order);
  if (!view.items.length) return <p className={styles.empty}>Itens não disponíveis neste registro antigo.{totals && view.totalCents !== null ? ` Total do pedido: ${moneyFromCents(view.totalCents)}.` : ""}</p>;
  return <div className={styles.composition} data-tone={tone}>
    <ul className={styles.items}>{view.items.map((item, index) => <li key={`${item.name}-${index}`}>
      <div className={styles.line}><span><strong>{item.quantity}× {item.name}</strong>{summaryOf(item) && <small>{summaryOf(item)}</small>}</span><b>{money(item.addons.length ? item.baseLineCents : item.lineCents)}</b></div>
      {item.components.length > 0 && <p className={styles.parts}>{item.components.map((part) => `${part.quantity}× ${part.name}`).join(", ")}</p>}
      {item.missingComponents > 0 && <p className={styles.gap}>Parte dos componentes deste item não ficou registrada.</p>}
      {item.addons.length > 0 && <div className={styles.extras}>
        <p><CirclePlus size={16} aria-hidden="true" />Personalizações</p>
        {item.addons.map((addon) => <div className={styles.line} key={`${addon.id}-${addon.unitCents}`}>
          <span><strong>{addon.quantity * item.quantity}× {addon.name}</strong><small>{[addon.distribution?.text, addon.unitCents === null ? "preço não registrado" : `${moneyFromCents(addon.unitCents)}/un.`].filter(Boolean).join(" · ")}</small></span>
          <b>{money(addon.lineCents)}</b>
        </div>)}
      </div>}
      {item.note && <p className={styles.note}><strong>Observação</strong><span>{item.note}</span></p>}
    </li>)}</ul>
    {totals && <>
      <dl className={styles.totals}>
        {view.productsCents !== null && <div><dt>Produtos</dt><dd>{moneyFromCents(view.productsCents)}</dd></div>}
        {view.addonsCents !== null && view.addonsCents > 0 && <div><dt>Adicionais</dt><dd>{moneyFromCents(view.addonsCents)}</dd></div>}
        {view.delivery.kind !== "pickup" && <div><dt>Entrega</dt><dd>{view.delivery.kind === "free" ? "Grátis" : view.delivery.kind === "charged" ? moneyFromCents(view.delivery.cents) : "Não informada"}</dd></div>}
        {view.discountCents > 0 && <div><dt>Desconto{view.coupon ? ` (${view.coupon})` : ""}</dt><dd>−{moneyFromCents(view.discountCents)}</dd></div>}
        {view.unexplainedCents !== 0 && <div data-gap="true"><dt>Diferença não detalhada no registro</dt><dd>{view.unexplainedCents < 0 ? "−" : ""}{moneyFromCents(Math.abs(view.unexplainedCents))}</dd></div>}
        <div data-total="true"><dt>Total do pedido</dt><dd>{money(view.totalCents)}</dd></div>
      </dl>
      <p className={styles.kept}><ShieldCheck size={16} aria-hidden="true" />Valores gravados quando o pedido foi feito.</p>
    </>}
  </div>;
}
