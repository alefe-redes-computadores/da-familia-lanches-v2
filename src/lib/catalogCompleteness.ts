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
  /** Declarações explícitas do dono. */
  ingredientsComplete?: boolean; noRemovalsAllowed?: boolean;
};
/** Estado de cada informação do produto, na língua do Admin. */
export type IngredientStatus = "complete" | "listed" | "missing" | "na";
export type RemovalStatus = "configured" | "none-allowed" | "not-configured" | "na";
export type ProductCompleteness = {
  id: string; name: string; ingredients: IngredientStatus; removals: RemovalStatus;
  removableCount: number; ingredientCount: number;
};
export type CompletenessGap = "ingredients" | "confirm" | "removals";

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
    ingredients: !ingredientCount ? "missing" : p.ingredientsComplete ? "complete" : "listed",
    // "Sem retirada" é uma decisão do dono; só vale sem nenhuma retirada definida.
    removals: removableCount ? "configured" : p.noRemovalsAllowed && ingredientCount ? "none-allowed" : "not-configured",
  };
}
/** Ponto de partida para quem cadastra: os nomes que a própria descrição publicada já enumera. Não salva nada e
 * não confirma que a lista está completa. Frase que não é uma enumeração curta não vira sugestão. */
export function ingredientsFromDescription(description: string): string[] {
  const body = String(description ?? "").split(/[.!?]/)[0].replace(/^\s*(?:acompanha|vem com|com)\s+/i, "");
  const items = body.split(/\s*(?:,|\+|;|\be\b)\s*/i).map((item) => item.trim()).filter(Boolean);
  if (items.length < 2 || items.some((item) => item.split(/\s+/).length > 4 || !/\p{L}{2}/u.test(item))) return [];
  return items.map((item) => item.charAt(0).toLocaleUpperCase("pt-BR") + item.slice(1));
}
/** O que falta, na ordem em que faz sentido resolver: lista, confirmação de lista completa, retirada. */
export function productGaps(p: CompletenessProduct): CompletenessGap[] {
  const a = assessProductCompleteness(p), gaps: CompletenessGap[] = [];
  if (a.ingredients === "missing") gaps.push("ingredients");
  if (a.ingredients === "listed") gaps.push("confirm");
  if (a.ingredients !== "missing" && a.ingredients !== "na" && a.removals === "not-configured") gaps.push("removals");
  return gaps;
}
export type CatalogCompleteness = {
  eligible: number; withIngredients: number; confirmedComplete: number; removalsDecided: number;
  missingIngredients: number; toConfirm: number; missingRemovals: number;
};
export function summarizeCatalogCompleteness(products: readonly CompletenessProduct[]): CatalogCompleteness {
  const eligible = products.filter(isCompositionEligible), a = eligible.map(assessProductCompleteness);
  const withIngredients = a.filter((x) => x.ingredients === "listed" || x.ingredients === "complete");
  return {
    eligible: eligible.length, withIngredients: withIngredients.length,
    confirmedComplete: a.filter((x) => x.ingredients === "complete").length,
    removalsDecided: withIngredients.filter((x) => x.removals === "configured" || x.removals === "none-allowed").length,
    missingIngredients: eligible.length - withIngredients.length,
    toConfirm: a.filter((x) => x.ingredients === "listed").length,
    missingRemovals: withIngredients.filter((x) => x.removals === "not-configured").length,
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
