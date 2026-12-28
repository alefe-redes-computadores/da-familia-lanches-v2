import type { Product } from "@/data/products";
import { servings } from "@/lib/sandwichServings";

const plain = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Preço por lanche de um combo, só com composição completa e pelo menos dois lanches. */
export function pricePerSandwich(product: Product, byId: ReadonlyMap<string, Product>): string | null {
  if (!product.bundleItems?.length || !Number.isFinite(product.price) || product.price <= 0) return null;
  const count = servings(product, byId);
  return count !== null && count >= 2 ? `${money(product.price / count)} por lanche` : null;
}

/** Bebida pelo volume escrito no nome: litros e a "família" (mesma bebida em outro tamanho). */
export function drinkFacts(product: Product): { litres: number; family: string; perLitre: number } | null {
  if (plain(product.category) !== "bebidas" || !Number.isFinite(product.price) || product.price <= 0) return null;
  const match = /(\d+(?:[.,]\d+)?)\s*(ml|l|litros?)\b/i.exec(product.name);
  if (!match) return null;
  const amount = Number(match[1].replace(",", "."));
  const litres = match[2].toLowerCase() === "ml" ? amount / 1000 : amount;
  if (!Number.isFinite(litres) || litres <= 0) return null;
  return { litres, family: plain(product.name.replace(match[0], " ")).replace(/\s+/g, " "), perLitre: product.price / litres };
}

export function pricePerLitre(product: Product): string | null {
  const facts = drinkFacts(product);
  return facts ? `${money(facts.perLitre)} o litro` : null;
}
