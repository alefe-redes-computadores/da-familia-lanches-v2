import type { Product } from "@/data/products";

/** Escolhas de itens ainda não adicionados, separadas por conta e por produto. Nunca viram pedido.
 * Visitante: só nesta aba, por 6 horas. Com conta: neste aparelho, por 7 dias, sem o texto do recado
 * (que fica só na aba) e apagado ao sair da conta. Nada de nome, telefone ou endereço; nada vai ao servidor. */
const KEY = "dfl:product-drafts:v2";
const SAVED_KEY = "dfl:product-choices:v1";
export const DRAFT_TTL_MS = 6 * 60 * 60 * 1000;
export const SAVED_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX = 12;
export type ProductDraft = { id: string; addonIds: string[]; removed: string[]; observation: string; quantity: number };
type Stored = ProductDraft & { owner: string; at: number };
const strings = (value: unknown) => Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.length <= 120).slice(0, 40) : [];
// Recado com número longo (telefone, documento) não é guardado.
const safeNote = (value: unknown) => typeof value === "string" && !/(?:\d[\s().-]*){8,}/.test(value) ? value.slice(0, 180) : "";

type Area = { storage: () => Storage; key: string; ttl: number; max: number };
const TAB: Area = { storage: () => window.sessionStorage, key: KEY, ttl: DRAFT_TTL_MS, max: MAX };
const DEVICE: Area = { storage: () => window.localStorage, key: SAVED_KEY, ttl: SAVED_TTL_MS, max: 24 };

function readAll(area: Area, now: number): Stored[] {
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(area.storage().getItem(area.key) ?? "[]");
    return Array.isArray(value) ? value.filter((d): d is Stored => Boolean(d) && typeof d.id === "string" && typeof d.owner === "string" && typeof d.at === "number" && now - d.at < area.ttl && now >= d.at - 60_000) : [];
  } catch { return []; }
}
function writeAll(area: Area, list: Stored[]): void {
  try {
    if (list.length) area.storage().setItem(area.key, JSON.stringify(list.slice(-area.max)));
    else area.storage().removeItem(area.key);
  } catch { /* armazenamento indisponível: a compra continua */ }
}
const signedIn = (owner: string) => owner !== "anon";
const owned = (owner: string, id: string) => (d: Stored) => d.owner === owner && d.id === id;

export function readProductDraft(owner: string, id: string | undefined, now = Date.now()): ProductDraft | null {
  if (!id) return null;
  const tab = readAll(TAB, now).find(owned(owner, id));
  const value = tab ?? (signedIn(owner) ? readAll(DEVICE, now).find(owned(owner, id)) : undefined);
  if (!value) return null;
  const quantity = Number.isInteger(value.quantity) ? Math.min(30, Math.max(1, value.quantity)) : 1;
  return { id, addonIds: strings(value.addonIds), removed: strings(value.removed), observation: safeNote(value.observation), quantity };
}
export function saveProductDraft(owner: string, draft: ProductDraft, now = Date.now()): void {
  if (typeof window === "undefined") return;
  const empty = !draft.addonIds.length && !draft.removed.length && !draft.observation.trim() && draft.quantity <= 1;
  const rest = readAll(TAB, now).filter((d) => !owned(owner, draft.id)(d));
  writeAll(TAB, empty ? rest : [...rest, { ...draft, observation: safeNote(draft.observation), owner, at: now }]);
  if (!signedIn(owner)) return;
  const saved = readAll(DEVICE, now).filter((d) => !owned(owner, draft.id)(d));
  const choices = draft.addonIds.length || draft.removed.length || draft.quantity > 1;
  writeAll(DEVICE, choices ? [...saved, { ...draft, observation: "", owner, at: now }] : saved);
}
export function clearProductDraft(owner: string, id: string): void {
  if (typeof window === "undefined") return;
  for (const area of [TAB, DEVICE]) writeAll(area, readAll(area, Date.now()).filter((d) => !owned(owner, id)(d)));
}
/** Ao sair da conta: nada dela continua neste aparelho. */
export function forgetOwnerDrafts(owner: string): void {
  if (typeof window === "undefined" || !signedIn(owner)) return;
  for (const area of [TAB, DEVICE]) writeAll(area, readAll(area, Date.now()).filter((d) => d.owner !== owner));
}
export function draftedProductIds(owner: string, now = Date.now()): Set<string> {
  const list = [...readAll(TAB, now), ...(signedIn(owner) ? readAll(DEVICE, now) : [])];
  return new Set(list.filter((d) => d.owner === owner).map((d) => d.id));
}
/** Confere o que foi guardado contra o cardápio de agora. */
export function reconcileDraft(draft: ProductDraft, product: Product, availableAddonIds: ReadonlySet<string> | null, maxAddons: number): { draft: ProductDraft; dropped: boolean } {
  // Sem cardápio carregado não há como dizer o que saiu: apagar aqui perderia o adicional e o lanche dele para sempre.
  const addonIds = availableAddonIds ? draft.addonIds.filter((id) => availableAddonIds.has(id)).slice(0, Math.max(0, maxAddons)) : draft.addonIds;
  const removable = new Set((product.bundleItems?.length ? [] : product.removableIngredients ?? []).map((item) => item.id));
  // No combo as escolhas são "lanche:ingrediente"; a tela só aplica as que ainda existem.
  const removed = draft.removed.filter((id) => product.bundleItems?.length ? /^\d+:./.test(id) : removable.has(id.split("~")[0]));
  return { draft: { ...draft, addonIds, removed }, dropped: addonIds.length !== draft.addonIds.length || removed.length !== draft.removed.length };
}
