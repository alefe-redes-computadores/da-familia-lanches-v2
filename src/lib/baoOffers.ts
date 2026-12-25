/** Bão — do que o cliente pediu aos itens do cardápio. Uma autoridade só: assunto (lanche, bebida, combo, linha),
 * preço, pessoas, ingredientes, restrições e disponibilidade valem juntos. Puro: sem rede e sem gravação. */
import type { Product } from "@/data/products";
import { baoRecommendationRequest, type BaoContext, type BaoLine } from "@/lib/baoConversation";
import { recommendDFLProducts, type AssistRecommendation, type prepareDFLRecommendationCatalog } from "@/lib/dflAssistRecommendations";
import { catalogDrinkPresence, isCatalogDrink } from "@/lib/one/catalogDrinkPresence";

/** O lanche (ou todo lanche do combo) é da linha pedida. */
function ofLine(product: Product, line: BaoLine, lookup: ReadonlyMap<string, Product>): boolean {
  if (!product.bundleItems?.length) return product.category === line;
  const parts = product.bundleItems.map((part) => lookup.get(part.productId)).filter((part): part is Product => Boolean(part) && !isCatalogDrink(part!));
  return parts.length > 0 && parts.every((part) => ofLine(part, line, lookup));
}

export function baoOffers(ctx: BaoContext, products: readonly Product[], lookup: ReadonlyMap<string, Product>,
  prepared?: ReturnType<typeof prepareDFLRecommendationCatalog>, limit = 8): AssistRecommendation[] {
  if (ctx.drinksOnly) return products.filter((product) => product.disponivel !== false && isCatalogDrink(product) && (ctx.budget === null || product.price <= ctx.budget))
    .sort((a, b) => ctx.sort === "expensive" ? b.price - a.price : a.price - b.price).slice(0, limit)
    .map((product) => ({ product, reason: "Bebida do cardápio", score: 0, estimatedServings: null, suggestedQuantity: 1, estimatedProductTotal: product.price }));
  let list = recommendDFLProducts(products, baoRecommendationRequest(ctx), 60, prepared);
  // Quem pede lanche recebe o que tem lanche contado na composição (lanche ou combo), nunca bebida ou porção.
  if (ctx.sandwichOnly) list = list.filter((offer) => offer.estimatedServings !== null && !isCatalogDrink(offer.product));
  if (ctx.line) list = list.filter((offer) => ofLine(offer.product, ctx.line!, lookup));
  // "Com bebida": só o que tem bebida confirmada na composição publicada, nunca pela palavra no nome.
  if (ctx.withDrink) list = list.filter((offer) => !isCatalogDrink(offer.product) && catalogDrinkPresence([offer.product], lookup) === "confirmed");
  // "Sem cebola" é sobre o lanche: bebida avulsa não responde a isso.
  else if (ctx.excluded.length && !ctx.terms.length) list = list.filter((offer) => !isCatalogDrink(offer.product));
  return list.slice(0, limit);
}
