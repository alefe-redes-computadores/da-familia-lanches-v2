"use client";
import { updateGuestOrderStatus, type GuestOrderMemory } from "@/lib/guestContinuity";
import { normalizarStatus } from "@/lib/orderUtils";

/** Uma leitura só do andamento do pedido de convidado, usada pela página inicial e por "Meus pedidos".
 * O identificador não basta: o servidor exige a chave aleatória guardada no aparelho. */
export const needsGuestRefresh = (order: GuestOrderMemory) =>
  Boolean(order.trackingKey) && Date.now() - order.createdAt < 14 * 86400000 && !["Finalizado", "Cancelado"].includes(normalizarStatus(order.status));

export async function refreshGuestOrder(order: GuestOrderMemory) {
  const controller = new AbortController(); const timer = window.setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch("/api/customer/guest-order-status", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId: order.id, trackingKey: order.trackingKey }),
      signal: controller.signal, cache: "no-store",
    });
    if (!response.ok) throw Error("STATUS_NOT_CONFIRMED");
    const data = await response.json() as { ok?: boolean; status?: string } & Parameters<typeof updateGuestOrderStatus>[2];
    if (!data?.ok || typeof data.status !== "string") throw Error("STATUS_NOT_CONFIRMED");
    if (!updateGuestOrderStatus(order.id, data.status, data)) throw Error("LOCAL_STATUS_NOT_CONFIRMED");
  } finally { window.clearTimeout(timer); }
}
