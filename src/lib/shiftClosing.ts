/** Fechamento do turno no Admin: só lê o que já existe (pedidos, cardápio e modo da loja). Não muda nada. */
import type { AdminOrder } from "@/lib/adminOrders";
import { isAwaitingCommercialAcceptance } from "@/lib/adminOrders";
import { isPixPaymentPending } from "@/lib/baoMoments";
import { normalizarStatus } from "@/lib/orderUtils";

export type ShiftKey = "aceite" | "preparo" | "entrega" | "pix" | "agendados" | "pausados" | "forcada";
export type ShiftItem = { key: ShiftKey; label: string; count: number | null; tab: "cozinha" | "expedicao" | "agendados" | "catalogo" | "operacao"; group: "open" | "watch" };
export type ShiftClosing = { openOrders: number; items: ShiftItem[]; hint: string };

/** `pausedProducts: null` = cardápio ainda não confirmado: não vira zero. */
export function shiftClosing(input: { orders: readonly AdminOrder[]; pausedProducts: number | null; storeMode?: string }): ShiftClosing {
  const status = (o: AdminOrder) => normalizarStatus(String(o.status ?? ""));
  const { orders, pausedProducts, storeMode } = input;
  const waiting = orders.filter(isAwaitingCommercialAcceptance).length;
  const cooking = orders.filter((o) => status(o) === "Em Produção" || (status(o) === "Pendente" && !isAwaitingCommercialAcceptance(o))).length;
  const delivering = orders.filter((o) => ["Pronto", "Saiu para Entrega"].includes(status(o))).length;
  // Agendado ainda não precisa estar pago nem entregue hoje.
  const pix = orders.filter((o) => !["Agendado", "Finalizado", "Cancelado"].includes(status(o)) && isPixPaymentPending(o)).length;
  const scheduled = orders.filter((o) => status(o) === "Agendado").length;
  const items: ShiftItem[] = [];
  const add = (key: ShiftKey, label: string, count: number | null, tab: ShiftItem["tab"], group: ShiftItem["group"]) => items.push({ key, label, count, tab, group });
  if (waiting) add("aceite", "Aguardando aceite", waiting, "cozinha", "open");
  if (cooking) add("preparo", "Em preparo", cooking, "cozinha", "open");
  if (delivering) add("entrega", "Prontos ou em entrega", delivering, "expedicao", "open");
  // O Pix é um detalhe dos pedidos acima: não entra de novo na soma.
  if (pix) add("pix", "Com Pix a confirmar", pix, "cozinha", "open");
  if (scheduled) add("agendados", "Agendamentos futuros", scheduled, "agendados", "watch");
  if (pausedProducts !== 0) add("pausados", "Produtos pausados", pausedProducts, "catalogo", "watch");
  if (storeMode === "force_open") add("forcada", "Loja aberta fora do horário", null, "operacao", "watch");
  const openOrders = waiting + cooking + delivering;
  const hint = waiting ? "Comece pelos pedidos que ainda aguardam aceite."
    : delivering && !cooking ? "Falta só concluir o que está pronto ou na rua."
    : pix && openOrders ? "Confirme o Pix antes de concluir esses pedidos."
    : storeMode === "force_open" && !openOrders ? "A loja segue aberta à força: volte ao horário automático antes de sair."
    : "";
  return { openOrders, items, hint };
}
