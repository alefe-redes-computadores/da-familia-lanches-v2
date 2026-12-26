import "server-only";
import type { Transaction } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import { redeliveryNotice, redeliveryNoticeKey, redeliveryNoticesEnabled } from "@/lib/redeliveryNotice";
import type { Redelivery } from "@/lib/redelivery";
import { drainMessagingIntentFastLane } from "./messagingFastLane";

/** Grava a intenção na mesma transação da mudança; uma por momento, pedido, tentativa, versão e valor. */
export function queueRedeliveryNotice(tx: Transaction, input: { eventType: string; eventId: string; orderId: string; order: Record<string, unknown>; next: Redelivery; at: string }): string | null {
  if (!redeliveryNoticesEnabled(process.env)) return null;
  const notice = redeliveryNotice(input.eventType, input.next);
  if (!notice) return null;
  const customer = (input.order.customerSnapshot ?? {}) as Record<string, unknown>;
  const id = `intent-redelivery-v1__${redeliveryNoticeKey(input.orderId, notice)}`;
  tx.set(adminDb.collection("integration_notification_intents").doc(encodeURIComponent(id)), {
    intent_id: id, intent_type: "commercial_message", messaging_event_type: input.eventType, messaging_source: "site",
    source_event_id: input.eventId, source_event_type: input.eventType, source_event_occurred_at: input.at,
    order_id: input.orderId, customer_phone: String(customer.phoneE164 || customer.phone || input.order.userPhone || ""),
    customer_name: String(customer.name || input.order.userName || "Cliente").slice(0, 120),
    redelivery_notice: notice, messaging_eligible: true, status: "pending", schema_version: 1, created_at: input.at, updated_at: input.at,
  });
  return encodeURIComponent(id);
}

/** Entrega imediata ao robô depois da transação; falha deixa o aviso na fila, sem repetir a mudança. */
export async function sendRedeliveryNotice(intentId: string | null) {
  if (intentId) await drainMessagingIntentFastLane(intentId).catch(() => null);
}
