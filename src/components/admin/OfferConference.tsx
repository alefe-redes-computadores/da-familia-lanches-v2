import { Info, Sparkles } from "lucide-react";
import type { OfferCheck } from "@/lib/offerCheck";
import styles from "./OfferConference.module.css";

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Uma conferência dentro do próprio formulário: some quando não há nada a dizer. */
export function OfferConference({ check, previousPrice, reason, onReason }: { check: OfferCheck; previousPrice?: number; reason?: string; onReason?: (value: string) => void }) {
  const { equivalents, itemsSum, savingOverItems, previousAboveSum, unavailableItems, unlinkedItems, affectedCombos } = check;
  if (itemsSum === null && !equivalents.length && !unavailableItems.length && !unlinkedItems.length && !affectedCombos.length) return null;
  return (
    <section className={styles.box} aria-label="Conferência do Bão" data-testid="offer-conference">
      <strong><Sparkles size={16} aria-hidden="true" />Conferência do Bão</strong>
      {itemsSum !== null && <dl>
        <div><dt>Comprando separadamente</dt><dd>{money(itemsSum)}</dd></div>
        {savingOverItems !== null && <div data-tone={savingOverItems > 0 ? "good" : "warn"}><dt>{savingOverItems >= 0 ? "Economia real no combo" : "Mais caro que separados"}</dt><dd>{money(Math.abs(savingOverItems))}</dd></div>}
      </dl>}
      {unlinkedItems.length > 0 && <p data-tone="warn">Falta vincular na composição: {unlinkedItems.join(", ")}. Sem isso a soma dos itens não é calculada.</p>}
      {previousAboveSum && <div className={styles.note}><Info size={18} aria-hidden="true" /><p><b>Confira o preço anterior</b>{previousPrice ? money(previousPrice) : "Ele"} é maior que o valor dos itens separados. Mantenha só se foi um preço realmente praticado.</p></div>}
      {equivalents.map((o) => <p key={o.id} data-tone="warn">
        <b>{o.name}</b> tem a mesma composição e {o.difference === 0 ? "o mesmo preço" : `custa ${money(Math.abs(o.difference))} ${o.difference > 0 ? "a mais" : "a menos"}`} ({money(o.price)}). O cliente vê as duas.
      </p>)}
      {equivalents.length > 0 && onReason && <label><span>Por que manter as duas? <small>· opcional, só você vê</small></span><input maxLength={140} value={reason ?? ""} onChange={(event) => onReason(event.target.value)} placeholder="Ex.: uma é do iFood" /></label>}
      {unavailableItems.length > 0 && <p data-tone="warn">Item pausado nesta composição: {unavailableItems.join(", ")}.</p>}
      {affectedCombos.length > 0 && <p data-tone="warn">Pausar este item afeta {affectedCombos.length === 1 ? "1 oferta ativa" : `${affectedCombos.length} ofertas ativas`}: {affectedCombos.join(", ")}.</p>}
    </section>
  );
}
