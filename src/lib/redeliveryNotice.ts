/** Avisos das etapas de nova tentativa (MSG/D01–D05): dados que o robô precisa para escrever a mensagem.
 * Desligado por padrão: os modelos do robô existem só em docs/integration/redelivery-bot, sem publicação.
 * Nenhuma regra de cobrança nasce aqui; tudo sai do estado já gravado em `Redelivery`. */
import type { Redelivery } from "@/lib/redelivery";

export type RedeliveryMoment = "requested" | "fee_informed" | "confirmed_free" | "declined" | "fee_accepted" | "fee_paid";
export type RedeliveryNotice = { moment: RedeliveryMoment; version: number; attempt_id: string; fee_cents: number | null };

export const REDELIVERY_MESSAGE_EVENTS = [
  "order.redelivery_requested", "order.redelivery_fee_accepted", "delivery.redelivery_decided", "delivery.redelivery_fee_settled",
] as const;
export const isRedeliveryMessageEvent = (eventType: string) => (REDELIVERY_MESSAGE_EVENTS as readonly string[]).includes(eventType);

export const redeliveryNoticesEnabled = (env: Record<string, string | undefined>) => env.DFL_REDELIVERY_NOTICES === "1";

const BY_EVENT: Record<string, (next: Redelivery) => RedeliveryMoment | null> = {
  "order.redelivery_requested": () => "requested",
  "order.redelivery_fee_accepted": () => "fee_accepted",
  "delivery.redelivery_fee_settled": (next) => next.feeState === "paid" ? "fee_paid" : null,
  "delivery.redelivery_decided": (next) => next.status === "declined" ? "declined" : next.status !== "confirmed" ? null
    : next.feeState === "proposed" ? "fee_informed" : next.feeState === "none" ? "confirmed_free" : null,
};

export function redeliveryNotice(eventType: string, next: Redelivery): RedeliveryNotice | null {
  const moment = BY_EVENT[eventType]?.(next);
  return moment ? { moment, version: next.version, attempt_id: next.attemptId, fee_cents: next.feeCents } : null;
}

/** Uma identidade por fato: a mesma decisão repetida não gera outra mensagem; outra tentativa,
 * versão ou valor proposto é outro fato. A versão reinicia a cada tentativa, por isso ela sozinha não basta. */
export const redeliveryNoticeKey = (orderId: string, notice: RedeliveryNotice) =>
  [notice.moment, orderId, notice.attempt_id, notice.version, notice.fee_cents ?? 0].join("__");

const STILL_TRUE: Record<RedeliveryMoment, (current: Redelivery) => boolean> = {
  requested: (c) => c.status === "requested",
  fee_informed: (c) => c.status === "confirmed" && c.feeState === "proposed",
  confirmed_free: (c) => c.status === "confirmed" && c.feeState === "none",
  declined: (c) => c.status === "declined",
  fee_accepted: (c) => c.status === "confirmed" && c.feeState === "accepted",
  fee_paid: (c) => c.feeState === "paid",
};

/** Aviso que já não descreve a situação atual não deve sair. */
export const redeliveryNoticeIsStale = (notice: RedeliveryNotice, current: Redelivery | null) =>
  !current || current.attemptId !== notice.attempt_id || current.version !== notice.version
  || (current.feeCents ?? 0) !== (notice.fee_cents ?? 0) || !STILL_TRUE[notice.moment]?.(current);

const text = (value: unknown) => typeof value === "string" ? value : "";

/** Autoridade do pedido para uma mensagem de retentativa; null = ainda é verdade e pode seguir.
 * Fora o pagamento da taxa, nada sai depois que o pedido deixou de estar devolvido à loja. */
export function redeliveryMessageBlock(order: Record<string, unknown>, value: unknown): string | null {
  const notice = value as RedeliveryNotice | null | undefined;
  if (!notice || typeof notice !== "object" || !STILL_TRUE[notice.moment]) return "redelivery_notice_invalid";
  if (order.tipoEntrega === "pickup") return "redelivery_pickup";
  if (/cancel|reembols|devolv/i.test(text(order.status))) return "redelivery_order_cancelled";
  const current = order.redelivery as Redelivery | undefined;
  // O pagamento continua verdadeiro depois que o pedido volta para a rua ou é entregue.
  if (notice.moment === "fee_paid") return redeliveryNoticeIsStale(notice, current ?? null) ? "redelivery_stale" : null;
  if (/finaliz|entregue|conclu/i.test(text(order.status)) || order.deliveryTrackingEvent !== "delivery.failed"
    || text(order.deliveryFailedAttemptId) !== notice.attempt_id) return "redelivery_order_moved_on";
  return redeliveryNoticeIsStale(notice, current ?? null) ? "redelivery_stale" : null;
}
