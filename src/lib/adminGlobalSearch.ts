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

/* ---- Produtos e cupons (mesma busca, sem leitura propria: quem chama entrega as listas ja carregadas) ---- */
export type SearchableProduct = { id: string; name: string; price?: number; category?: string; disponivel?: boolean; description?: string };
export type SearchableCoupon = {
  code: string; active: boolean; description?: string; type?: string; value?: number; minOrder?: number;
  startsAt?: { toMillis(): number } | null; expiresAt?: { toMillis(): number } | null;
};
export type CatalogHit = { id: string; title: string; hint: string; kind: "produto" | "cupom" };

const matchesAll = (text: string, query: string) => {
  const terms = normalizeQuickSearch(query).split(" ").filter(Boolean);
  if (!terms.length || terms.join("").length < 2) return false;
  const haystack = normalizeQuickSearch(text);
  return terms.every((term) => haystack.includes(term));
};

export function searchProducts(products: ReadonlyArray<SearchableProduct>, query: string, limit = 4): CatalogHit[] {
  const hits: CatalogHit[] = [];
  for (const product of products) {
    if (!matchesAll(`${product.name} ${product.category || ""} ${product.description || ""}`, query)) continue;
    hits.push({
      id: product.id, kind: "produto", title: product.name,
      hint: ["Produto", money(product.price), product.disponivel === false ? "Indisponível" : "À venda"].filter(Boolean).join(" · "),
    });
    if (hits.length >= limit) break;
  }
  return hits;
}

export function couponStatusLabel(coupon: SearchableCoupon, now: number = Date.now()) {
  if (!coupon.active) return "Pausado";
  const start = coupon.startsAt?.toMillis?.();
  const end = coupon.expiresAt?.toMillis?.();
  if (typeof start === "number" && start > now) return "Agendado";
  if (typeof end === "number" && end < now) return "Vencido";
  return "No ar";
}

export function searchCoupons(coupons: ReadonlyArray<SearchableCoupon>, query: string, limit = 4, now: number = Date.now()): CatalogHit[] {
  const hits: CatalogHit[] = [];
  for (const coupon of coupons) {
    if (!matchesAll(`${coupon.code} ${coupon.description || ""}`, query)) continue;
    const value = coupon.type === "percent" ? `${Number(coupon.value) || 0}%` : money(coupon.value);
    hits.push({ id: coupon.code, kind: "cupom", title: coupon.code, hint: ["Cupom", couponStatusLabel(coupon, now), value].filter(Boolean).join(" · ") });
    if (hits.length >= limit) break;
  }
  return hits;
}
