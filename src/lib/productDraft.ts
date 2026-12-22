/** Escolhas de um item ainda não adicionado, só nesta aba (sessionStorage): nada de nome, telefone ou pedido. */
const KEY = "dfl:product-draft:v1";
export type ProductDraft = { id: string; addonIds: string[]; removed: string[]; observation: string; quantity: number };
const strings = (value: unknown) => Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.length <= 120).slice(0, 40) : [];

export function readProductDraft(id: string | undefined): ProductDraft | null {
  if (!id || typeof window === "undefined") return null;
  try {
    const value = JSON.parse(window.sessionStorage.getItem(KEY) ?? "null") as Partial<ProductDraft> | null;
    if (!value || value.id !== id) return null;
    const quantity = Number.isInteger(value.quantity) ? Math.min(30, Math.max(1, value.quantity as number)) : 1;
    return { id, addonIds: strings(value.addonIds), removed: strings(value.removed), observation: typeof value.observation === "string" ? value.observation.slice(0, 180) : "", quantity };
  } catch { return null; }
}

export function saveProductDraft(draft: ProductDraft): void {
  if (typeof window === "undefined") return;
  try {
    // Sem nenhuma escolha não há o que retomar; o rascunho de outro item é preservado.
    if (!draft.addonIds.length && !draft.removed.length && !draft.observation.trim() && draft.quantity <= 1) {
      if (readProductDraft(draft.id)) window.sessionStorage.removeItem(KEY);
      return;
    }
    window.sessionStorage.setItem(KEY, JSON.stringify(draft));
  } catch { /* armazenamento indisponível: a compra continua */ }
}

export function clearProductDraft(): void {
  try { window.sessionStorage.removeItem(KEY); } catch { /* idem */ }
}
