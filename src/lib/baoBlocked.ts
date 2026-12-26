/** O cliente pediu pelo nome um combo que saiu por falta de um item: o Bão explica e mostra saídas. Puro, sem trocar nada. */
import type { Product } from "@/data/products";
import { findBaoMentions } from "@/lib/baoPlan";
import { pausedReason } from "@/lib/comboAvailability";

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function baoBlockedCombo(text: string, all: readonly Product[], budget: number | null): { text: string; rows: Product[] } | null {
  if (!all.some((product) => product.pausedComponents?.length)) return null;
  // Só para reconhecer o nome: o item bloqueado continua fora de qualquer conta.
  const named = all.map((product) => product.pausedComponents?.length ? { ...product, disponivel: true } : product);
  const hit = findBaoMentions(named, text).find((mention) => mention.candidates.length > 0 && mention.candidates.every((product) => product.pausedComponents?.length));
  if (!hit) return null;
  const blocked = hit.candidates[0];
  const open = all.filter((product) => product.disponivel !== false);
  const fits = (product: Product) => budget === null || product.price <= budget;
  const near = (a: Product, b: Product) => Number(fits(b)) - Number(fits(a)) || Math.abs(a.price - blocked.price) - Math.abs(b.price - blocked.price);
  const combos = open.filter((product) => product.bundleItems?.length).sort(near).slice(0, 3);
  const parts = [...new Set((blocked.bundleItems ?? []).map((item) => item.productId))]
    .flatMap((id) => open.filter((product) => product.id === id)).slice(0, 4 - Math.min(combos.length, 2));
  const rows = [...combos, ...parts].slice(0, 4);
  const lead = `${blocked.name} não está disponível agora, ${pausedReason(blocked)}.`;
  if (!rows.length) return { text: lead, rows };
  const offer = combos.length && parts.length ? "Separei outros combos e o que ainda sai avulso" : combos.length ? "Separei outros combos" : "Estes itens dele ainda saem avulsos";
  const limit = budget === null ? "" : rows.some(fits) ? "" : ` O mais em conta que separei custa ${money(Math.min(...rows.map((product) => product.price)))}, acima do seu limite de ${money(budget)}.`;
  return { text: `${lead} ${offer}; nada entra no pedido sem você escolher.${limit}`, rows };
}
