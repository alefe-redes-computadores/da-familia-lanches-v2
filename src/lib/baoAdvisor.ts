import type { Product } from "@/data/products";
import { extractDFLIntent, recommendDFLProducts, servings, type AssistRecommendation } from "@/lib/dflAssistRecommendations";
import { correctQuery } from "@/lib/catalogLexicon";
import { addonPolicy } from "@/lib/catalogAddonPolicy";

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

/** Busca da vitrine com pedido em frase ("barato pra 4 pessoas", "até R$ 60", "sem cebola e bacon"): mesmo motor do Bão. */
export function searchByIntent(products: readonly Product[], query: string): IntentSearch | null {
  const fixed = correctQuery(query, products);
  const text = plain(fixed.query);
  const cheap = new RegExp(CHEAP.source).test(text);
  const cleaned = cheap ? text.replace(CHEAP, " ") : fixed.query;
  const intent = extractDFLIntent(cleaned);
  if (!cheap && intent.people === null && intent.budget === null && intent.excludedTerms.length < 2) return null;
  const results = recommendDFLProducts(products, { query: cleaned, sort: cheap ? "cheapest" : "relevance" }, 60);
  const understood = [
    fixed.changed ? `“${fixed.query.trim()}”` : "",
    intent.people !== null ? `${intent.people} ${intent.people === 1 ? "pessoa" : "pessoas"}` : "",
    intent.budget !== null ? `até ${money(intent.budget)}` : "",
    intent.comboOnly ? "combos" : "",
    ...intent.excludedTerms.map((term) => `sem ${term} na descrição`),
    cheap ? "do mais em conta" : "",
  ].filter(Boolean).join(" · ");
  return { understood, results };
}

export type SearchRecovery = { label: string; query: string };
/** Resultado vazio: diz o que dá para afrouxar, com o número real. Nunca inventa opção. */
export function recoverIntentSearch(products: readonly Product[], query: string): SearchRecovery | null {
  const fixed = correctQuery(query, products).query;
  const intent = extractDFLIntent(plain(fixed).replace(CHEAP, " "));
  if (intent.budget === null) return null;
  const people = intent.people;
  const cheapest = recommendDFLProducts(products, { query: [/\blanches?\b/.test(plain(fixed)) ? "lanche" : "", people ? `pra ${people} pessoas` : ""].filter(Boolean).join(" "), sort: "cheapest" }, 1)[0];
  if (!cheapest) return null;
  const who = people && people > 1 ? ` para ${people} pessoas` : "";
  return { label: `O mais em conta${who} sai ${money(cheapest.estimatedProductTotal)}. Ver`, query: people ? `barato pra ${people} pessoas` : "barato" };
}

/** Preço por lanche de um combo, só com composição completa e pelo menos dois lanches. */
export function pricePerSandwich(product: Product, byId: ReadonlyMap<string, Product>): string | null {
  if (!product.bundleItems?.length || !Number.isFinite(product.price) || product.price <= 0) return null;
  const count = servings(product, byId);
  return count !== null && count >= 2 ? `${money(product.price / count)} por lanche` : null;
}

/** Bebida pelo volume escrito no nome: litros e a "família" (mesma bebida em outro tamanho). */
function drinkFacts(product: Product): { litres: number; family: string; perLitre: number } | null {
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

/** Mesma bebida em embalagem maior com litro mais barato. */
export function drinkAdvice(product: Product, products: readonly Product[]): ModalAdvice | null {
  const base = drinkFacts(product);
  if (!base) return null;
  const better = products.flatMap((candidate) => {
    const facts = candidate.id !== product.id && candidate.disponivel === true ? drinkFacts(candidate) : null;
    return facts && facts.family === base.family && facts.litres > base.litres && cents(facts.perLitre) < cents(base.perLitre) ? [{ candidate, facts }] : [];
  }).sort((a, b) => a.facts.perLitre - b.facts.perLitre)[0];
  if (!better) return null;
  return { kind: "drink", product: better.candidate, action: "Ver",
    text: `${better.candidate.name} por ${money(better.candidate.price)} sai ${money(better.facts.perLitre)} o litro.` };
}

export type ModalAdvice = { kind: "fuller" | "combo" | "drink"; product: Product; text: string; action: string; carry?: { removed?: string[]; observation?: string } };

/** Quantas vezes cada ingrediente aparece ("2 Hambúrgueres" vale dois). */
function counts(items: readonly string[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const item of items) {
    const match = /^\s*(\d+)\s*[x×]?\s+(.+)$/i.exec(item);
    const name = plain(match ? match[2] : item).replace(/s\b/g, "");
    out.set(name, (out.get(name) ?? 0) + (match ? Number(match[1]) : 1));
  }
  return out;
}
const contains = (item: string, removed: string) => ` ${plain(item).replace(/s\b/g, "")} `.includes(` ${plain(removed).replace(/s\b/g, "")} `);
const needsChoice = (p: Product) => addonPolicy(p).min > 0 || Boolean(p.addonGroups?.some((g) => g.min > 0));

/** Comparação dentro da personalização. Fala só quando outra opção do cardápio é comprovadamente melhor
 * PARA A MESMA CONFIGURAÇÃO: ingredientes, quantidades, retiradas e acompanhamentos. Recado livre não é
 * interpretável, então com observação digitada o Bão fica calado. */
export function modalAdvice(input: { product: Product; addonNames: readonly string[]; removed?: readonly string[]; observation?: string; unitTotal: number; quantity: number; products: readonly Product[] }): ModalAdvice | null {
  const { product, addonNames, unitTotal, quantity, products } = input;
  const removed = input.removed ?? [];
  if (input.observation?.trim() || !isSandwich(product)) return null;
  const usable = products.filter((p) => p.id !== product.id && p.disponivel === true && Number.isFinite(p.price) && p.price > 0 && !needsChoice(p));
  if (addonNames.length) {
    const base = (product.detailsItems ?? []).filter((item) => !removed.some((r) => contains(item, r)));
    if (!product.detailsItems?.length) return null;
    const wanted = counts([...base, ...addonNames]);
    const fuller = usable.filter((p) => {
      if (!isSandwich(p) || cents(p.price) > cents(unitTotal) || !p.detailsItems?.length) return false;
      if (product.includedExtras && !p.includedExtras) return false;
      const own = counts(p.detailsItems);
      if (![...wanted].every(([name, n]) => (own.get(name) ?? 0) >= n)) return false;
      // O que o cliente tirou não pode voltar: só vale se a outra opção também permitir retirar.
      return removed.every((r) => !p.detailsItems!.some((item) => contains(item, r)) || Boolean(p.removableIngredients?.some((own) => plain(own.label) === plain(r))));
    }).sort((a, b) => a.price - b.price)[0];
    if (!fuller) return null;
    const carried = removed.filter((r) => fuller.detailsItems!.some((item) => contains(item, r)));
    return { kind: "fuller", product: fuller, action: "Comparar", ...(carried.length ? { carry: { removed: carried } } : {}),
      text: `${fuller.name} já vem com tudo isso por ${money(fuller.price)}${carried.length ? `, e também dá para tirar ${carried.join(" e ").toLocaleLowerCase("pt-BR")}` : ""}.` };
  }
  if (quantity < 2) return null;
  const byId = new Map(products.map((p) => [p.id, p]));
  const combo = usable.flatMap((candidate) => {
    const items = candidate.bundleItems ?? [];
    let same = 0, drinks = 0;
    for (const item of items) {
      // Item do combo com recado próprio pode ter preparo diferente do lanche avulso.
      if (item.productId === product.id && !item.note) same += item.quantity;
      else if (plain(byId.get(item.productId)?.category) === "bebidas" && byId.get(item.productId)?.disponivel === true) drinks += item.quantity;
      else return [];
    }
    const saving = cents(product.price) * quantity - cents(candidate.price);
    return same === quantity && saving > 0 ? [{ candidate, drinks, saving: saving / 100 }] : [];
  }).sort((a, b) => a.candidate.price - b.candidate.price)[0];
  if (!combo) return null;
  const note = removed.length ? `${removalNote(removed)} nos ${quantity} ${product.name}` : "";
  return { kind: "combo", product: combo.candidate, action: "Ver combo", ...(note ? { carry: { observation: note } } : {}),
    text: `${combo.candidate.name} traz ${quantity} ${product.name}${combo.drinks ? " e bebida" : ""} por ${money(combo.candidate.price)}: ${money(combo.saving)} a menos.${note ? " A retirada vai anotada." : ""}` };
}

/** Recado de retiradas escolhidas em botões. Não muda preço: a equipe prepara conforme o recado. */
export function removalNote(labels: readonly string[]): string {
  return labels.length ? `Sem ${labels.map((label) => label.toLocaleLowerCase("pt-BR")).join(", ")}` : "";
}
