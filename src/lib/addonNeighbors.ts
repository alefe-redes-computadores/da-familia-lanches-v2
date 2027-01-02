/** Adicionais de nome parecido e preço diferente: só informa, nunca muda nem sugere um valor. */
const word = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).find((w) => w.length >= 3 && !["com", "dos", "das"].includes(w)) ?? "";

export function addonPriceNeighbors<T extends { id: string; name: string; price: number }>(draft: { id: string; name: string; price: number | null }, addons: readonly T[]): T[] {
  const key = word(draft.name);
  if (!key || draft.price === null) return [];
  return addons.filter((a) => a.id !== draft.id && word(a.name) === key && Math.abs(a.price - (draft.price as number)) >= 0.01).slice(0, 3);
}
