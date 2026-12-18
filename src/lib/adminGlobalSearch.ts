/** UX08: busca global do painel. Procura só nos pedidos que a tela já carregou (nenhuma leitura nova). */
import { adminOrderSearchText, type AdminOrder } from "./adminOrders";
import { normalizarStatus } from "./orderUtils";
import { normalizeQuickSearch } from "./adminQuickSearch";

export type OrderTab = "cozinha" | "agendados" | "expedicao" | "concluidos" | "cancelados";
export type OrderHit = { id: string; title: string; hint: string; tab: OrderTab };

export function orderTabForStatus(status: unknown): OrderTab {
  const s = normalizarStatus(status as string);
  if (s === "Agendado") return "agendados";
  if (s === "Pronto" || s === "Saiu para Entrega") return "expedicao";
  if (s === "Finalizado") return "concluidos";
  if (s === "Cancelado") return "cancelados";
  return "cozinha";
}

const money = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "";
};

/** Todos os termos digitados precisam aparecer no pedido. Busca vazia ou de 1 letra não devolve nada. */
export function searchOrders(orders: ReadonlyArray<AdminOrder>, query: string, limit = 6): OrderHit[] {
  const terms = normalizeQuickSearch(query).split(" ").filter(Boolean);
  if (!terms.length || terms.join("").length < 2) return [];
  const hits: OrderHit[] = [];
  for (const order of orders) {
    const text = adminOrderSearchText(order);
    if (!terms.every((term) => text.includes(term))) continue;
    const status = normalizarStatus(order.status as string);
    const name = String(order.userName || order.customerSnapshot?.name || "Cliente").trim() || "Cliente";
    const delivery = order.tipoEntrega === "pickup" ? "Retirada" : "Entrega";
    hits.push({
      id: String(order.id),
      title: `#${String(order.id).slice(-8).toUpperCase()} · ${name}`,
      hint: [status, delivery, money(order.total)].filter(Boolean).join(" · "),
      tab: orderTabForStatus(status),
    });
    if (hits.length >= limit) break;
  }
  return hits;
}
