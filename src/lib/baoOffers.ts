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
  // "O lanche" para uma pessoa é o lanche avulso; combo só entra quando não há avulso que atenda.
  if (ctx.sandwichOnly && !ctx.comboOnly && (ctx.people ?? 1) <= 1) {
    const singles = list.filter((offer) => !offer.product.bundleItems?.length);
    if (singles.length) list = singles;
  }
  if (ctx.perPerson) list = list.filter((offer) => offer.estimatedServings !== null)
    .sort((a, b) => (ctx.sort === "expensive" ? -1 : 1) * (perSandwich(a) - perSandwich(b)));
  return list.slice(0, limit);
}

const perSandwich = (offer: AssistRecommendation) => offer.product.price / (offer.estimatedServings || 1);
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const listed = (items: readonly string[]) => items.length > 1 ? `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}` : items[0] ?? "";

/** Por que este item: só preço, composição publicada e os critérios que o cliente disse. */
export function explainBaoChoice(ctx: BaoContext, offers: readonly AssistRecommendation[], lookup: ReadonlyMap<string, Product>): string | null {
  const [first, second] = offers;
  if (!first) return null;
  const criteria = listed([
    ctx.comboOnly ? "ser combo" : "",
    ctx.terms.length ? `ter ${listed(ctx.terms)}` : "",
    ctx.excluded.length ? `não listar ${listed(ctx.excluded)}` : "",
    ctx.people && ctx.people > 1 ? `dar para ${ctx.people} pessoas` : "",
    ctx.budget !== null ? `caber em ${money(ctx.budget)}` : "",
  ].filter(Boolean));
  const price = ctx.perPerson && first.estimatedServings
    ? `${money(perSandwich(first))} por lanche (${money(first.product.price)} com ${first.estimatedServings})`
    : first.suggestedQuantity > 1 ? `${money(first.estimatedProductTotal)} em ${first.suggestedQuantity} unidades` : money(first.estimatedProductTotal);
  const rank = ctx.sort === "cheapest" ? "o menor preço" : ctx.sort === "expensive" ? "o maior preço" : null;
  const basis = !second ? `é a única opção do cardápio que atende${criteria ? `: ${criteria}` : ""}`
    : rank ? `é ${rank} entre as opções${criteria ? ` que atendem: ${criteria}` : " do cardápio"}`
    : `atende${criteria ? `: ${criteria}` : " ao que você disse"}`;
  const parts = first.product.bundleItems?.length
    ? first.product.bundleItems.flatMap((part) => { const found = lookup.get(part.productId); return found ? [`${part.quantity} ${found.name}`] : []; })
    : [...(first.product.detailsItems ?? [])].map((item) => item.toLocaleLowerCase("pt-BR"));
  const lines = [`Escolhi ${first.product.name}, ${price}, porque ${basis}.`];
  if (parts.length) lines.push(`${first.product.bundleItems?.length ? "Traz" : "Vem com"} ${listed(parts)}.`);
  if (second) {
    const gap = Math.round((second.estimatedProductTotal - first.estimatedProductTotal) * 100) / 100;
    const have = new Set((first.product.detailsItems ?? []).map((item) => item.toLocaleLowerCase("pt-BR")));
    const extra = (second.product.detailsItems ?? []).map((item) => item.toLocaleLowerCase("pt-BR")).filter((item) => !have.has(item));
    const cost = ctx.perPerson && second.estimatedServings ? `${money(perSandwich(second))} por lanche`
      : gap === 0 ? "o mesmo preço" : `${money(Math.abs(gap))} a ${gap > 0 ? "mais" : "menos"}`;
    lines.push(`A seguinte é ${second.product.name}, ${cost}${!second.product.bundleItems?.length && extra.length && have.size ? `, e acrescenta ${listed(extra)}` : ""}.`);
  }
  // Uma ideia por linha: escolha, composição e comparação.
  return lines.join("\n");
}
