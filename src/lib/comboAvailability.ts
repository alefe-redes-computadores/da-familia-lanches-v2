/** Combo com item pausado pelo Gestor não está à venda: a regra é uma só para cardápio, Bão, sacola e servidor.
 * Item sem vínculo no cadastro não bloqueia (é pendência de cadastro, não falta). Nada é substituído: só se avisa. */
import type { Product } from "@/data/products";

export function pausedComponents(product: Pick<Product, "bundleItems">, lookup: ReadonlyMap<string, Product>): string[] {
  const names = (product.bundleItems ?? []).flatMap((item) => {
    const part = lookup.get(item.productId);
    return part && part.disponivel === false ? [part.name] : [];
  });
  return [...new Set(names)];
}

export function withComboAvailability(products: Product[]): Product[] {
  const lookup = new Map(products.map((product) => [product.id, product]));
  return products.map((product) => {
    const missing = pausedComponents(product, lookup);
    return missing.length ? { ...product, disponivel: false, pausedComponents: missing } : product;
  });
}

const listed = (names: readonly string[]) => names.length > 1 ? `${names.slice(0, -1).join(", ")} e ${names.at(-1)}` : names[0] ?? "";

/** "porque X está em falta": vazio quando o item saiu por si mesmo. */
export function pausedReason(product: Pick<Product, "pausedComponents">): string {
  const missing = product.pausedComponents ?? [];
  return missing.length ? `porque ${listed(missing)} ${missing.length > 1 ? "estão" : "está"} em falta` : "";
}
