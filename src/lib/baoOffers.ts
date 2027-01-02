import { plainSpeech, resolveBaoUnitRemovals } from "@/lib/baoPlan";
/** Bão — do que o cliente pediu aos itens do cardápio. Uma autoridade só: assunto (lanche, bebida, combo, linha),
 * preço, pessoas, ingredientes, restrições e disponibilidade valem juntos. Puro: sem rede e sem gravação. */
import type { Product } from "@/data/products";
import { baoRecommendationRequest, type BaoContext, type BaoLine } from "@/lib/baoConversation";
import { recommendDFLProducts, matchesBaoExclusion, type AssistRecommendation, type prepareDFLRecommendationCatalog } from "@/lib/dflAssistRecommendations";
import { comboUnits } from "@/lib/comboRemovals";
import { ingredientName } from "@/lib/catalogRemovableIngredients";
import { catalogDrinkPresence, isCatalogDrink } from "@/lib/one/catalogDrinkPresence";

/** O lanche (ou todo lanche do combo) é da linha pedida. */
function ofLine(product: Product, line: BaoLine, lookup: ReadonlyMap<string, Product>): boolean {
  if (!product.bundleItems?.length) return product.category === line;
  const parts = product.bundleItems.map((part) => lookup.get(part.productId)).filter((part): part is Product => Boolean(part) && !isCatalogDrink(part!));
  return parts.length > 0 && parts.every((part) => ofLine(part, line, lookup));
}

/** Sugestão do Bão. `remove`: retiradas que a loja liberou e que fazem o item atender o pedido. */
export type BaoOffer = AssistRecommendation & { remove?: string[]; unitKeys?: string[] };

const flat = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();


/** Texto do item sem o que foi retirado. "Molho de tomate" não é o tomate retirado e continua valendo. */
function stripped(product: Product, labels: readonly string[]): Product {
  const names = labels.map((label) => flat(ingredientName(label)).replace(/s$/, ""));
  const kept = (product.detailsItems ?? []).filter((item) => !names.includes(flat(ingredientName(item)).replace(/s$/, "")));
  const description = labels.reduce((text, label) => text.replace(new RegExp(`(?<!de )(?<![\\p{L}])${ingredientName(label).replace(/s$/i, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?(?![\\p{L}])`, "giu"), ""), product.description ?? "");
  return { ...product, detailsItems: kept, description };
}

/** O cardápio como ficaria com as retiradas liberadas. Sem liberação cadastrada, nada muda: descrição não é permissão. */
function withAllowedRemovals(products: readonly Product[], excluded: readonly string[]) {
  const removed = new Map<string, string[]>();
  if (!excluded.length) return { list: products, removed };
  const clones = new Map<string, Product>();
  for (const product of products) {
    if (product.bundleItems?.length) continue;
    const labels = (product.removableIngredients ?? []).filter((item) => excluded.some((term) => matchesBaoExclusion(item.label, term))).map((item) => item.label);
    if (labels.length) { clones.set(product.id, stripped(product, labels)); removed.set(product.id, labels); }
  }
  for (const product of products) {
    if (!product.bundleItems?.length) continue;
    const units = comboUnits(product, products);
    const labels = [...new Set(units.flatMap((unit) => removed.get(unit.productId) ?? []))];
    if (labels.length) { clones.set(product.id, stripped(product, labels)); removed.set(product.id, labels); }
  }
  return { list: clones.size ? products.map((product) => clones.get(product.id) ?? product) : products, removed };
}

export function baoOffers(ctx: BaoContext, products: readonly Product[], lookup: ReadonlyMap<string, Product>,
  prepared?: ReturnType<typeof prepareDFLRecommendationCatalog>, limit = 8): BaoOffer[] {
  if (ctx.drinksOnly) return products.filter((product) => product.disponivel !== false && isCatalogDrink(product) && (ctx.budget === null || product.price <= ctx.budget))
    .sort((a, b) => ctx.sort === "expensive" ? b.price - a.price : a.price - b.price).slice(0, limit)
    .map((product) => ({ product, reason: "Bebida do cardápio", score: 0, estimatedServings: null, suggestedQuantity: 1, estimatedProductTotal: product.price }));
  const { list: menu, removed } = withAllowedRemovals(products, ctx.excluded);
  const original = new Map(products.map((product) => [product.id, product]));
  let list: BaoOffer[] = recommendDFLProducts(menu, baoRecommendationRequest(ctx), 60, menu === products ? prepared : undefined)
    .map((offer) => removed.has(offer.product.id) ? { ...offer, product: original.get(offer.product.id)!, remove: removed.get(offer.product.id), ...(offer.product.bundleItems?.length ? { unitKeys: resolveBaoUnitRemovals(comboUnits(original.get(offer.product.id)!, products), ctx.excluded).keys } : {}) } : offer);
  list = list.filter(offer => !offer.product.bundleItems?.length || !offer.remove?.length || (!!offer.unitKeys?.length && !resolveBaoUnitRemovals(comboUnits(offer.product, products),ctx.excluded).review.length));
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
    // Com o número de pessoas dito, o que vale é o total do grupo; sem ele, o preço de cada lanche (7 lanches não são 7 pessoas).
    .sort((a, b) => (ctx.sort === "expensive" ? -1 : 1) * ((ctx.people ?? 1) > 1 ? a.estimatedProductTotal - b.estimatedProductTotal : perSandwich(a) - perSandwich(b)));
  if (ctx.loaded) {
    const singles = list.filter((offer) => !offer.product.bundleItems?.length && !isCatalogDrink(offer.product));
    if (singles.length) list = singles.sort((a, b) => ingredientCount(b.product) - ingredientCount(a.product) || b.product.price - a.product.price);
  }
  return list.slice(0, limit);
}

const ingredientCount = (product: Product) => product.detailsItems?.length || (product.description ?? "").split(/,\s*|\s+e\s+/).filter(Boolean).length;

const perSandwich = (offer: AssistRecommendation) => offer.product.price / (offer.estimatedServings || 1);
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const listed = (items: readonly string[]) => items.length > 1 ? `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}` : items[0] ?? "";

const lower = (value: string) => value.toLocaleLowerCase("pt-BR");

/** O que vem no item, numa linha: ingredientes publicados (sem o pão e sem o que vai ser retirado) ou os itens do combo. */
export function baoContents(product: Product, lookup: ReadonlyMap<string, Product>, off: readonly string[] = []): string {
  if (product.bundleItems?.length) return listed(product.bundleItems.flatMap((part) => { const found = lookup.get(part.productId); return found ? [`${part.quantity} ${found.name}`] : []; }));
  const gone = new Set(off.map((label) => flat(ingredientName(label))));
  const items = (product.detailsItems?.length ? product.detailsItems : (product.description ?? "").replace(/\.\s*$/, "").split(/,\s*|\s+e\s+/))
    .map((item) => lower(item.trim())).filter((item) => item && !/^pao\b/.test(flat(item)) && !gone.has(flat(ingredientName(item))));
  const text = items.length > 5 ? `${items.slice(0, 5).join(", ")}…` : listed(items);
  return text.charAt(0).toLocaleUpperCase("pt-BR") + text.slice(1);
}

/** "Por que escolhi esse?": uma frase, com os critérios que o cliente disse e nada além do cardápio. */
export function baoReason(ctx: BaoContext, offers: readonly BaoOffer[]): string | null {
  const [first, second] = offers;
  if (!first) return null;
  const kind = first.product.bundleItems?.length ? "combo" : isCatalogDrink(first.product) ? "item" : first.estimatedServings !== null ? "lanche" : "item";
  const traits = [
    ctx.terms.length ? `com ${listed(ctx.terms)}` : "",
    ctx.excluded.length ? (first.remove?.length ? `que pode ir sem ${listed(ctx.excluded)}` : `sem ${listed(ctx.excluded)}`) : "",
  ].filter(Boolean).join(", ");
  const limits = [
    ctx.people && ctx.people > 1 ? `para ${ctx.people} pessoas` : "",
    ctx.budget !== null ? `dentro de ${money(ctx.budget)}` : "",
  ].filter(Boolean).join(" ");
  const what = `${kind}${traits ? ` ${traits}` : ""}`, within = limits ? ` ${limits}` : "";
  if (!second) return `É o único ${what}${within} que encontrei no cardápio.`;
  const rank = ctx.loaded ? "mais completo" : ctx.perPerson && first.estimatedServings ? `de menor preço por ${ctx.people && ctx.people > 1 ? "pessoa" : "lanche"}`
    : ctx.sort === "cheapest" ? "de menor preço" : ctx.sort === "expensive" ? "de maior preço" : "";
  return rank ? `É o ${what} ${rank}${within} entre as opções encontradas.` : `É um ${what}${within} disponível agora.`;
}

/** A segunda opção e o que muda nela: o que acrescenta e quanto custa a mais ou a menos. */
export function baoAlternative(ctx: BaoContext, offers: readonly BaoOffer[], lookup: ReadonlyMap<string, Product>): { offer: BaoOffer; note: string } | null {
  const [first, second] = offers;
  if (!first || !second) return null;
  const gap = Math.round((second.estimatedProductTotal - first.estimatedProductTotal) * 100) / 100;
  const have = new Set((first.product.detailsItems ?? []).map(lower));
  const extra = second.product.bundleItems?.length || !have.size ? [] : (second.product.detailsItems ?? []).map(lower).filter((item) => !have.has(item));
  const cost = gap === 0 ? "pelo mesmo preço" : `por ${money(Math.abs(gap))} a ${gap > 0 ? "mais" : "menos"}`;
  const note = ctx.perPerson && second.estimatedServings ? `Sai a ${money(perSandwich(second))} por lanche.`
    : extra.length ? `Acrescenta ${listed(extra.slice(0, 3))} ${cost}.`
    : second.product.bundleItems?.length ? `Traz ${baoContents(second.product, lookup)}.`
    : gap === 0 ? "Mesmo preço." : `${money(Math.abs(gap))} a ${gap > 0 ? "mais" : "menos"}.`;
  return { offer: second, note };
}

export type BaoSpeaker = "formal" | "natural" | "descontraido";
const PICK: Record<BaoSpeaker, (name: string) => string> = { formal: (name) => `Sugiro o ${name}.`, natural: (name) => `Vai de ${name}!`, descontraido: (name) => `Bora de ${name}!` };

/** O título responde: qual é a escolha e, quando o cliente pediu ordem, por que ela. */
export function baoHeadline(ctx: BaoContext, offer: BaoOffer, tone: BaoSpeaker = "natural"): string {
  const name = offer.product.name, people = ctx.people ?? 0;
  if (ctx.perPerson && offer.estimatedServings) return people > 1 ? `O ${name} é o que sai mais em conta para ${people}.` : `O ${name} tem o menor custo por lanche.`;
  if (people > 1 && offer.suggestedQuantity > 1) return `Dá para pedir ${offer.suggestedQuantity}× ${name} para ${people}.`;
  const rank = ctx.sort === "cheapest" ? " É o mais em conta." : ctx.sort === "expensive" ? " É o mais caro da lista." : "";
  return `${PICK[tone](name)}${rank}`;
}

/** Uma ou duas frases: o que já vem, o que dá para tirar e a conta que importa. Valores só dos produtos, sem a entrega. */
export function baoLead(ctx: BaoContext, offer: BaoOffer): string {
  const { product, estimatedServings: servings, estimatedProductTotal: total } = offer;
  const people = ctx.people ?? 0;
  const off = offer.remove?.length ? listed(offer.remove.map((label) => label.toLocaleLowerCase("pt-BR"))) : "";
  if (ctx.perPerson && servings) {
    if (people > 1) return `Fica ${money(total)} no total, ${money(total / people)} por pessoa.${off ? ` Pode ir sem ${off}.` : ""}`;
    const each = `Sai a ${money(perSandwich(offer))} por lanche${servings > 1 ? ` (${money(product.price)} com ${servings})` : ""}.${off ? ` Pode ir sem ${off}.` : ""}`;
    return servings > 1 ? `${each} Quantas pessoas vão comer? Aí eu calculo por pessoa.` : each;
  }
  // O nome do próprio item não é "o que vem nele".
  const inside = ctx.terms.filter((term) => !plainSpeech(product.name).split(" ").includes(plainSpeech(term)));
  const having = inside.length ? `já vem com ${listed(inside)}` : "";
  const price = people > 1 && offer.suggestedQuantity > 1 ? `os ${offer.suggestedQuantity} ficam em ${money(total)}` : `custa ${money(product.price)}`;
  const several = price.startsWith("os ");
  const first = `${having ? `Ele ${having} e ${price}` : several ? `${price[0].toUpperCase()}${price.slice(1)}` : `Ele ${price}`}.${off ? ` Pode ir sem ${off}, sem pagar a mais.` : ""}`;
  const left = ctx.budget === null ? null : Math.round(ctx.budget * 100) - Math.round(total * 100);
  const budget = left === null || left < 0 ? "" : left === 0 ? " Fecha certinho no seu orçamento, sem a entrega." : ` Ainda sobram ${money(left / 100)} do seu orçamento, sem a entrega.`;
  return `${first}${budget}`;
}

/** A conta contra o limite dito pelo cliente. Só produtos: entrega e adicionais ficam para a sacola. */
export function baoBudgetLine(ctx: BaoContext, offer: BaoOffer): string | null {
  if (ctx.budget === null) return null;
  const left = Math.round(ctx.budget * 100) - Math.round(offer.estimatedProductTotal * 100);
  return left === 0 ? "Fecha no seu limite, sem a entrega" : `${money(Math.abs(left) / 100)} ${left > 0 ? "abaixo" : "acima"} do seu limite, sem a entrega`;
}
