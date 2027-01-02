/**
 * Sacola por conta, no aparelho. Ao sair, a sacola da conta é guardada à parte e some da tela;
 * volta quando a mesma conta entra. Outra pessoa no mesmo aparelho não a vê. Preços e disponibilidade
 * continuam sendo conferidos com o cardápio atual quando a sacola abre.
 */
export const CART_PARK_HOURS = 72;
const PREFIX = "dfl:cart-owner:";

type Area = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const area = (): Area | null => { try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; } };

export function parkCart(owner: string, items: unknown[], now = Date.now(), store: Area | null = area()): boolean {
  if (!owner || !store) return false;
  try {
    if (!items.length) { store.removeItem(PREFIX + owner); return true; }
    store.setItem(PREFIX + owner, JSON.stringify({ v: 1, savedAt: now, items }));
    return true;
  } catch { return false; }
}

/** Devolve e apaga a sacola guardada desta conta; vencida ou ilegível é descartada. */
export function takeParkedCart<T>(owner: string, now = Date.now(), store: Area | null = area()): T[] {
  if (!owner || !store) return [];
  try {
    const raw = store.getItem(PREFIX + owner);
    if (!raw) return [];
    store.removeItem(PREFIX + owner);
    const saved = JSON.parse(raw) as { v?: unknown; savedAt?: unknown; items?: unknown };
    if (saved?.v !== 1 || typeof saved.savedAt !== "number" || now - saved.savedAt > CART_PARK_HOURS * 3_600_000 || !Array.isArray(saved.items)) return [];
    return saved.items.filter((item): item is T => !!item && typeof item === "object" && typeof (item as { cartId?: unknown }).cartId === "string" && Number.isFinite((item as { quantity?: unknown }).quantity) && Number.isFinite((item as { price?: unknown }).price));
  } catch { return []; }
}
