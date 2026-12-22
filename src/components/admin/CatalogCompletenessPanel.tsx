"use client";
import { useMemo, useState } from "react";
import { CheckCircle2, ListChecks, X } from "lucide-react";
import type { Product } from "@/data/products";
import { mutateCatalog } from "@/lib/adminCatalogClient";
import {
  buildRemovalBatch, removalIngredientCandidates, summarizeCatalogCompleteness, type RemovalBatchItem,
} from "@/lib/catalogCompleteness";
import styles from "./CatalogCompletenessPanel.module.css";

type Props = {
  products: Product[];
  onFilter: (gap: "ingredients" | "removals") => void;
  onApplied: (backupId: string, count: number) => void;
  onError: (message: string) => void;
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const VISIBLE = 12;

/** Dados atuais do produto, sem mudar nada além das retiradas. O servidor valida de novo e guarda cópia de segurança. */
function saveData(product: Product, removable: RemovalBatchItem["next"]): Record<string, unknown> {
  return {
    id: product.id, name: product.name.trim(), description: product.description.trim(), price: product.price,
    oldPrice: product.oldPrice ?? null, image: product.image, category: product.category, disponivel: product.disponivel,
    isSuggestion: Boolean(product.isSuggestion), promoPlacement: product.promoPlacement ?? "none", sortOrder: product.sortOrder ?? null,
    minAddonSelections: product.minAddonSelections ?? 0, maxAddonSelections: product.maxAddonSelections ?? 20,
    addonGroups: product.addonGroups ?? null, addonIds: product.addonIds ?? null,
    detailsTitle: product.detailsTitle ?? null, detailsItems: product.detailsItems ?? [], includedExtras: product.includedExtras ?? null,
    bundleItems: product.bundleItems?.length ? product.bundleItems : null, publicSlug: product.publicSlug ?? null,
    publicSection: product.publicSection ?? null, upsellProductId: product.upsellProductId ?? null,
    upsellUnitPrice: product.upsellUnitPrice ?? null, removableIngredients: removable,
  };
}

export function CatalogCompletenessPanel({ products, onFilter, onApplied, onError }: Props) {
  const summary = useMemo(() => summarizeCatalogCompleteness(products), [products]);
  const candidates = useMemo(() => removalIngredientCandidates(products), [products]);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const [showAll, setShowAll] = useState(false);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const batch = useMemo(() => buildRemovalBatch(products, picked), [products, picked]);
  if (!summary.eligible) return null;
  const done = summary.missingIngredients === 0 && summary.missingRemovals === 0;
  const pct = (n: number) => Math.round((n / summary.eligible) * 100);
  const close = () => { if (busy) return; setOpen(false); setReview(false); setPicked(new Set()); setShowAll(false); };
  const toggle = (id: string) => setPicked((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const apply = async () => {
    if (!batch.items.length) return;
    setBusy(true);
    try {
      const byId = new Map(products.map((product) => [product.id, product]));
      const items = batch.items.flatMap((item) => { const product = byId.get(item.id); return product ? [{ id: item.id, data: saveData(product, item.next) }] : []; });
      const result = await mutateCatalog({ action: "standardizeProducts", items });
      onApplied(typeof result?.backupId === "string" ? result.backupId : "", items.length);
      close();
    } catch (error) { onError(error instanceof Error ? error.message : "Não foi possível salvar as retiradas."); }
    finally { setBusy(false); }
  };
  const shown = showAll ? candidates : candidates.slice(0, VISIBLE);
  return <section className={styles.root} aria-label="Ingredientes e retiradas do cardápio">
    <header className={styles.head}>
      <span className={styles.icon} aria-hidden="true">{done ? <CheckCircle2 size={20} /> : <ListChecks size={20} />}</span>
      <div><strong>Ingredientes e retiradas</strong><small>{done ? "Tudo informado. O Bão e o cardápio já respondem com segurança." : "O que falta para o Bão e o cardápio responderem com segurança."}</small></div>
    </header>
    <div className={styles.meters}>
      <div><span>Ingredientes informados</span><b>{summary.withIngredients} de {summary.eligible}</b><progress max={100} value={pct(summary.withIngredients)} aria-label={`${pct(summary.withIngredients)}% dos lanches com ingredientes`} /></div>
      <div><span>Retiradas definidas</span><b>{summary.withRemovals} de {summary.withIngredients}</b><progress max={100} value={summary.withIngredients ? Math.round((summary.withRemovals / summary.withIngredients) * 100) : 0} aria-label="Lanches com retirada definida" /></div>
    </div>
    {!done && <div className={styles.actions}>
      {summary.missingRemovals > 0 && <button type="button" className={styles.primary} onClick={() => setOpen(true)}>Definir retiradas por ingrediente</button>}
      {summary.missingIngredients > 0 && <button type="button" onClick={() => onFilter("ingredients")}>Ver {plural(summary.missingIngredients, "lanche sem ingredientes", "lanches sem ingredientes")}</button>}
      {summary.missingRemovals > 0 && <button type="button" onClick={() => onFilter("removals")}>Ver {plural(summary.missingRemovals, "lanche sem retirada", "lanches sem retirada")}</button>}
    </div>}
    <small className={styles.note}>Sem retirada definida, o cliente combina na observação do item. Nada é marcado sem a sua escolha.</small>
    {open && <div className={styles.overlay} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <section className={styles.sheet} role="dialog" aria-modal="true" aria-label="Definir retiradas por ingrediente">
        <header><div><span>RETIRADAS</span><h3>{review ? "Revisar antes de salvar" : "O que a cozinha consegue tirar?"}</h3></div><button type="button" onClick={close} aria-label="Fechar" disabled={busy}><X size={20} aria-hidden="true" /></button></header>
        {!review ? <>
          <p>Marque os ingredientes que podem sair em qualquer lanche que os tenha. Você decide por ingrediente, não lanche por lanche. Depois ainda dá para ajustar um produto específico.</p>
          <div className={styles.list} role="group" aria-label="Ingredientes">
            {shown.map((item) => <label key={item.id} data-on={picked.has(item.id)}>
              <input type="checkbox" checked={picked.has(item.id)} onChange={() => toggle(item.id)} />
              <span>{item.label}</span><small>{item.alreadyRemovable === item.products ? "já definido" : plural(item.products, "lanche", "lanches")}</small>
            </label>)}
          </div>
          {candidates.length > VISIBLE && <button type="button" className={styles.more} onClick={() => setShowAll((value) => !value)}>{showAll ? "Ver menos" : `Ver todos os ${candidates.length} ingredientes`}</button>}
          <footer><span>{batch.items.length ? `Vai valer em ${plural(batch.items.length, "lanche", "lanches")}` : "Nada marcado ainda"}</span>
            <button type="button" className={styles.primary} disabled={!batch.items.length} onClick={() => setReview(true)}>Revisar</button></footer>
        </> : <>
          <div className={styles.reviewList}>{batch.items.map((item) => <article key={item.id}><strong>{item.name}</strong><span>pode tirar: {item.add.join(", ")}</span></article>)}</div>
          {batch.skipped.length > 0 && <p className={styles.warn}>{plural(batch.skipped.length, "lanche ficou de fora", "lanches ficaram de fora")} por ter ingrediente repetido ou com nome ambíguo: {batch.skipped.slice(0, 4).join(", ")}{batch.skipped.length > 4 ? "…" : ""}. Ajuste no próprio produto.</p>}
          <p>Antes de salvar, o sistema guarda uma cópia para você poder desfazer. As retiradas que já existiam continuam.</p>
          <footer><button type="button" onClick={() => setReview(false)} disabled={busy}>Voltar</button><button type="button" className={styles.primary} onClick={apply} disabled={busy}>{busy ? "Salvando…" : "Salvar retiradas"}</button></footer>
        </>}
      </section>
    </div>}
  </section>;
}
