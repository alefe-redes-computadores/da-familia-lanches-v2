// Bão administrativo: conferência de oferta ANTES de salvar. Só lê o catálogo; nunca altera preço nem pausa nada.
// Três valores diferentes, nunca confundidos: preço atual, preço anterior (informado pelo dono) e soma dos itens avulsos.
// Não presume quantidade de pessoas a partir da quantidade de lanches.
import type { Product } from "@/data/products";
import { impliedNameItems, unlistedDetailsItems } from "@/lib/catalogComposition";

export type OfferDraft = { id: string; name?: string; detailsItems?: string[]; price: number | null; oldPrice: number | null; disponivel: boolean; bundleItems: ReadonlyArray<{ productId: string; quantity: number; note?: string }> };
export type EquivalentOffer = { id: string; name: string; price: number; difference: number };
export type OfferCheck = {
  equivalents: EquivalentOffer[];
  itemsSum: number | null;
  savingOverItems: number | null;
  previousAboveSum: boolean;
  unavailableItems: string[];
  unlinkedItems: string[];
  affectedCombos: string[];
};

const cents = (value: number) => Math.round(value * 100);
// "Kuat 2L" anunciado casa com a bebida cadastrada "Kuat Guaraná 2L".
const words = (text: string) => text.toLocaleLowerCase("pt-BR").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
function signature(items: OfferDraft["bundleItems"]): string | null {
  if (!items.length) return null;
  const parts = new Map<string, number>();
  for (const item of items) {
    if (!item.productId || !Number.isSafeInteger(item.quantity) || item.quantity < 1) return null;
    const key = JSON.stringify([item.productId, (item.note ?? "").trim()]);
    parts.set(key, (parts.get(key) ?? 0) + item.quantity);
  }
  return JSON.stringify([...parts.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

export function checkOffer(draft: OfferDraft, products: readonly Product[]): OfferCheck {
  const byId = new Map(products.map((p) => [p.id, p]));
  const own = signature(draft.bundleItems);
  const price = draft.price !== null && Number.isFinite(draft.price) && draft.price > 0 ? draft.price : null;
  // O nome ou a lista do combo anuncia algo que não está vinculado: a soma ficaria errada, então não é calculada.
  const asProduct = { id: draft.id || "novo", name: draft.name ?? "", detailsItems: draft.detailsItems, bundleItems: [...draft.bundleItems] } as unknown as Product;
  const catalog = [...products];
  const unlinkedItems = [...new Set([...impliedNameItems(asProduct, catalog), ...unlistedDetailsItems(asProduct, catalog).filter((item) => catalog.some((p) => p.category === "bebidas" && words(item.label).every((word) => words(p.name).includes(word))))].map((item) => item.label))];
  const equivalents = own && !unlinkedItems.length && price !== null && draft.disponivel
    ? products.filter((p) => p.id !== draft.id && p.disponivel !== false && signature(p.bundleItems ?? []) === own)
        .map((p) => ({ id: p.id, name: p.name, price: p.price, difference: (cents(p.price) - cents(price)) / 100 }))
    : [];
  let sum = 0, complete = draft.bundleItems.length > 0;
  const unavailableItems: string[] = [];
  for (const item of draft.bundleItems) {
    const child = byId.get(item.productId);
    if (!child || !Number.isFinite(child.price) || child.price < 0) { complete = false; continue; }
    if (child.disponivel === false) unavailableItems.push(child.name);
    sum += cents(child.price) * item.quantity;
  }
  const itemsSum = complete && !unlinkedItems.length ? sum / 100 : null;
  return {
    equivalents,
    itemsSum,
    savingOverItems: itemsSum !== null && price !== null ? (cents(itemsSum) - cents(price)) / 100 : null,
    previousAboveSum: itemsSum !== null && draft.oldPrice !== null && cents(draft.oldPrice) > cents(itemsSum),
    unavailableItems,
    unlinkedItems,
    affectedCombos: draft.disponivel || !draft.id ? [] : products.filter((p) => p.disponivel !== false && p.bundleItems?.some((i) => i.productId === draft.id)).map((p) => p.name),
  };
}
