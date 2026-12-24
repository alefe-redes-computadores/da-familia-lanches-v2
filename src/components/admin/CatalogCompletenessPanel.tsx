"use client";
import { useDialogKeys } from "@/hooks/useDialogKeys";
import {useRef, useMemo, useState } from "react";
import { CheckCircle2, ListChecks, Search, X } from "lucide-react";
import type { Product } from "@/data/products";
import { mutateCatalog } from "@/lib/adminCatalogClient";
import { assessProductCompleteness } from "@/lib/catalogCompleteness";
import {
  buildRemovalBatch, removalIngredientCandidates, summarizeCatalogCompleteness, type RemovalBatchItem,
} from "@/lib/catalogCompleteness";
import { BaoNote } from "@/components/ui/BaoNote";
import { baoIngredients } from "@/lib/baoDomains";
import styles from "./CatalogCompletenessPanel.module.css";

type Props = {
  products: Product[];
  onFilter: (gap: "ingredients" | "confirm" | "removals") => void;
  onApplied: (backupId: string, message: string) => void;
  onError: (message: string) => void;
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const VISIBLE = 12;

export function CatalogCompletenessPanel({ products, onFilter, onApplied, onError }: Props) {
  const summary = useMemo(() => summarizeCatalogCompleteness(products), [products]);
  const candidates = useMemo(() => removalIngredientCandidates(products), [products]);
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState<null | "decide">(null);
  const [decisions, setDecisions] = useState<Map<string, { complete?: boolean; none?: boolean }>>(() => new Map());
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const [showAll, setShowAll] = useState(false);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const batch = useMemo(() => buildRemovalBatch(products, picked), [products, picked]);
  const retireRef = useRef<HTMLElement>(null), decideRef = useRef<HTMLElement>(null);
  useDialogKeys(retireRef, () => { if (!busy) close(); }, open);
  useDialogKeys(decideRef, () => { if (!busy) { setSheet(null); setDecisions(new Map()); } }, sheet === "decide");
  if (!summary.eligible) return null;
  const done = summary.missingIngredients === 0 && summary.missingRemovals === 0 && summary.toConfirm === 0;
  const rows = products.map((product) => ({ product, a: assessProductCompleteness(product) })).filter((row) => row.a.ingredients === "listed" || row.a.ingredients === "complete");
  const pct = (n: number) => Math.round((n / summary.eligible) * 100);
  const close = () => { if (busy) return; setOpen(false); setReview(false); setPicked(new Set()); setShowAll(false); };
  const toggle = (id: string) => setPicked((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const apply = async () => {
    if (!batch.items.length) return;
    setBusy(true);
    try {
      // Só o campo de retiradas, somado ao que estiver salvo na hora (preço, foto, disponibilidade e outras edições não são tocados).
      const result = await mutateCatalog({ action: "setProductRemovals", items: batch.items.map((item) => ({ id: item.id, add: item.next.filter((entry) => item.add.includes(entry.label)) })) });
      const n = typeof result?.changedCount === "number" ? result.changedCount : batch.items.length;
      onApplied(typeof result?.backupId === "string" ? result.backupId : "", n ? `Retiradas salvas em ${plural(n, "lanche", "lanches")}.${result?.backupId ? ` Cópia de segurança: ${result.backupId}.` : ""}` : "Nada mudou: esses lanches já tinham essas retiradas.");
      close();
    } catch (error) { onError(error instanceof Error ? error.message : "Não foi possível salvar as retiradas."); }
    finally { setBusy(false); }
  };
  const decide = (id: string, patch: { complete?: boolean; none?: boolean }) => setDecisions((current) => { const next = new Map(current); next.set(id, { ...next.get(id), ...patch }); return next; });
  const applyDecisions = async () => {
    const items = [...decisions.entries()].map(([id, d]) => ({ id, ...(d.complete !== undefined ? { ingredientsComplete: d.complete } : {}), ...(d.none !== undefined ? { noRemovalsAllowed: d.none } : {}) }));
    if (!items.length) return;
    setBusy(true);
    try {
      await mutateCatalog({ action: "setProductComposition", items });
      onApplied("", `Confirmações salvas em ${plural(items.length, "lanche", "lanches")}.`);
      setDecisions(new Map()); setSheet(null);
    } catch (error) { onError(error instanceof Error ? error.message : "Não foi possível salvar as confirmações."); }
    finally { setBusy(false); }
  };
  const shown = showAll ? candidates : candidates.slice(0, VISIBLE);
  const finding = baoIngredients(summary);
  return <section className={styles.root} aria-label="Ingredientes e retiradas do cardápio">
    <details className={styles.fold}>
    <summary className={styles.head}>
      <span className={styles.icon} aria-hidden="true">{done ? <CheckCircle2 size={20} /> : <ListChecks size={20} />}</span>
      <span><strong>Ingredientes e retiradas</strong><small>{done ? "Tudo informado." : `${summary.withIngredients} de ${summary.eligible} lanches com ingredientes informados.`}</small></span>
    </summary>
    <div className={styles.meters}>
      <div><span>Ingredientes informados</span><b>{summary.withIngredients} de {summary.eligible}</b><progress max={100} value={pct(summary.withIngredients)} aria-label={`${pct(summary.withIngredients)}% dos lanches com ingredientes`} /></div>
      <div><span>Listas confirmadas</span><b>{summary.confirmedComplete} de {summary.withIngredients}</b><progress max={100} value={summary.withIngredients ? Math.round((summary.confirmedComplete / summary.withIngredients) * 100) : 0} aria-label="Lanches com lista de ingredientes confirmada como completa" /></div>
      <div><span>Retiradas decididas</span><b>{summary.removalsDecided} de {summary.withIngredients}</b><progress max={100} value={summary.withIngredients ? Math.round((summary.removalsDecided / summary.withIngredients) * 100) : 0} aria-label="Lanches com retirada decidida" /></div>
    </div>
    {!done && <div className={styles.actions}>
      {summary.missingRemovals > 0 && <button type="button" onClick={() => setOpen(true)}>Definir retiradas por ingrediente</button>}
      {rows.length > 0 && <button type="button" onClick={() => setSheet("decide")}>Confirmar por lanche</button>}
    </div>}
    <small className={styles.note}>Sem decisão, o cliente combina a retirada na observação do item. Nada é marcado sem a sua escolha.</small>
    </details>
    {finding && <BaoNote headline={finding.title} action={summary.missingIngredients > 0 && finding.action ? { label: finding.action, onClick: () => onFilter("ingredients") } : undefined}><p>{finding.text}</p></BaoNote>}
    {open && <div className={styles.overlay} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <section ref={retireRef} className={styles.sheet} role="dialog" aria-modal="true" aria-label="Definir retiradas por ingrediente">
        <header><div><span>Retiradas</span><h3>{review ? "Revisar antes de salvar" : "O que a cozinha consegue tirar?"}</h3></div><button type="button" onClick={close} aria-label="Fechar" disabled={busy}><X size={20} aria-hidden="true" /></button></header>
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
    {sheet === "decide" && <div className={styles.overlay} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) { setSheet(null); setDecisions(new Map()); setQuery(""); } }}>
      <section ref={decideRef} className={styles.sheet} role="dialog" aria-modal="true" aria-label="Confirmar ingredientes e retiradas por lanche">
        <header><div><span>Confirmação</span><h3>Confirmar por lanche</h3></div><button type="button" onClick={() => { setSheet(null); setDecisions(new Map()); }} aria-label="Fechar" disabled={busy}><X size={20} aria-hidden="true" /></button></header>
        <p>Nada vem marcado: a decisão é sua. Com a lista completa, o Bão pode dizer que um ingrediente não faz parte do lanche.</p>
        {rows.length > 6 && <label className={styles.search}><Search size={18} aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar lanche" aria-label="Buscar lanche" /></label>}
        <div className={styles.rows} role="group" aria-label="Lanches">
          {rows.filter(({ product }) => !query.trim() || product.name.toLowerCase().includes(query.trim().toLowerCase())).map(({ product, a }) => { const d = decisions.get(product.id) ?? {}; const complete = d.complete ?? a.ingredients === "complete"; const none = d.none ?? a.removals === "none-allowed"; const hasRemovals = a.removals === "configured";
            return <div key={product.id} className={styles.row}><div className={styles.who}><strong>{product.name}</strong><small data-ok={complete && (none || hasRemovals)}>{complete ? "Lista confirmada" : "Lista aguardando confirmação"} · {hasRemovals ? "retiradas configuradas" : none ? "sem retirada" : "retiradas não configuradas"}</small></div>
              <label data-on={complete}><input type="checkbox" checked={complete} onChange={(event) => decide(product.id, { complete: event.target.checked })} /><span>Lista completa</span></label>
              <label data-on={none && !hasRemovals}><input type="checkbox" checked={none && !hasRemovals} disabled={hasRemovals} onChange={(event) => decide(product.id, { none: event.target.checked })} /><span>{hasRemovals ? "Já tem retirada" : "Sem retirada"}</span></label>
            </div>; })}
        </div>
        <footer><button type="button" onClick={() => setDecisions((current) => { const next = new Map(current); rows.forEach(({ product, a }) => { if (a.ingredients === "listed") next.set(product.id, { ...next.get(product.id), complete: true }); }); return next; })} disabled={busy}>Marcar listas como completas</button>
          <button type="button" className={styles.primary} disabled={busy || !decisions.size} onClick={applyDecisions}>{busy ? "Salvando…" : decisions.size ? `Salvar (${decisions.size})` : "Salvar"}</button></footer>
      </section>
    </div>}
  </section>;
}
