/** Próximos passos do Bão: saem do estado da conversa (simulação, orçamento, pessoas, adicionais e retiradas do cadastro),
 * cada um executa algo de verdade e o que já foi usado não volta. Puro: não grava nem mexe na sacola. */
import type { Product } from "@/data/products";
import { quoteBaoPlan, needsProductChoice, plainSpeech, EMPTY_BAO_PLAN, type BaoPlan, type BaoPlanLine, type BaoAddonsFor } from "@/lib/baoPlan";

export type BaoSuggestion = { key: string; label: string; /** Nova simulação a mostrar; sem ela, o rótulo é uma fala. */ plan?: BaoPlan; text?: string };
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const lower = (value: string) => value.toLocaleLowerCase("pt-BR");
const cents = (value: number) => Math.round(value * 100);
const isDrink = (product: Product) => product.category === "bebidas";
const insideOf = (product: Product) => ` ${plainSpeech(`${product.name} ${product.description} ${(product.detailsItems ?? []).join(" ")}`)} `;

export type BaoSuggestionInput = {
  plan: BaoPlan; products: readonly Product[]; addonsFor: BaoAddonsFor;
  /** Segunda opção da última escolha, para comparar. */
  alternative?: Product;
  /** Rótulos e falas já usados nesta conversa. */
  used?: readonly string[];
};

const withLine = (plan: BaoPlan, index: number, line: BaoPlanLine): BaoPlan => ({ ...plan, lines: plan.lines.map((item, at) => at === index ? line : item) });

export function suggestBaoNext({ plan, products, addonsFor, alternative, used = [] }: BaoSuggestionInput): BaoSuggestion[] {
  const quote = quoteBaoPlan(plan, products, addonsFor);
  if (!quote.rows.length) return [];
  const left = plan.budget === null ? null : cents(plan.budget) - cents(quote.subtotal);
  const fits = (price: number) => left === null || cents(price) <= left;
  const said = new Set(used.map(plainSpeech));
  const index = plan.lines.findIndex((line) => { const row = quote.rows.find((item) => item.product.id === line.productId); return row && !isDrink(row.product); });
  const row = index >= 0 ? quote.rows.find((item) => item.product.id === plan.lines[index].productId)! : null;
  const line = index >= 0 ? plan.lines[index] : null;
  const hasDrink = quote.rows.some((item) => isDrink(item.product));
  const list: BaoSuggestion[] = [];

  if (row && line && !line.extra?.length && !needsProductChoice(row.product)) {
    const addon = addonsFor(row.product).filter((item) => item.disponivel !== false && fits(item.price * line.quantity) && !insideOf(row.product).includes(` ${plainSpeech(item.name)} `))
      // A ordem que a loja deu aos adicionais decide qual oferecer primeiro.
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999) || a.price - b.price)[0];
    if (addon) list.push({ key: "addon", label: `Acrescentar ${lower(addon.name)}`, plan: withLine(plan, index, { ...line, extra: [addon.name] }) });
  }
  if (row && line?.extra?.length) {
    const removal = (row.product.removableIngredients ?? []).map((item) => item.label).find((label) => !line.without.includes(plainSpeech(label)));
    if (removal) list.push({ key: "removal", label: `Retirar ${lower(removal)}`, plan: withLine(plan, index, { ...line, without: [...line.without, plainSpeech(removal)] }) });
  }
  if (!hasDrink && left !== null && left > 0) {
    const drink = products.filter((product) => isDrink(product) && product.disponivel !== false && !needsProductChoice(product) && cents(product.price) <= left).sort((a, b) => a.price - b.price)[0];
    if (drink) list.push({ key: "drink", label: `Ver bebida até ${money(left / 100)}`, plan: { ...plan, lines: [...plan.lines, { productId: drink.id, quantity: 1, without: [] }] } });
  }
  if (hasDrink && row) list.push({ key: "nodrink", label: "Manter sem a bebida", plan: { ...plan, lines: plan.lines.filter((item) => quote.rows.some((entry) => entry.product.id === item.productId && !isDrink(entry.product))) } });
  if (row && line && (line.extra?.length || line.without.length)) list.push({ key: "original", label: "Voltar à opção original", plan: withLine(plan, index, { productId: line.productId, quantity: line.quantity, without: [] }) });
  if (row && alternative && alternative.id !== row.product.id && plan.lines.length === 1) list.push({ key: "compare", label: `Comparar com ${alternative.name}`, text: `${row.product.name} ou ${alternative.name}?` });
  if (row && quote.units === 1 && !plan.people) {
    const two: BaoPlan = { ...EMPTY_BAO_PLAN, budget: plan.budget, people: 2, lines: [{ ...plan.lines[index], quantity: 2 }] };
    if (plan.budget === null || quoteBaoPlan(two, products, addonsFor).overBudget === null) list.push({ key: "two", label: "Montar para 2 pessoas", plan: two });
  }
  return list.filter((item) => !said.has(plainSpeech(item.label))).slice(0, 3);
}

const ADD = /\b(coloca\w*|bota\w*|poe|por|acrescent\w+|adicion\w+|inclu\w+)\b/;
const REMOVE = /\b(tira\w*|retira\w*|remove\w*)\b/;

/** "Gostei do primeiro, mas coloca ovo e tira o tomate": ajusta o item já em conversa, só com adicional do cadastro. */
export function readBaoCustomize(text: string, plan: BaoPlan, shown: readonly Product[], addonsFor: BaoAddonsFor): BaoPlan | null {
  const said = plainSpeech(text);
  if (!ADD.test(said) && !REMOVE.test(said)) return null;
  const planSandwiches = plan.lines
    .map((line, index) => ({ line, index, product: shown.find((item) => item.id === line.productId) }))
    .filter((entry): entry is { line: BaoPlan["lines"][number]; index: number; product: Product } => Boolean(entry.product && !isDrink(entry.product) && !entry.product.bundleItems?.length));
  const inPlan = planSandwiches.length === 1 ? planSandwiches[0].product : undefined;
  const ordinal = /\b(segundo)\b/.test(said)
    ? shown[1]
    : /\b(primeiro)\b/.test(said)
      ? shown[0]
      : /\b(esse|este|nele|dele)\b/.test(said) && shown.length === 1 && plan.lines.length <= 1
        ? shown[0]
        : undefined;
  const product = ordinal ?? inPlan ?? (plan.lines.length || shown.length > 1 ? undefined : shown[0]);
  if (!product || isDrink(product) || product.bundleItems?.length) return null;
  const matching = plan.lines.map((line,index) => line.productId === product.id ? index : -1).filter(index => index >= 0);
  if (plan.lines.length && matching.length !== 1) return null;
  const target = matching[0];
  const current = target !== undefined ? plan.lines[target] : { productId: product.id, quantity: 1, without: [] as string[] };
  if (current.quantity !== 1) return null; // a escolha de unidades exige confirmação
  // Cada verbo vale para o que vem depois dele, até o próximo verbo.
  const parts = said.split(/(?=\b(?:coloca\w*|bota\w*|poe|acrescent\w+|adicion\w+|inclu\w+|tira\w*|retira\w*|remove\w*|sem)\b)/);
  const extra = new Set(current.extra ?? []), without = new Set(current.without);
  for (const part of parts) {
    const removing = REMOVE.test(part) || /^sem\b/.test(part.trim());
    if (removing) {
      for (const word of part.split(" ").slice(1)) if (word.length >= 3 && insideOf(product).includes(` ${word} `)) { without.add(word); extra.forEach((name) => { if (plainSpeech(name).includes(word)) extra.delete(name); }); }
    } else if (ADD.test(part)) {
      for (const addon of addonsFor(product)) {
        const name = plainSpeech(addon.name).replace(/^(?:adicional de |mais )/, "");
        if (addon.disponivel !== false && ` ${part} `.includes(` ${name} `)) { extra.add(addon.name); without.delete(name); }
      }
    }
  }
  const same = extra.size === (current.extra?.length ?? 0) && without.size === current.without.length;
  if (same) return null;
  const updated = { ...current, without: [...without], ...(extra.size ? { extra: [...extra] } : {}) };
  return { ...plan, people: plan.lines.length ? plan.people : null, lines: target === undefined ? [...plan.lines, updated] : plan.lines.map((line,index) => index === target ? updated : line) };
}

/** "E se acrescentar uma bebida?": o que cabe no que sobrou — uma para cada um ou uma maior para dividir. */
export function baoDrinkChoices(plan: BaoPlan, products: readonly Product[], addonsFor: BaoAddonsFor): BaoSuggestion[] {
  const quote = quoteBaoPlan(plan, products, addonsFor);
  if (!quote.rows.length || plan.budget === null) return [];
  const left = cents(plan.budget) - cents(quote.subtotal);
  const drinks = products.filter((product) => isDrink(product) && product.disponivel !== false && !needsProductChoice(product)).sort((a, b) => a.price - b.price);
  const people = plan.people ?? 1;
  const add = (product: Product, quantity: number): BaoPlan => ({ ...plan, lines: [...plan.lines, { productId: product.id, quantity, without: [] }] });
  const each = drinks.find((product) => cents(product.price) * people <= left);
  const big = drinks.find((product) => /\b(?:[1-9](?:[.,]\d)? ?l|litro)/i.test(product.name) && cents(product.price) <= left);
  return [
    ...(each && people > 1 ? [{ key: "each", label: "Uma bebida para cada", plan: add(each, people) }] : each ? [{ key: "one", label: `Acrescentar ${each.name}`, plan: add(each, 1) }] : []),
    ...(big && people > 1 ? [{ key: "share", label: "Uma para compartilhar", plan: add(big, 1) }] : []),
  ];
}
