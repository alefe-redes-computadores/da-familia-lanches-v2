import type { RedeliveryView } from "@/lib/redelivery";

/** Nova tentativa pelo link público. Ler o acompanhamento não autoriza agir: o Entregas (dono do link) diz a qual
 * pedido ele pertence, só entre servidores, e quem pede confirma os 4 últimos números do telefone do pedido. */
export const PUBLIC_PHONE_TRIES = 5;

export function redeliveryScopeOrderId(data: unknown): string | null {
  const value = data as { contract?: unknown; version?: unknown; externalOrderId?: unknown } | null;
  return value && typeof value === "object" && value.contract === "dfl.tracking.redelivery" && value.version === 1 &&
    typeof value.externalOrderId === "string" && /^[A-Za-z0-9_-]{1,160}$/.test(value.externalOrderId) ? value.externalOrderId : null;
}

export function orderPhoneLast4(order: Record<string, unknown>): string | null {
  const customer = (order.customerSnapshot ?? {}) as Record<string, unknown>;
  const digits = String(customer.phoneE164 || customer.phone || order.userPhone || "").replace(/\D/g, "");
  return digits.length >= 8 ? digits.slice(-4) : null;
}

/** Quem só tem o link não vê o que já foi informado (recado, referência). */
export function publicRedeliveryView(view: RedeliveryView | null): Omit<RedeliveryView, "sent"> | null {
  if (!view) return null;
  return { state: view.state, version: view.version, feeCents: view.feeCents, ...(view.locationConfirmed ? { locationConfirmed: true as const } : {}) };
}
