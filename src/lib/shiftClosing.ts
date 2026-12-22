/** Fechamento do turno no Admin: só lê o que já existe (pedidos, cardápio e modo da loja). Não muda nada. */
import type { AdminOrder } from "@/lib/adminOrders";
import { isAwaitingCommercialAcceptance } from "@/lib/adminOrders";
import { isPixPaymentPending } from "@/lib/baoMoments";
import { normalizarStatus } from "@/lib/orderUtils";

export type ShiftItem = { key: string; label: string; tab: "cozinha" | "expedicao" | "agendados" | "catalogo" | "operacao"; blocking: boolean };
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function shiftClosing(input: { orders: readonly AdminOrder[]; pausedProducts: number; storeMode?: string }): ShiftItem[] {
  const status = (o: AdminOrder) => normalizarStatus(String(o.status ?? ""));
  const { orders, pausedProducts, storeMode } = input;
  const waiting = orders.filter(isAwaitingCommercialAcceptance).length;
  const cooking = orders.filter((o) => status(o) === "Em Produção" || (status(o) === "Pendente" && !isAwaitingCommercialAcceptance(o))).length;
  const delivering = orders.filter((o) => ["Pronto", "Saiu para Entrega"].includes(status(o))).length;
  // Agendado ainda não precisa estar pago nem entregue hoje.
  const pix = orders.filter((o) => status(o) !== "Agendado" && isPixPaymentPending(o)).length;
  const scheduled = orders.filter((o) => status(o) === "Agendado").length;
  const items: ShiftItem[] = [];
  if (waiting) items.push({ key: "aceite", label: plural(waiting, "pedido aguardando aceite", "pedidos aguardando aceite"), tab: "cozinha", blocking: true });
  if (cooking) items.push({ key: "preparo", label: plural(cooking, "pedido em preparo", "pedidos em preparo"), tab: "cozinha", blocking: true });
  if (delivering) items.push({ key: "entrega", label: plural(delivering, "pedido pronto ou em entrega", "pedidos prontos ou em entrega"), tab: "expedicao", blocking: true });
  if (pix) items.push({ key: "pix", label: plural(pix, "Pix a confirmar", "Pix a confirmar"), tab: "cozinha", blocking: true });
  if (scheduled) items.push({ key: "agendados", label: plural(scheduled, "pedido agendado para depois", "pedidos agendados para depois"), tab: "agendados", blocking: false });
  if (pausedProducts) items.push({ key: "pausados", label: plural(pausedProducts, "item pausado no cardápio", "itens pausados no cardápio"), tab: "catalogo", blocking: false });
  if (storeMode === "force_open") items.push({ key: "forcada", label: "A loja está aberta à força, fora do horário automático", tab: "operacao", blocking: false });
  return items;
}
