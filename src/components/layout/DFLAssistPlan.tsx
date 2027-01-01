"use client";
import { DflQuantity } from "@/components/ui/form/DflQuantity";
import { type ReactNode, useState } from "react";
import { Check, ShoppingBag, SlidersHorizontal, UtensilsCrossed } from "lucide-react";
import { CatalogThumb } from "@/components/ui/CatalogThumb";
import type { Product } from "@/data/products";
import { BaoLeftover, BaoMoney } from "@/components/ui/bao/BaoKit";
import { BaoProduct, BaoTile } from "@/components/ui/bao/BaoProduct";
import { BaoMark } from "@/components/ui/bao/BaoSelect";
import { removalNote } from "@/lib/baoAdvisor";
import { baoIngredientList } from "@/lib/baoConversation";
import { baoSummary } from "@/lib/baoResponse";
import type { BaoQuote, BaoQuoteRow } from "@/lib/baoPlan";
import { useCartStore } from "@/store/cart.store";
import { useBaoMemory } from "@/store/baoSession";
import type { ProductIntent } from "@/store/ui";
import styles from "./DFLAssistPlan.module.css";

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const NONE: Record<string, number> = {};
const noteOf = (row: BaoQuoteRow) => removalNote([...row.removable, ...row.unconfirmed]);
const keyOf = (row: BaoQuoteRow) => `${row.product.id}|${row.unitKeys?.join(",") ?? ""}|${noteOf(row)}|${row.addons.map((addon) => addon.id).join()}`;
/** Precisa passar pela tela do produto: escolha obrigatória ou adicional com preço. */
// Adicional em combo também: na tela o cliente diz em qual lanche vai.
const byHand = (row: BaoQuoteRow) => row.needsChoice || row.extra.length > 0 || row.without.length > 0 || Boolean(row.product.bundleItems?.length && row.addons.length);

function Thumb({ product }: { product: Product }) {
  return product.image ? <CatalogThumb product={product} alt="" sizes="52px" /> : <UtensilsCrossed size={22} aria-hidden="true" />;
}

/** Seleção da conversa: o cliente confere, ajusta quantidades, desmarca e leva para a sacola oficial de uma vez.
 * Pedir de novo não duplica: o que esta conversa já colocou (e continua na sacola) não entra outra vez. */
export function BaoPlanCard({ quote, note, partial = false, onQuantity, onOpen, budget = null, previous = null, onBudget, people = null, delivery = false, coverage, complete, proceed }: {
  quote: BaoQuote;
  /** Ressalva do valor, junto do subtotal (ER32). */
  note?: string;
  /** Ainda falta escolher um item: o botão não pode dizer "tudo". */
  partial?: boolean;
  onQuantity?: (index: number, quantity: number) => void;
  onOpen: (product: Product, intent?: ProductIntent) => void;
  /** Orçamento da simulação: conta, sobra e ajuste direto no cartão. */
  budget?: number | null;
  /** Total antes da última troca. */
  previous?: number | null;
  onBudget?: (value: number) => void;
  people?: number | null;
  delivery?: boolean;
  /** Montagem para grupo: o que ela cobre, dito no primeiro item. */
  coverage?: string;
  /** O que ainda dá para acrescentar, antes da ação principal. */
  complete?: ReactNode;
  /** Ação principal da montagem: leva para a sacola e abre para revisar. */
  proceed?: () => void;
}) {
  const items = useCartStore((state) => state.items);
  const addItem = useCartStore((state) => state.addItemExact);
  const [transferError, setTransferError] = useState("");
  const [added, setAdded] = useBaoMemory<Record<string, number>>("planAdded", NONE);
  const [off, setOff] = useState<string[]>([]);
  // Na simulação, o cartão é leitura; marcar, mudar quantidade e personalizar aparecem em "Ajustar itens".
  const [editing, setEditing] = useState(false);
  const open = budget === null || editing || quote.rows.some(byHand);
  const inCart = (row: BaoQuoteRow) => items.filter((item) => item.id === row.product.id && item.observation === noteOf(row) && item.selectedAddons.map((addon) => addon.id).sort().join() === row.addons.map((addon) => addon.id).sort().join()).reduce((sum, item) => sum + item.quantity, 0);
  const missingOf = (row: BaoQuoteRow) => Math.max(0, row.quantity - Math.min(added[keyOf(row)] ?? 0, inCart(row)));
  const chosen = quote.rows.filter((row) => !off.includes(keyOf(row)));
  const direct = chosen.filter((row) => !byHand(row));
  const requiresReview = chosen.some(byHand);
  const pending = direct.reduce((sum, row) => sum + missingOf(row), 0);
  const total = chosen.reduce((sum, row) => sum + Math.round(row.total * 100), 0) / 100;
  const addAll = () => {
    const next = { ...added };
    const failures: string[] = [];
    for (const row of direct) {
      const missing = missingOf(row);
      if (!missing) continue;
      if (!addItem(row.product, missing, row.addons, noteOf(row))) {
        failures.push(row.product.name);
        continue;
      }
      next[keyOf(row)] = Math.min(added[keyOf(row)] ?? 0, inCart(row)) + missing;
    }
    setAdded(next);
    setTransferError(failures.length ? `Não consegui adicionar a quantidade inteira de ${failures.join(", ")}. Confira a sacola.` : "");
    return failures.length === 0;
  };
  return <div className={styles.card}>
    <ul className={styles.rows}>{quote.rows.map((row, index) => {
      const key = keyOf(row), on = !off.includes(key), already = row.quantity - missingOf(row);
      return <li key={`${key}-${index}`} data-off={on ? undefined : "true"}>
        <BaoProduct variant="item" media={<Thumb product={row.product} />} title={row.product.name} price={money(row.total)}
          lead={open && quote.rows.length > 1 ? <button type="button" className={styles.check} aria-pressed={on} aria-label={`${on ? "Desmarcar" : "Marcar"} ${row.product.name}`}
            onClick={() => setOff((current) => on ? [...current, key] : current.filter((item) => item !== key))}><BaoMark on={on} /></button> : undefined}
          notes={<>
            <small>{!open && coverage && quote.rows.length === 1 ? coverage : open ? `${money(row.unit)} cada` : row.quantity > 1 ? `${row.quantity} × ${money(row.unit)}` : baoSummary(row.product)}</small>
            {row.removable.length > 0 && <small>{row.product.bundleItems?.length ? "Retiradas selecionadas: " : "Sem "}{row.removable.join(", ")}</small>}
            {!!row.unitReview?.length && <small className={styles.warn}>Escolha em quais lanches retirar {row.unitReview.join(", ")}.{row.quantity>1 ? " Personalize uma unidade do combo de cada vez." : ""}</small>}
            {row.unconfirmed.length > 0 && <small className={styles.warn}>Sem {row.unconfirmed.join(", ")}: vai como recado, a equipe confere</small>}
            {row.addons.length > 0 && <small>Com {row.addons.map((addon) => `${addon.name.toLocaleLowerCase("pt-BR")} (+ ${money(addon.price)})`).join(", ")}</small>}
            {row.extra.length > 0 && <small>Não incluí {row.extra.join(", ")}: confira os adicionais disponíveis no item</small>}
            {already > 0 && !byHand(row) && <small className={styles.done}>{already} na sacola</small>}
          </>}>
          {open && <div className={styles.controls}>
          {onQuantity && <DflQuantity label={`Quantidade de ${row.product.name}`} value={<output>{row.quantity}</output>} less={{ label: "Diminuir", disabled: row.quantity <= 1, onClick: () => onQuantity(index, row.quantity - 1) }} more={{ label: "Aumentar", disabled: row.quantity >= 30, onClick: () => onQuantity(index, row.quantity + 1) }} />}
          {!onQuantity && <span className={styles.units}>{row.quantity} un.</span>}
          <button type="button" className={styles.link} onClick={() => {
            const exactCart = items.find((item) => item.id === row.product.id && item.observation === noteOf(row) && item.selectedAddons.map((addon) => addon.id).sort().join() === row.addons.map((addon) => addon.id).sort().join());
            const sameProductCart = exactCart ?? (items.filter((item) => item.id === row.product.id).length === 1 && quote.rows.filter((r) => r.product.id === row.product.id).length === 1 ? items.find((item) => item.id === row.product.id) : undefined);
            onOpen(row.product, { quantity: row.unitReview?.length && row.quantity>1 ? 1 : row.quantity, ...(sameProductCart ? { editCartId: sameProductCart.cartId } : {}), ...(row.product.bundleItems?.length ? { unitKeys: row.unitKeys ?? [] } : row.removable.length ? { removed: row.removable } : {}), ...(row.unconfirmed.length ? { observation: removalNote(row.unconfirmed) } : {}), ...(row.addons.length ? { addonIds: row.addons.map((addon) => addon.id) } : {}), ...(row.extra[0] ? { addonTerm: row.extra[0] } : {}) });
          }}>
            <SlidersHorizontal size={15} aria-hidden="true" />{byHand(row) ? "Escolher" : "Personalizar"}</button>
          </div>}
        </BaoProduct>
      </li>;
    })}</ul>
    {/* A cobertura do grupo é da montagem inteira: num item só, fica nele; em vários, à parte. */}
    {!open && coverage && quote.rows.length > 1 && <p className={styles.coverage}>{coverage}</p>}
    {budget === null ? <div className={styles.total}><span>Subtotal</span><b>{money(total)}</b></div> : (() => {
      const units = chosen.reduce((sum, row) => sum + row.quantity, 0), left = (Math.round(budget * 100) - Math.round(total * 100)) / 100;
      return <>
        <BaoMoney lines={[
          ...(previous !== null && previous !== total ? [{ label: "Total anterior", value: money(previous) }, { label: total > previous ? "A mais com a mudança" : "A menos com a mudança", value: money(Math.abs(total - previous)) }] : []),
          ...(coverage !== undefined ? [{ label: "Orçamento disponível", value: money(budget) }] : []),
          { label: coverage !== undefined ? (previous !== null && previous !== total ? "Novo total" : "Total da sugestão") : `${previous !== null && previous !== total ? "Novo total" : "Total"} · ${units === 1 ? "1 item" : `${units} itens`}`, value: money(total), strong: true },
        ]} />
        {left >= 0 ? <BaoLeftover label="Ainda disponível" value={money(left)} used={budget > 0 ? total / budget : 0} detail={[coverage === undefined ? `${money(total)} de ${money(budget)}` : "", people && people > 1 && total ? `${money(Math.round(total * 100 / people) / 100)} por pessoa` : "", delivery ? "Entrega calculada ao finalizar" : "Sem entrega"].filter(Boolean).join(" · ")} />
          : <div role="status"><BaoLeftover over label="Passou do orçamento" value={money(-left)} used={1} detail={`${money(total)} de ${money(budget)}`} /></div>}
        <button type="button" className={styles.adjust} aria-expanded={editing} onClick={() => setEditing((value) => !value)}><SlidersHorizontal size={15} aria-hidden="true" />{editing ? "Concluir ajustes" : "Ajustar itens"}</button>
        {onBudget && <details className={styles.budget}><summary>Ajustar orçamento</summary>
          <input type="range" min={10} max={Math.max(150, Math.ceil(budget * 1.5))} step={1} value={budget} onChange={(event) => onBudget(Number(event.target.value))} aria-label="Orçamento" aria-valuetext={money(budget)} /></details>}
      </>;
    })()}
    {note && <p className={styles.caveat}>{note}</p>}
    {complete}
    {direct.length > 0 && <button type="button" className={styles.add} disabled={!pending && !proceed} onClick={() => { if (!pending || addAll()) proceed?.(); }}>
      {proceed ? <><ShoppingBag size={18} aria-hidden="true" />{pending ? (requiresReview ? "Continuar com os itens prontos" : off.length ? "Continuar com os selecionados" : "Continuar com essa combinação") : "Ver na sacola"}</>
        : pending ? <><ShoppingBag size={18} aria-hidden="true" />{requiresReview ? "Adicionar itens prontos à sacola" : off.length ? "Adicionar selecionados à sacola" : !partial && (quote.rows.length > 1 || quote.units > 1) ? "Adicionar tudo à sacola" : "Adicionar à sacola"}</> : <><Check size={18} aria-hidden="true" />Já está na sacola</>}
    </button>}
    {transferError && <p className={styles.warn} role="alert">{transferError}</p>}
    {requiresReview && direct.length > 0 && <p className={styles.caveat}>Os itens que exigem escolha precisam ser confirmados individualmente.</p>}
    {proceed && pending > 0 && <p className={styles.caveat}>Vai para a sacola, onde você revisa antes de pedir.</p>}
  </div>;
}

/** Comparação lado a lado, com foto e preço do cardápio de agora. */
export function BaoCompareCards({ products, onOpen }: { products: readonly Product[]; onOpen: (product: Product) => void }) {
  return <div className={styles.compare} data-count={products.length}>{products.map((product) => <BaoTile key={product.id}
    media={product.image ? <CatalogThumb product={product} alt={product.name} sizes="180px" /> : <UtensilsCrossed size={28} aria-hidden="true" />}
    title={product.name} price={money(product.price)} note={baoIngredientList(product).length > 0 ? baoIngredientList(product).join(", ") : undefined}
    action={{ label: "Personalizar", aria: `Personalizar ${product.name}`, onClick: () => onOpen(product) }} />)}</div>;
}

/** ER30: muitas opções viram uma coleção que desliza, sem transformar a conversa numa lista sem fim. */
const FILTERS = [["Mais baratos", "quais são os lanches mais baratos?"], ["Com bacon", "quais lanches têm bacon?"], ["Para compartilhar", "quero um combo para compartilhar"]] as const;
export function BaoCollection({ products, contains, onOpen, onAsk }: { products: readonly Product[]; contains?: string; onOpen: (product: Product) => void; /** Atalhos só na resposta mais recente. */ onAsk?: (question: string) => void }) {
  return <div className={styles.collection}>
    <ul aria-label="Opções do cardápio">{products.map((product) => <li key={product.id}>
      <BaoTile media={product.image ? <CatalogThumb product={product} alt={product.name} sizes="150px" /> : <UtensilsCrossed size={28} aria-hidden="true" />}
        title={product.name} price={money(product.price)} note={contains ? `Contém ${contains}` : undefined}
        action={{ label: product.category === "bebidas" ? "Escolher" : "Personalizar", aria: `${product.category === "bebidas" ? "Escolher" : "Personalizar"} ${product.name}`, onClick: () => onOpen(product) }} />
    </li>)}</ul>
    {products.length > 2 && <p aria-hidden="true">Deslize para ver as opções.</p>}
    {onAsk && <div className={styles.filters} role="group" aria-label="Refinar as opções">{FILTERS.filter(([label]) => label.toLowerCase() !== `com ${contains}`.toLowerCase()).map(([label, question]) => <button type="button" key={label} onClick={() => onAsk(question)}>{label}</button>)}</div>}
  </div>;
}
