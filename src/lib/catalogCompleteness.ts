/**
 * Completude do cardápio: o que cada produto já informa (ingredientes, retirada) e o que falta.
 * Só leitura sobre os campos que já existem (`detailsItems`, `removableIngredients`); não cria catálogo paralelo,
 * não inventa ingrediente nem permissão. A escolha de quais ingredientes podem sair é sempre do dono (lote com prévia).
 */
import {
  ingredientIdFromLabel, parseCatalogRemovableIngredients, removableIngredientCandidates,
  type CatalogRemovableIngredient,
} from "./catalogRemovableIngredients";

export type CompletenessProduct = {
  id: string; name: string; category: string; disponivel?: boolean;
  detailsItems?: readonly string[]; removableIngredients?: readonly CatalogRemovableIngredient[];
  bundleItems?: readonly unknown[];
};
/** Estado de cada informação do produto, na língua do Admin. */
export type IngredientStatus = "listed" | "missing" | "na";
export type RemovalStatus = "configured" | "not-configured" | "na";
export type ProductCompleteness = {
  id: string; name: string; ingredients: IngredientStatus; removals: RemovalStatus;
  removableCount: number; ingredientCount: number;
};
export type CompletenessGap = "ingredients" | "removals";

const isCombo = (p: CompletenessProduct) => Boolean(p.bundleItems?.length) || p.category === "combos" || p.category === "promocoes";
const isDrink = (p: CompletenessProduct) => p.category === "bebidas";
/** Bebidas e combos não têm lista própria de ingredientes nem retirada (a composição vem dos lanches do combo). */
export const isCompositionEligible = (p: CompletenessProduct) => !isDrink(p) && !isCombo(p);

export function assessProductCompleteness(p: CompletenessProduct): ProductCompleteness {
  const ingredientCount = (p.detailsItems ?? []).filter((item) => item.trim()).length;
  const removableCount = p.removableIngredients?.length ?? 0;
  if (!isCompositionEligible(p)) return { id: p.id, name: p.name, ingredients: "na", removals: "na", removableCount: 0, ingredientCount };
  return {
    id: p.id, name: p.name, ingredientCount, removableCount,
    ingredients: ingredientCount ? "listed" : "missing",
    removals: removableCount ? "configured" : "not-configured",
  };
}
export function productGaps(p: CompletenessProduct): CompletenessGap[] {
  const a = assessProductCompleteness(p), gaps: CompletenessGap[] = [];
  if (a.ingredients === "missing") gaps.push("ingredients");
  // Retirada só faz sentido definir quando já há lista de ingredientes.
  if (a.ingredients === "listed" && a.removals === "not-configured") gaps.push("removals");
  return gaps;
}
export type CatalogCompleteness = { eligible: number; withIngredients: number; withRemovals: number; missingIngredients: number; missingRemovals: number };
export function summarizeCatalogCompleteness(products: readonly CompletenessProduct[]): CatalogCompleteness {
  const eligible = products.filter(isCompositionEligible);
  const withIngredients = eligible.filter((p) => assessProductCompleteness(p).ingredients === "listed");
  const withRemovals = withIngredients.filter((p) => assessProductCompleteness(p).removals === "configured");
  return {
    eligible: eligible.length, withIngredients: withIngredients.length, withRemovals: withRemovals.length,
    missingIngredients: eligible.length - withIngredients.length, missingRemovals: withIngredients.length - withRemovals.length,
  };
}

/** Ingredientes que aparecem nos lanches, do mais comum ao mais raro: o dono decide por ingrediente, não por produto. */
export type IngredientCandidate = { id: string; label: string; products: number; alreadyRemovable: number };
export function removalIngredientCandidates(products: readonly CompletenessProduct[]): IngredientCandidate[] {
  const map = new Map<string, { labels: Map<string, number>; products: number; already: number }>();
  for (const p of products) {
    if (!isCompositionEligible(p) || p.disponivel === false) continue;
    let candidates: readonly CatalogRemovableIngredient[] = [];
    try { candidates = removableIngredientCandidates(p.detailsItems); } catch { continue; }
    const already = new Set((p.removableIngredients ?? []).map((item) => item.id));
    for (const c of candidates) {
      const entry = map.get(c.id) ?? { labels: new Map(), products: 0, already: 0 };
      entry.labels.set(c.label, (entry.labels.get(c.label) ?? 0) + 1);
      entry.products += 1; if (already.has(c.id)) entry.already += 1;
      map.set(c.id, entry);
    }
  }
  return [...map.entries()].map(([id, entry]) => ({
    id, products: entry.products, alreadyRemovable: entry.already,
    label: [...entry.labels.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"))[0][0],
  })).sort((a, b) => b.products - a.products || a.label.localeCompare(b.label, "pt-BR"));
}

export type RemovalBatchItem = { id: string; name: string; add: string[]; next: CatalogRemovableIngredient[] };
/** Prévia do lote: soma às retiradas já cadastradas (nunca remove nenhuma) e só inclui o que passa na mesma validação do servidor. */
export function buildRemovalBatch(products: readonly CompletenessProduct[], ingredientIds: ReadonlySet<string>): { items: RemovalBatchItem[]; skipped: string[] } {
  const items: RemovalBatchItem[] = [], skipped: string[] = [];
  if (!ingredientIds.size) return { items, skipped };
  for (const p of products) {
    if (!isCompositionEligible(p)) continue;
    try {
      const candidates = removableIngredientCandidates(p.detailsItems).filter((c) => ingredientIds.has(c.id));
      const current = new Map((p.removableIngredients ?? []).map((item) => [item.id, item]));
      const fresh = candidates.filter((c) => !current.has(c.id));
      if (!fresh.length) continue;
      const merged = [...current.values(), ...fresh];
      const next = parseCatalogRemovableIngredients(merged, p.detailsItems, p.category, p.bundleItems ?? []);
      items.push({ id: p.id, name: p.name, add: fresh.map((c) => c.label), next: [...next] });
    } catch { skipped.push(p.name); }
  }
  return { items, skipped };
}
export { ingredientIdFromLabel };
