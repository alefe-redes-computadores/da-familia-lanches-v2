/** Depois de uma montagem para grupo: o que ela cobre e o que ainda dá para acrescentar. Só o que o cardápio de agora
 * tem e cabe no que sobrou; bebida que já vem no combo não é oferecida de novo. Puro, em centavos. */
import type { Product } from "@/data/products";
import { servings } from "@/lib/dflAssistRecommendations";
import { catalogDrinkPresence, isCatalogDrink } from "@/lib/one/catalogDrinkPresence";

const cents = (value: number) => Math.round(value * 100);
const SIDE = /\b(porc(?:ao|oes)|batata|fritas|acompanhamentos?)\b/;
const plain = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function baoGroupNext(rows: readonly { product: Product; quantity: number }[], products: readonly Product[], people: number, left: number) {
  const byId = new Map(products.map((product) => [product.id, product]));
  const counts = rows.map((row) => servings(row.product, byId));
  // Sem cobertura confirmada de todos os itens, nada é afirmado sobre "um por pessoa".
  const food = rows.every((row, index) => counts[index] !== null || isCatalogDrink(row.product) || SIDE.test(plain(`${row.product.category} ${row.product.name}`)));
  const sandwiches = food ? rows.reduce((sum, row, index) => sum + (counts[index] ?? 0) * row.quantity, 0) : 0;
  const coverage = !sandwiches ? "" : sandwiches === people ? `${sandwiches} lanches, 1 por pessoa` : `${sandwiches} lanches para ${people} pessoas`;
  const drinkIncluded = catalogDrinkPresence(rows.map((row) => row.product), byId) === "confirmed";
  const fits = products.filter((product) => product.disponivel !== false && Number.isFinite(product.price) && cents(product.price) <= cents(left));
  const drinks = !drinkIncluded && fits.some(isCatalogDrink);
  const sides = fits.filter((product) => !product.bundleItems?.length && !isCatalogDrink(product) && SIDE.test(plain(`${product.category} ${product.name}`))
    && !rows.some((row) => row.product.id === product.id)).sort((a, b) => a.price - b.price).slice(0, 3);
  const main = rows.find((row) => !isCatalogDrink(row.product) && (row.product.bundleItems?.length || row.product.removableIngredients?.length))?.product ?? null;
  return { sandwiches, coverage, drinkIncluded, drinks, sides, personalize: main };
}
