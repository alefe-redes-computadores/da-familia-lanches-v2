import { orderCreatedTimestamp } from "@/lib/adminOrders";
/** Leituras sobre os pedidos já carregados no painel. Não grava, não consulta e não cria regra nova. */
import { normalizarStatus } from "@/lib/orderUtils";
import type { AdminOrder } from "@/lib/adminOrders";

const digits = (value: unknown) => String(value ?? "").replace(/\D/g, "").slice(-11);
const phoneOf = (order: AdminOrder) => digits(order.userPhone || order.phone || order.customerSnapshot?.phoneE164 || order.customerSnapshot?.phone);
const money = (value: unknown) => (Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0);
const millis = (order: AdminOrder) => {
  const value = order.data ?? order.createdAt;
  if (value && typeof value.toMillis === "function") return value.toMillis();
  if (value && typeof value.seconds === "number") return value.seconds * 1000;
  const parsed = Date.parse(String(value ?? ""));
  return Number.isFinite(parsed) ? parsed : 0;
};

export type LoyaltyRule = { everyOrders: number; discountType: "fixed" | "percent"; discountValue: number; minOrder: number };
export type LoyaltySimulation = {
  finishedOrders: number; withoutAccount: number; customers: number;
  rewardedCustomers: number; rewards: number; oneAway: number; estimatedCost: number;
};

/** A fidelidade só conta pedidos Finalizados de clientes com conta (mesma regra da concessão). */
export function simulateLoyalty(orders: AdminOrder[], rule: LoyaltyRule): LoyaltySimulation {
  const every = Math.max(1, Math.floor(rule.everyOrders));
  const byCustomer = new Map<string, number[]>();
  let finishedOrders = 0, withoutAccount = 0;
  for (const order of orders) {
    if (normalizarStatus(order.status) !== "Finalizado") continue;
    finishedOrders += 1;
    const id = String(order.userId ?? "").trim();
    if (!id) { withoutAccount += 1; continue; }
    byCustomer.set(id, [...(byCustomer.get(id) ?? []), money(order.total)]);
  }
  const result = { finishedOrders, withoutAccount, customers: byCustomer.size, rewardedCustomers: 0, rewards: 0, oneAway: 0, estimatedCost: 0 };
  for (const totals of byCustomer.values()) {
    const rewards = Math.floor(totals.length / every);
    if (rewards) result.rewardedCustomers += 1;
    result.rewards += rewards;
    if (totals.length % every === every - 1) result.oneAway += 1;
    // Estimativa: valor fixo por benefício, ou o percentual sobre o pedido médio do próprio cliente.
    const average = totals.reduce((sum, value) => sum + value, 0) / totals.length;
    result.estimatedCost += rewards * (rule.discountType === "percent" ? Math.max(average, rule.minOrder) * rule.discountValue / 100 : rule.discountValue);
  }
  result.estimatedCost = Math.round(result.estimatedCost * 100) / 100;
  return result;
}

export type CustomerRecord = {
  orders: number; finished: number; cancelled: number; spent: number; average: number;
  firstAt: number; lastAt: number; favorites: { name: string; quantity: number }[]; whatsappConsent: boolean;
};

/** Mesma pessoa = mesma conta ou mesmo telefone. Sem um dos dois não há ficha. */
export function customerRecord(current: AdminOrder, orders: AdminOrder[]): CustomerRecord | null {
  const id = String(current.userId ?? "").trim(), phone = phoneOf(current);
  if (!id && phone.length < 10) return null;
  const mine = orders.filter((order) => (id && String(order.userId ?? "") === id) || (phone.length >= 10 && phoneOf(order) === phone));
  if (!mine.length) return null;
  const finished = mine.filter((order) => normalizarStatus(order.status) === "Finalizado");
  const spent = finished.reduce((sum, order) => sum + money(order.total), 0);
  const items = new Map<string, number>();
  for (const order of finished) {
    for (const item of Array.isArray(order.itens) ? order.itens : []) {
      const name = String(item?.name ?? item?.nome ?? "").trim();
      if (name) items.set(name, (items.get(name) ?? 0) + Math.max(1, money(item?.quantity ?? item?.quantidade)));
    }
  }
  const times = mine.map(millis).filter(Boolean);
  const latest = [...mine].sort((a, b) => millis(b) - millis(a))[0];
  return {
    orders: mine.length,
    finished: finished.length,
    cancelled: mine.filter((order) => normalizarStatus(order.status) === "Cancelado").length,
    spent: Math.round(spent * 100) / 100,
    average: finished.length ? Math.round((spent / finished.length) * 100) / 100 : 0,
    firstAt: times.length ? Math.min(...times) : 0,
    lastAt: times.length ? Math.max(...times) : 0,
    favorites: [...items].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map(([name, quantity]) => ({ name, quantity })),
    whatsappConsent: latest.whatsappNotificationsConsent === true,
  };
}

/** CX25: usos e desconto concedido por cupom, só com o que está nos pedidos informados. */
export function couponUsageSummary(orders: AdminOrder[], now = Date.now()) {
  const month = (stamp: number) => { const d = new Date(stamp - 3 * 3_600_000); return d.getUTCFullYear() * 12 + d.getUTCMonth(); };
  const byCode = new Map<string, { uses: number; discount: number }>(); let monthUses = 0;
  for (const order of orders) {
    const code = typeof order.cupom === "string" ? order.cupom.trim().toUpperCase() : "";
    if (!code || order.rewardId || /cancel/i.test(String(order.status))) continue;
    const entry = byCode.get(code) ?? { uses: 0, discount: 0 };
    byCode.set(code, { uses: entry.uses + 1, discount: entry.discount + Math.max(0, Number(order.desconto) || 0) });
    const stamp = orderCreatedTimestamp(order);
    if (stamp > 0 && month(stamp) === month(now)) monthUses++;
  }
  return { byCode, monthUses };
}

/** CX29: participantes (contas com pedido finalizado), benefícios usados e valor concedido, nos pedidos informados. */
export function loyaltyNumbers(orders: AdminOrder[]) {
  const customers = new Set<string>(); let redeemed = 0, granted = 0;
  for (const order of orders) {
    const status = String(order.status);
    if (/finaliz/i.test(status) && typeof order.userId === "string" && order.userId && order.customerMode !== "guest") customers.add(order.userId);
    if (order.rewardId && !/cancel/i.test(status)) { redeemed++; granted += Math.max(0, Number(order.desconto) || 0); }
  }
  return { participants: customers.size, redeemed, granted };
}
