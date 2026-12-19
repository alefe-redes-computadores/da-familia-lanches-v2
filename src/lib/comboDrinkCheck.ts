import type { Product } from "@/data/products";

function norm(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/coca-cola/g, "coca").replace(/\s+/g, " ").trim();
}
const DRINK = /\b(coca|fanta|kuat|guarana|sprite|del ?valle|pepsi|schweppes)\b[^,;]*?(\d+(?:[.,]\d+)?)\s?(ml|l)\b/g;

/** Bebidas citadas no nome/itens do combo (ex.: "fanta 1l"). */
export function drinksMentioned(product: Pick<Product, "name" | "detailsItems">): string[] {
  const text = norm([product.name, ...(product.detailsItems ?? [])].join(" , "));
  const out = new Set<string>();
  for (const m of text.matchAll(DRINK)) out.add(`${m[1].replace(" ", "")} ${m[2].replace(",", ".")}${m[3]}`);
  return [...out];
}

/**
 * Combo que cita uma bebida mas não a tem na composição: se a bebida for pausada, o combo continua à venda sem ela.
 * Só olha combos com composição; leitura pura, sem alterar nada.
 */
export function comboDrinkGaps(product: Product, catalog: readonly Product[]): string[] {
  if (!product.bundleItems?.length) return [];
  const byId = new Map(catalog.map(p => [p.id, p]));
  const inBundle = product.bundleItems.map(b => byId.get(b.productId)).filter((p): p is Product => Boolean(p) && p!.category === "bebidas").map(p => norm(p.name).replace("del valle", "delvalle"));
  return drinksMentioned(product).filter(drink => {
    const [brand, size] = drink.split(" ");
    return !inBundle.some(name => name.includes(brand) && name.replace(/\s/g, "").includes(size));
  });
}
