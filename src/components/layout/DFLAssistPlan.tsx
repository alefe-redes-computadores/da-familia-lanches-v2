"use client";
import { DflQuantity } from "@/components/ui/form/DflQuantity";
import { useState } from "react";
import { Check, ShoppingBag, SlidersHorizontal, UtensilsCrossed } from "lucide-react";
import { CatalogThumb } from "@/components/ui/CatalogThumb";
import type { Product } from "@/data/products";
import { removalNote } from "@/lib/baoAdvisor";
import type { BaoQuote, BaoQuoteRow } from "@/lib/baoPlan";
import { useCartStore } from "@/store/cart.store";
import { useBaoMemory } from "@/store/baoSession";
import type { ProductIntent } from "@/store/ui";
import styles from "./DFLAssistPlan.module.css";

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const NONE: Record<string, number> = {};
const noteOf = (row: BaoQuoteRow) => removalNote([...row.removable, ...row.unconfirmed]);
const keyOf = (row: BaoQuoteRow) => `${row.product.id}|${noteOf(row)}`;
/** Precisa passar pela tela do produto: escolha obrigatória ou adicional com preço. */
const byHand = (row: BaoQuoteRow) => row.needsChoice || row.extra.length > 0;

function Thumb({ product }: { product: Product }) {
  return <span className={styles.thumb}>{product.image ? <CatalogThumb product={product} alt="" sizes="56px" /> : <UtensilsCrossed size={22} aria-hidden="true" />}</span>;
}

/** Seleção da conversa: o cliente confere, ajusta quantidades, desmarca e leva para a sacola oficial de uma vez.
 * Pedir de novo não duplica: o que esta conversa já colocou (e continua na sacola) não entra outra vez. */
export function BaoPlanCard({ quote, note, partial = false, onQuantity, onOpen }: {
  quote: BaoQuote;
  /** Ressalva do valor, junto do subtotal (ER32). */
  note?: string;
  /** Ainda falta escolher um item: o botão não pode dizer "tudo". */
  partial?: boolean;
  onQuantity?: (index: number, quantity: number) => void;
  onOpen: (product: Product, intent?: ProductIntent) => void;
}) {
  const items = useCartStore((state) => state.items);
  const addItem = useCartStore((state) => state.addItem);
  const [added, setAdded] = useBaoMemory<Record<string, number>>("planAdded", NONE);
  const [off, setOff] = useState<string[]>([]);
  const inCart = (row: BaoQuoteRow) => items.filter((item) => item.id === row.product.id && item.observation === noteOf(row) && !item.selectedAddons.length).reduce((sum, item) => sum + item.quantity, 0);
  const missingOf = (row: BaoQuoteRow) => Math.max(0, row.quantity - Math.min(added[keyOf(row)] ?? 0, inCart(row)));
  const chosen = quote.rows.filter((row) => !off.includes(keyOf(row)));
  const direct = chosen.filter((row) => !byHand(row));
  const pending = direct.reduce((sum, row) => sum + missingOf(row), 0);
  const total = chosen.reduce((sum, row) => sum + Math.round(row.total * 100), 0) / 100;
  const addAll = () => {
    const next = { ...added };
    for (const row of direct) {
      const missing = missingOf(row);
      if (!missing) continue;
      next[keyOf(row)] = Math.min(added[keyOf(row)] ?? 0, inCart(row)) + missing;
      addItem(row.product, missing, [], noteOf(row));
    }
    setAdded(next);
  };
  return <div className={styles.card}>
    <ul className={styles.rows}>{quote.rows.map((row, index) => {
      const key = keyOf(row), on = !off.includes(key), already = row.quantity - missingOf(row);
      return <li key={`${key}-${index}`} data-off={on ? undefined : "true"}>
        {quote.rows.length > 1 && <button type="button" className={styles.check} aria-pressed={on} aria-label={`${on ? "Desmarcar" : "Marcar"} ${row.product.name}`}
          onClick={() => setOff((current) => on ? [...current, key] : current.filter((item) => item !== key))}>{on && <Check size={15} strokeWidth={3} aria-hidden="true" />}</button>}
        <Thumb product={row.product} />
        <div className={styles.copy}>
          <strong>{row.product.name}</strong>
          <small>{money(row.unit)} cada</small>
          {row.removable.length > 0 && <small>Sem {row.removable.join(", ")}</small>}
          {row.unconfirmed.length > 0 && <small className={styles.warn}>Sem {row.unconfirmed.join(", ")}: vai como recado, a equipe confere</small>}
          {row.extra.length > 0 && <small>Com {row.extra.join(", ")}: escolha o adicional no item</small>}
          {already > 0 && !byHand(row) && <small className={styles.done}>{already} na sacola</small>}
        </div>
        <b className={styles.price}>{money(row.total)}</b>
        <div className={styles.controls}>
          {onQuantity && <DflQuantity label={`Quantidade de ${row.product.name}`} value={<output>{row.quantity}</output>} less={{ label: "Diminuir", disabled: row.quantity <= 1, onClick: () => onQuantity(index, row.quantity - 1) }} more={{ label: "Aumentar", disabled: row.quantity >= 30, onClick: () => onQuantity(index, row.quantity + 1) }} />}
          {!onQuantity && <span className={styles.units}>{row.quantity} un.</span>}
          <button type="button" className={styles.link} onClick={() => onOpen(row.product, { quantity: row.quantity, ...(row.removable.length ? { removed: row.removable } : {}), ...(row.unconfirmed.length ? { observation: removalNote(row.unconfirmed) } : {}), ...(row.extra[0] ? { addonTerm: row.extra[0] } : {}) })}>
            <SlidersHorizontal size={15} aria-hidden="true" />{byHand(row) ? "Escolher" : "Personalizar"}</button>
        </div>
      </li>;
    })}</ul>
    <div className={styles.total}><span>Subtotal</span><b>{money(total)}</b></div>
    {note && <p className={styles.caveat}>{note}</p>}
    {direct.length > 0 && <button type="button" className={styles.add} disabled={!pending} onClick={addAll}>
      {pending ? <><ShoppingBag size={18} aria-hidden="true" />{off.length ? "Adicionar selecionados à sacola" : !partial && (quote.rows.length > 1 || quote.units > 1) ? "Adicionar tudo à sacola" : "Adicionar à sacola"}</> : <><Check size={18} aria-hidden="true" />Já está na sacola</>}
    </button>}
  </div>;
}

/** Comparação lado a lado, com foto e preço do cardápio de agora. */
export function BaoCompareCards({ products, onOpen }: { products: readonly Product[]; onOpen: (product: Product) => void }) {
  return <div className={styles.compare} data-count={products.length}>{products.map((product) => <div key={product.id}>
    <span className={styles.photo}>{product.image ? <CatalogThumb product={product} alt={product.name} sizes="180px" /> : <UtensilsCrossed size={28} aria-hidden="true" />}</span>
    <strong>{product.name}</strong>
    <b>{money(product.price)}</b>
    <button type="button" onClick={() => onOpen(product)}>Escolher</button>
  </div>)}</div>;
}

/** ER29: a comparação evolui sem sair da conversa; barras e diferença só com preços publicados. */
export function BaoCompareDetail({ products }: { products: readonly Product[] }) {
  const top = Math.max(...products.map((product) => product.price));
  const sorted = [...products].sort((a, b) => a.price - b.price);
  const saving = sorted[sorted.length - 1].price - sorted[0].price;
  if (!(top > 0) || !(saving > 0)) return null;
  return <details className={styles.detail}><summary>Comparar melhor</summary>
    <div>{products.map((product) => <p key={product.id}><span>{product.name}</span><b>{money(product.price)}</b><i aria-hidden="true"><u style={{ width: `${Math.round((product.price / top) * 100)}%` }} /></i></p>)}
      <p className={styles.saving}><span>Economia escolhendo {sorted[0].name}</span><b>{money(saving)} · {Math.round((saving / top) * 100)}%</b></p></div>
  </details>;
}

/** ER30: muitas opções viram uma coleção que desliza, sem transformar a conversa numa lista sem fim. */
const FILTERS = [["Mais baratos", "quais são os lanches mais baratos?"], ["Com bacon", "quais lanches têm bacon?"], ["Para compartilhar", "quero um combo para compartilhar"]] as const;
export function BaoCollection({ products, contains, onOpen, onAsk }: { products: readonly Product[]; contains?: string; onOpen: (product: Product) => void; /** Atalhos só na resposta mais recente. */ onAsk?: (question: string) => void }) {
  return <div className={styles.collection}>
    <ul aria-label="Opções do cardápio">{products.map((product) => <li key={product.id}>
      <span className={styles.photo}>{product.image ? <CatalogThumb product={product} alt={product.name} sizes="150px" /> : <UtensilsCrossed size={28} aria-hidden="true" />}</span>
      <strong>{product.name}</strong>
      <b>{money(product.price)}</b>
      {contains && <small>Contém {contains}</small>}
      <button type="button" onClick={() => onOpen(product)} aria-label={`${product.category === "bebidas" ? "Escolher" : "Personalizar"} ${product.name}`}>{product.category === "bebidas" ? "Escolher" : "Personalizar"}</button>
    </li>)}</ul>
    {products.length > 2 && <p aria-hidden="true">Deslize para ver as opções.</p>}
    {onAsk && <div className={styles.filters} role="group" aria-label="Refinar as opções">{FILTERS.filter(([label]) => label.toLowerCase() !== `com ${contains}`.toLowerCase()).map(([label, question]) => <button type="button" key={label} onClick={() => onAsk(question)}>{label}</button>)}</div>}
  </div>;
}
