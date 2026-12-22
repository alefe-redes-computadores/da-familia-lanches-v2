import type { Product } from "@/data/products";

/** Escolhas de itens ainda não adicionados, só nesta aba (sessionStorage), separadas por conta e por produto.
 * Sem nome, telefone, endereço ou pedido; vale por poucas horas e é conferida no cardápio ao voltar. */
const KEY = "dfl:product-drafts:v2";
export const DRAFT_TTL_MS = 6 * 60 * 60 * 1000;
const MAX = 12;
export type ProductDraft = { id: string; addonIds: string[]; removed: string[]; observation: string; quantity: number };
type Stored = ProductDraft & { owner: string; at: number };
const strings = (value: unknown) => Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.length <= 120).slice(0, 40) : [];
// Recado com número longo (telefone, documento) não é guardado.
const safeNote = (value: unknown) => typeof value === "string" && !/(?:\d[\s().-]*){8,}/.test(value) ? value.slice(0, 180) : "";

function readAll(now: number): Stored[] {
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(window.sessionStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((d): d is Stored => Boolean(d) && typeof d.id === "string" && typeof d.owner === "string" && typeof d.at === "number" && now - d.at < DRAFT_TTL_MS && now >= d.at - 60_000) : [];
  } catch { return []; }
}
function writeAll(list: Stored[]): void {
  try { window.sessionStorage.setItem(KEY, JSON.stringify(list.slice(-MAX))); } catch { /* armazenamento indisponível: a compra continua */ }
}
const owned = (owner: string, id: string) => (d: Stored) => d.owner === owner && d.id === id;

export function readProductDraft(owner: string, id: string | undefined, now = Date.now()): ProductDraft | null {
  if (!id) return null;
  const value = readAll(now).find(owned(owner, id));
  if (!value) return null;
  const quantity = Number.isInteger(value.quantity) ? Math.min(30, Math.max(1, value.quantity)) : 1;
  return { id, addonIds: strings(value.addonIds), removed: strings(value.removed), observation: safeNote(value.observation), quantity };
}
export function saveProductDraft(owner: string, draft: ProductDraft, now = Date.now()): void {
  if (typeof window === "undefined") return;
  const rest = readAll(now).filter((d) => !owned(owner, draft.id)(d));
  const empty = !draft.addonIds.length && !draft.removed.length && !draft.observation.trim() && draft.quantity <= 1;
  writeAll(empty ? rest : [...rest, { ...draft, observation: safeNote(draft.observation), owner, at: now }]);
}
export function clearProductDraft(owner: string, id: string): void {
  if (typeof window === "undefined") return;
  writeAll(readAll(Date.now()).filter((d) => !owned(owner, id)(d)));
}
export function draftedProductIds(owner: string, now = Date.now()): Set<string> {
  return new Set(readAll(now).filter((d) => d.owner === owner).map((d) => d.id));
}
/** Confere o que foi guardado contra o cardápio de agora. */
export function reconcileDraft(draft: ProductDraft, product: Product, availableAddonIds: ReadonlySet<string>, maxAddons: number): { draft: ProductDraft; dropped: boolean } {
  const addonIds = draft.addonIds.filter((id) => availableAddonIds.has(id)).slice(0, Math.max(0, maxAddons));
  const removable = new Set((product.bundleItems?.length ? [] : product.removableIngredients ?? []).map((item) => item.id));
  const removed = draft.removed.filter((id) => removable.has(id));
  return { draft: { ...draft, addonIds, removed }, dropped: addonIds.length !== draft.addonIds.length || removed.length !== draft.removed.length };
}
