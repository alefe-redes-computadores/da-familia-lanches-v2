import { Sparkles } from "lucide-react";
import type { OfferCheck } from "@/lib/offerCheck";
import styles from "./OfferConference.module.css";

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Uma conferência dentro do próprio formulário: some quando não há nada a dizer. */
export function OfferConference({ check }: { check: OfferCheck }) {
  const { equivalents, itemsSum, savingOverItems, previousAboveSum, unavailableItems, unlinkedItems, affectedCombos } = check;
  if (itemsSum === null && !equivalents.length && !unavailableItems.length && !unlinkedItems.length && !affectedCombos.length) return null;
  return (
    <section className={styles.box} aria-label="Conferência do Bão" data-testid="offer-conference">
      <strong><Sparkles size={16} aria-hidden="true" />Conferência do Bão</strong>
      {itemsSum !== null && <dl>
        <div><dt>Itens comprados separados</dt><dd>{money(itemsSum)}</dd></div>
        {savingOverItems !== null && <div data-tone={savingOverItems > 0 ? "good" : "warn"}><dt>{savingOverItems >= 0 ? "Economia sobre avulsos" : "Mais caro que avulsos"}</dt><dd>{money(Math.abs(savingOverItems))}</dd></div>}
      </dl>}
      {unlinkedItems.length > 0 && <p data-tone="warn">Falta vincular na composição: {unlinkedItems.join(", ")}. Sem isso a soma dos itens não é calculada.</p>}
      {previousAboveSum && <p data-tone="warn">O preço anterior é maior que a soma dos itens. Se esse preço foi praticado antes, mantenha; se a ideia é mostrar a economia, use a soma.</p>}
      {equivalents.map((o) => <p key={o.id} data-tone="warn">
        <b>{o.name}</b> tem a mesma composição e {o.difference === 0 ? "o mesmo preço" : `custa ${money(Math.abs(o.difference))} ${o.difference > 0 ? "a mais" : "a menos"}`} ({money(o.price)}). O cliente vê as duas.
      </p>)}
      {unavailableItems.length > 0 && <p data-tone="warn">Item pausado nesta composição: {unavailableItems.join(", ")}.</p>}
      {affectedCombos.length > 0 && <p data-tone="warn">Pausar este item afeta {affectedCombos.length === 1 ? "1 oferta ativa" : `${affectedCombos.length} ofertas ativas`}: {affectedCombos.join(", ")}.</p>}
    </section>
  );
}
