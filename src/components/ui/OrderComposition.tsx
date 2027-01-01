import { CircleMinus, CirclePlus, MessageSquareText, ShieldCheck } from "lucide-react";
import { distinctName, composeOrder, moneyFromCents, unplacedPhrases, type CompositionItem } from "@/lib/orderComposition";
import styles from "./OrderComposition.module.css";

const money = (cents: number | null) => cents === null ? "Não registrado" : moneyFromCents(cents);
const summaryOf = (item: CompositionItem) => [
  item.sandwiches > 1 ? `${item.sandwiches} lanches` : "",
  item.drinks > 0 ? `${item.drinks === 1 ? "bebida inclusa" : `${item.drinks} bebidas inclusas`}` : "",
].filter(Boolean).join(" · ");

/** Composição contratada: o que o pedido gravou, com adicionais cobrados à vista e total preservado. */
export function OrderComposition({ order, tone = "light", totals = true, operational = false }: { order: unknown; tone?: "light" | "dark"; totals?: boolean; operational?: boolean }) {
  const view = composeOrder(order);
  if (!view.items.length) return <p className={styles.empty}>Itens não disponíveis neste registro antigo.{totals && view.totalCents !== null ? ` Total do pedido: ${moneyFromCents(view.totalCents)}.` : ""}</p>;
  return <div className={styles.composition} data-tone={tone}>
    <ul className={styles.items}>{view.items.map((item, index) => {
      const unplaced = unplacedPhrases(item);
      // Quando o preparo já mostra cada porção e o que ela custou, não se repete a lista de adicionais.
      const accounted = item.preparation.length > 0 && !unplaced.length && item.addons.every((addon) => addon.unitCents !== null);
      return <li key={`${item.name}-${index}`}>
      <div className={styles.line}><span><strong>{item.quantity}× {distinctName(view.items.map((entry) => entry.name), index)}</strong>{!item.components.length && summaryOf(item) && <small>{summaryOf(item)}</small>}</span><b>{money(item.addons.length ? item.baseLineCents : item.lineCents)}</b></div>
      {item.components.length > 0 && <p className={styles.parts}>{item.components.map((part) => `${part.quantity}× ${part.name}`).join(" · ")}</p>}
      {item.missingComponents > 0 && <p className={styles.gap}>Parte dos componentes deste item não ficou registrada.</p>}
      {item.preparation.length > 0 && <ul className={styles.preparation} aria-label={`Como preparar ${item.name}`}>
        {item.preparation.map((line) => <li key={line.key} data-kind={line.key === "same" ? "same" : line.units.length > 1 ? "group" : "unit"}>
          {line.key !== "same" && line.units.length === 1 && item.sandwiches > 1 && <i aria-hidden="true">{line.units[0]}</i>}
          <div>
            <strong>{line.title}</strong>
            {line.add.length > 0 && <span data-change="add"><CirclePlus size={15} aria-hidden="true" />{line.add.join(", ")}{line.units.length > 1 ? " em cada" : ""}</span>}
            {line.remove.length > 0 && <span data-change="remove"><CircleMinus size={15} aria-hidden="true" />Sem {line.remove.join(", ")}</span>}
            {accounted && line.portions > 0 && line.costCents !== null && <small>{line.portions} {line.portions === 1 ? "porção" : "porções"}{line.unitCents !== null && line.portions > 1 ? ` de ${moneyFromCents(line.unitCents)}` : ""} · + {moneyFromCents(line.costCents)}</small>}
          </div>
        </li>)}
        {unplaced.map((phrase) => <li key={phrase} data-kind="group"><div><strong>{phrase}</strong></div></li>)}
      </ul>}
      {item.addons.length > 0 && !accounted && <div className={styles.extras}>
        <p><CirclePlus size={16} aria-hidden="true" />Personalizações</p>
        {item.addons.map((addon) => <div className={styles.line} key={`${addon.id}-${addon.unitCents}`}>
          <span><strong>{addon.quantity * item.quantity}× {addon.name}</strong><small>{[item.preparation.length ? "" : addon.distribution?.text, addon.unitCents === null ? "preço não registrado" : `${moneyFromCents(addon.unitCents)}/un.`].filter(Boolean).join(" · ")}</small></span>
          <b>{money(addon.lineCents)}</b>
        </div>)}
      </div>}
      {operational && item.operationalRecord && <p className={styles.note}><MessageSquareText size={15} aria-hidden="true" /><span>Registrado pela loja: {item.operationalRecord}</span></p>}
      {item.note && <p className={styles.note}><MessageSquareText size={15} aria-label="Observação" /><span>{item.note}</span></p>}
    </li>;
    })}</ul>
    {view.items.some((item) => item.preparation.length) && <p className={styles.count}><span>Total para preparar</span><b>{view.items.reduce((sum, item) => sum + (item.sandwiches || 1) * item.quantity, 0)} lanches</b></p>}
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
