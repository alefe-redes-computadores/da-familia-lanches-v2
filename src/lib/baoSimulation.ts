/** Simulação da compra no Bão: a mesma conta do pedido da conversa (BaoPlan), com orçamento, retomada em outro dia
 * e revalidação contra o cardápio de agora. Puro, em centavos; não grava sacola nem pedido. */
import type { Product } from "@/data/products";
import { pausedReason } from "@/lib/comboAvailability";
import { quoteBaoPlan, EMPTY_BAO_PLAN, type BaoPlan, type BaoAddonsFor } from "@/lib/baoPlan";

export const BAO_SIMULATION_DAYS = 7;
const cents = (value: number) => Math.round(value * 100);

type Bundle = { product: Product; portions: number };
const line = (product: Product, quantity: number) => ({ productId: product.id, quantity, without: [] as string[] });

/** Um lanche por pessoa dentro do orçamento. Combo entra só quando sai mais barato que o mesmo número de
 * avulsos (completando com o avulso mais em conta); sem isso, avulsos que variam enquanto couber. */
export function composeBaoGroupPlan(singles: readonly Product[], people: number, budget: number, bundles: readonly Bundle[] = []): BaoPlan | null {
  const pool = [...singles].filter((product) => product.disponivel !== false && Number.isFinite(product.price)).sort((a, b) => a.price - b.price);
  if (!pool.length || people < 2 || people > 30) return null;
  const limit = cents(budget);
  let total = cents(pool[0].price) * people;
  let best: { bundle: Product; times: number; rest: number; total: number } | null = null;
  for (const { product, portions } of bundles) {
    if (product.disponivel === false || !Number.isFinite(product.price) || !Number.isInteger(portions) || portions < 2) continue;
    for (let times = 1; times <= Math.ceil(people / portions); times++) {
      const rest = Math.max(0, people - times * portions);
      const value = times * cents(product.price) + rest * cents(pool[0].price);
      if (value < total && value <= limit && (!best || value < best.total)) best = { bundle: product, times, rest, total: value };
    }
  }
  if (best) return { ...EMPTY_BAO_PLAN, lines: [line(best.bundle, best.times), ...(best.rest ? [line(pool[0], best.rest)] : [])], budget, people };
  const chosen = Array<Product>(people).fill(pool[0]);
  if (total > limit) return null;
  for (let seat = 1; seat < people && seat < pool.length; seat++) {
    const next = total - cents(chosen[seat].price) + cents(pool[seat].price);
    if (next > limit) break;
    chosen[seat] = pool[seat]; total = next;
  }
  const lines = [...new Set(chosen)].map((product) => line(product, chosen.filter((item) => item === product).length));
  return { ...EMPTY_BAO_PLAN, lines, budget, people };
}

const signature = (lines: BaoPlan["lines"]) => lines.map((entry) => `${entry.productId}x${entry.quantity}${entry.without.join()}${(entry.extra ?? []).join()}`).join("|");
export const isBaoComposed = (plan: BaoPlan) => plan.lines.length > 0 && plan.composed === signature(plan.lines);
const marked = (plan: BaoPlan): BaoPlan => ({ ...plan, composed: signature(plan.lines) });

/** Refaz a montagem do próprio Bão com as pessoas e o limite de agora. Se nada cabe no limite, mostra a mais em conta
 * (a tela diz que passou) em vez de repetir a montagem feita para outro número. `avoid`: pediu outra opção. */
export function recomposeBaoGroup(people: number, budget: number | null, singles: readonly Product[], bundles: readonly Bundle[] = [], avoid: readonly string[] = []): BaoPlan | null {
  const open = singles.filter((product) => !avoid.includes(product.id));
  const pool = [...open].filter((product) => product.disponivel !== false && Number.isFinite(product.price)).sort((a, b) => a.price - b.price);
  if (!pool.length || people < 1 || people > 30) return null;
  const fit = budget !== null ? composeBaoGroupPlan(pool, people, budget, bundles.filter((entry) => !avoid.includes(entry.product.id))) : null;
  return marked(fit ?? { ...EMPTY_BAO_PLAN, lines: [line(pool[0], people)], budget, people });
}

export type BaoSimulationSnapshot = { v: 1; owner: string; savedAt: number; budget: number | null; people: number | null; lines: { productId: string; quantity: number; without: string[]; extra?: string[]; unit: number }[] };

/** Só o necessário para retomar: itens, quantidades, orçamento, pessoas e o preço visto (para avisar se mudou). */
export function serializeBaoSimulation(plan: BaoPlan, products: readonly Product[], owner: string, now: number, addonsFor?: BaoAddonsFor): string | null {
  if (!plan.lines.length || (plan.budget === null && plan.people === null)) return null;
  const rows = quoteBaoPlan(plan, products, addonsFor).rows;
  if (!rows.length) return null;
  const lines = rows.map((row) => ({ productId: row.product.id, quantity: row.quantity, without: row.without, ...(row.addons.length || row.extra.length ? { extra: [...row.addons.map((addon) => addon.name), ...row.extra] } : {}), unit: row.unit }));
  return JSON.stringify({ v: 1, owner, savedAt: now, budget: plan.budget, people: plan.people, lines } satisfies BaoSimulationSnapshot);
}

/** Só volta para o mesmo dono e dentro da validade; conteúdo estranho é descartado. */
export function restoreBaoSimulation(raw: string | null, owner: string, now: number): BaoSimulationSnapshot | null {
  if (!raw || raw.length > 8_000) return null;
  try {
    const saved = JSON.parse(raw) as BaoSimulationSnapshot;
    const amount = (value: unknown) => value === null || (typeof value === "number" && Number.isFinite(value) && value >= 0);
    if (saved?.v !== 1 || (saved.owner !== owner && saved.owner !== "guest") || !amount(saved.budget) || !amount(saved.people)) return null;
    if (typeof saved.savedAt !== "number" || saved.savedAt > now + 60_000 || now - saved.savedAt > BAO_SIMULATION_DAYS * 86_400_000) return null;
    const good = Array.isArray(saved.lines) && saved.lines.length > 0 && saved.lines.length <= 12 && saved.lines.every((line) =>
      line && typeof line.productId === "string" && Number.isInteger(line.quantity) && line.quantity > 0 && line.quantity <= 30 && Array.isArray(line.without) && amount(line.unit));
    return good ? saved : null;
  } catch { return null; }
}

/** "hoje", "ontem" ou "há N dias", pelo calendário do aparelho. */
export function baoSimulationAge(savedAt: number, now: number): string {
  const day = (time: number) => { const date = new Date(time); return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()); };
  const days = Math.round((day(now) - day(savedAt)) / 86_400_000);
  return days <= 0 ? "Mais cedo" : days === 1 ? "Ontem" : `Há ${days} dias`;
}

export type BaoRevalidation = {
  plan: BaoPlan;
  /** Itens que saíram do cardápio e mudanças de preço, em frase de gente. */
  changes: string[];
  /** Combo publicado com exatamente os mesmos itens, mais barato que a conta atual. A escolha anterior não muda sozinha. */
  offer: { product: Product; regular: number; saving: number } | null;
};

export function revalidateBaoSimulation(saved: BaoSimulationSnapshot, products: readonly Product[], addonsFor?: BaoAddonsFor): BaoRevalidation {
  const byId = new Map(products.map((product) => [product.id, product]));
  const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const changes: string[] = [];
  const kept = saved.lines.filter((line) => {
    const product = byId.get(line.productId);
    if (!product || product.disponivel === false) { changes.push(`${product?.name ?? "Um item"} não está disponível agora${product && pausedReason(product) ? `, ${pausedReason(product)}` : ""}.`); return false; }
    // O preço visto inclui os adicionais: compara a mesma composição.
    const unit = quoteBaoPlan({ ...EMPTY_BAO_PLAN, lines: [{ productId: line.productId, quantity: 1, without: line.without, ...(line.extra ? { extra: line.extra } : {}) }] }, products, addonsFor).rows[0]?.unit ?? product.price;
    if (cents(unit) !== cents(line.unit)) changes.push(`${product.name} passou de ${money(line.unit)} para ${money(unit)}.`);
    return true;
  });
  const plan: BaoPlan = { ...EMPTY_BAO_PLAN, budget: saved.budget, people: saved.people, lines: kept.map(({ productId, quantity, without, extra }) => ({ productId, quantity, without, ...(extra ? { extra } : {}) })) };
  const quote = quoteBaoPlan(plan, products, addonsFor);
  const wanted = new Map<string, number>();
  for (const row of quote.rows) wanted.set(row.product.id, (wanted.get(row.product.id) ?? 0) + row.quantity);
  // Com adicional ou retirada, o combo não é "os mesmos itens": não é comparado.
  const plain = plan.lines.every((line) => !line.without.length && !line.extra?.length);
  const offer = products.filter((product) => plain && product.disponivel !== false && product.bundleItems?.length && cents(product.price) < cents(quote.subtotal))
    .filter((product) => {
      const inside = new Map<string, number>();
      for (const part of product.bundleItems!) inside.set(part.productId, (inside.get(part.productId) ?? 0) + part.quantity);
      return inside.size === wanted.size && [...inside].every(([id, quantity]) => wanted.get(id) === quantity);
    }).sort((a, b) => a.price - b.price)[0];
  return { plan, changes, offer: offer ? { product: offer, regular: quote.subtotal, saving: (cents(quote.subtotal) - cents(offer.price)) / 100 } : null };
}
