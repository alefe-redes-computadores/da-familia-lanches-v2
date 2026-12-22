import type { Product } from "@/data/products";
import { extractDFLIntent, recommendDFLProducts, servings, type AssistRecommendation } from "@/lib/dflAssistRecommendations";

/** Contas do Bão nas próprias telas (vitrine, oferta, personalização).
 * Só divisão, comparação e texto já publicado no cardápio: não cria preço, desconto nem produto, e não altera a sacola.
 * Sem base segura, devolve null e a tela fica como está. */
const plain = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const cents = (value: number) => Math.round(value * 100);
const SANDWICH = /^(tradicionais|artesanais|lanches)$/;
const isSandwich = (p: Product) => !p.bundleItems?.length && SANDWICH.test(plain(p.category));
const CHEAP = /\b(mais )?(barat[oa]s?|em conta|economic[oa]s?)\b/g;

export type IntentSearch = { understood: string; results: AssistRecommendation[] };

/** Busca da vitrine com pedido em frase ("barato pra 4 pessoas", "até R$ 60"): mesmo motor do Bão, um só lugar. */
export function searchByIntent(products: readonly Product[], query: string): IntentSearch | null {
  const text = plain(query);
  const cheap = new RegExp(CHEAP.source).test(text);
  const cleaned = cheap ? text.replace(CHEAP, " ") : query;
  const intent = extractDFLIntent(cleaned);
  if (!cheap && intent.people === null && intent.budget === null) return null;
  const results = recommendDFLProducts(products, { query: cleaned, sort: cheap ? "cheapest" : "relevance" }, 30);
  const understood = [
    intent.people !== null ? `${intent.people} ${intent.people === 1 ? "pessoa" : "pessoas"}` : "",
    intent.budget !== null ? `até ${money(intent.budget)}` : "",
    intent.comboOnly ? "combos" : "",
    ...intent.excludedTerms.map((term) => `sem ${term} na descrição`),
    cheap ? "do mais em conta" : "",
  ].filter(Boolean).join(" · ");
  return { understood, results };
}

/** Preço por lanche de um combo, só com composição completa e pelo menos dois lanches. */
export function pricePerSandwich(product: Product, byId: ReadonlyMap<string, Product>): string | null {
  if (!product.bundleItems?.length || !Number.isFinite(product.price) || product.price <= 0) return null;
  const count = servings(product, byId);
  return count !== null && count >= 2 ? `${money(product.price / count)} por lanche` : null;
}

/** Preço por litro da bebida, lido do volume no nome; só a partir de 1 litro. */
export function pricePerLitre(product: Product): string | null {
  if (plain(product.category) !== "bebidas" || !Number.isFinite(product.price) || product.price <= 0) return null;
  const match = /(\d+(?:[.,]\d+)?)\s*(ml|l|litros?)\b/i.exec(product.name);
  if (!match) return null;
  const amount = Number(match[1].replace(",", "."));
  const litres = match[2].toLowerCase() === "ml" ? amount / 1000 : amount;
  return Number.isFinite(litres) && litres >= 1 ? `${money(product.price / litres)} o litro` : null;
}

export type ModalAdvice = { kind: "fuller" | "combo"; product: Product; text: string; action: string };

/** Comparação dentro da personalização. Fala só quando há outra opção do cardápio comprovadamente melhor:
 * um lanche que já vem com todos os ingredientes escolhidos pelo mesmo valor ou menos, ou um combo com a mesma quantidade deste lanche por menos. */
export function modalAdvice(input: { product: Product; addonNames: readonly string[]; unitTotal: number; quantity: number; products: readonly Product[] }): ModalAdvice | null {
  const { product, addonNames, unitTotal, quantity, products } = input;
  if (!isSandwich(product)) return null;
  const usable = products.filter((p) => p.id !== product.id && p.disponivel === true && Number.isFinite(p.price) && p.price > 0);
  if (addonNames.length) {
    const base = product.detailsItems ?? [];
    if (!base.length) return null;
    const wanted = [...base, ...addonNames].map(plain);
    const fuller = usable.filter((p) => isSandwich(p) && cents(p.price) <= cents(unitTotal) && p.detailsItems?.length &&
      wanted.every((item) => p.detailsItems!.some((own) => plain(own) === item)))
      .sort((a, b) => a.price - b.price)[0];
    return fuller ? { kind: "fuller", product: fuller, text: `${fuller.name} já vem com tudo isso por ${money(fuller.price)}.`, action: "Comparar" } : null;
  }
  if (quantity < 2) return null;
  const byId = new Map(products.map((p) => [p.id, p]));
  const combo = usable.flatMap((candidate) => {
    const items = candidate.bundleItems ?? [];
    let same = 0, drinks = 0;
    for (const item of items) {
      if (item.productId === product.id) same += item.quantity;
      else if (plain(byId.get(item.productId)?.category) === "bebidas" && byId.get(item.productId)?.disponivel === true) drinks += item.quantity;
      else return [];
    }
    const saving = cents(product.price) * quantity - cents(candidate.price);
    return same === quantity && saving > 0 ? [{ candidate, drinks, saving: saving / 100 }] : [];
  }).sort((a, b) => a.candidate.price - b.candidate.price)[0];
  if (!combo) return null;
  return { kind: "combo", product: combo.candidate, action: "Ver combo",
    text: `${combo.candidate.name} traz ${quantity} ${product.name}${combo.drinks ? " e bebida" : ""} por ${money(combo.candidate.price)}: ${money(combo.saving)} a menos.` };
}

/** Recado de retiradas escolhidas em botões. Não muda preço: a equipe prepara conforme o recado. */
export function removalNote(labels: readonly string[]): string {
  return labels.length ? `Sem ${labels.map((label) => label.toLocaleLowerCase("pt-BR")).join(", ")}` : "";
}
