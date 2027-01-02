import "server-only";
import { createHash } from "node:crypto";
import { adminDb } from "./admin";
import { buildIntegrationEvent, buildOutboxRecord, type IntegrationEventEnvelope } from "../contracts";
import { queueRedeliveryNotice, sendRedeliveryNotice } from "./redeliveryNotices";
import { drainIntegrationOutboxEvent } from "./relay";
import { integrationEventFingerprint, assertIntegrationReceipt } from "./receiptIntegrity";
import { acceptRedeliveryFee, applyRedeliveryDecision, applyRedeliveryFeeSettlement, redeliveryRequestsEnabled, redeliveryView, redeliveryRequestPayload, requestRedelivery, type RedeliveryInput } from "@/lib/redelivery";

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

export type RedeliveryAction = { action: "request"; input: RedeliveryInput } | { action: "accept_fee"; version: unknown; feeCents: unknown };

/** A autorização (dono do pedido) já foi conferida pela rota. Gravação e saída para o Entregas na mesma transação. */
export async function customerRedelivery(orderId: string, request: RedeliveryAction) {
  if (request.action === "request" && !redeliveryRequestsEnabled()) {
    throw Error("REDELIVERY_REQUEST_DISABLED");
  }
  const orderRef = adminDb.collection("Pedidos").doc(orderId);
  let notice: string | null = null;
  const eventId = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(orderRef);
    if (!snap.exists) throw Error("REDELIVERY_UNAVAILABLE");
    const order = snap.data() || {};
    if (order.sourceSystem !== "dfl_site") throw Error("REDELIVERY_UNAVAILABLE");
    const now = new Date().toISOString();
    const next = request.action === "request" ? requestRedelivery(order, request.input, now)
      : acceptRedeliveryFee(order, { version: request.version, feeCents: request.feeCents }, now);
    if (!next) return null;
    const type = request.action === "request" ? "order.redelivery_requested" : "order.redelivery_fee_accepted";
    const id = `${type}__${createHash("sha256").update(`${orderId}:${next.attemptId}:${next.version}`).digest("hex")}`;
    const payload = request.action === "request"
      ? redeliveryRequestPayload(next)
      : { attemptId: next.attemptId, version: next.version, feeCents: next.feeCents };
    const event = buildIntegrationEvent({ event_id: id, event_type: type, occurred_at: now, source_system: "dfl_site", entity_type: "order", entity_id: orderId, correlation_id: orderId, payload });
    // Histórico preservado: cada versão fica registrada, sem apagar a anterior.
    tx.update(orderRef, { redelivery: next });
    tx.set(orderRef.collection("redelivery_history").doc(`${next.version}-${request.action}`), { ...next, at: now });
    tx.create(adminDb.collection("integration_outbox").doc(encodeURIComponent(id)), buildOutboxRecord(event, now));
    notice = queueRedeliveryNotice(tx, { eventType: type, eventId: id, orderId, order, next, at: now });
    return id;
  });
  // O pedido está gravado; falha de transporte fica para o reenvio da fila.
  if (eventId) await drainIntegrationOutboxEvent(eventId).catch(() => null);
  if (eventId) await sendRedeliveryNotice(notice);
  const after = await orderRef.get();
  return redeliveryView(after.data() || {});
}

export async function consumeRedeliveryDecision(event: IntegrationEventEnvelope) {
  const payload = (event.payload && typeof event.payload === "object" ? event.payload : {}) as Record<string, unknown>;
  const orderId = text(payload.externalOrderId);
  if (event.source_system !== "dfl_entregas" || event.entity_type !== "delivery" || !/^[A-Za-z0-9_-]{1,160}$/.test(orderId) ||
      event.entity_id !== "site-order-v1__" + encodeURIComponent(orderId)) throw Error("Decisão de nova tentativa inválida.");
  const orderRef = adminDb.collection("Pedidos").doc(orderId);
  const inbox = adminDb.collection("integration_inbox").doc(encodeURIComponent(event.event_id));
  const fingerprint = integrationEventFingerprint(event);
  let notice: string | null = null;
  const result = await adminDb.runTransaction(async (tx) => {
    const [seen, snap] = await Promise.all([tx.get(inbox), tx.get(orderRef)]);
    if (seen.exists) { assertIntegrationReceipt(event, seen.data(), "order", orderId, fingerprint); return { already_processed: true, applied: false }; }
    const order = snap.data() || {};
    if (!snap.exists || order.sourceSystem !== "dfl_site") throw Error("Pedido do Site não encontrado.");
    const settlement = event.event_type === "delivery.redelivery_fee_settled";
    const next = (settlement ? applyRedeliveryFeeSettlement : applyRedeliveryDecision)(order, payload, event.occurred_at);
    const now = new Date().toISOString();
    if (next) {
      tx.update(orderRef, { redelivery: next });
      notice = queueRedeliveryNotice(tx, { eventType: event.event_type, eventId: event.event_id, orderId, order, next, at: event.occurred_at });
      // A decisão da loja entra no mesmo histórico das solicitações, sem segunda autoridade.
      tx.set(orderRef.collection("redelivery_history").doc(`${next.version}-${settlement ? "settled" : "decision"}-${createHash("sha256").update(event.event_id).digest("hex").slice(0, 16)}`), { ...next, at: event.occurred_at, source: "dfl_entregas" });
    }
    tx.create(inbox, { event_id: event.event_id, event_type: event.event_type, source_system: event.source_system, entity_type: event.entity_type,
      entity_id: event.entity_id, schema_version: event.schema_version, event_fingerprint_v1: fingerprint, local_entity_type: "order", local_entity_id: orderId,
      status: "processed", processing_outcome: next ? "applied" : "ignored_stale", received_at: now, processed_at: now, updated_at: now });
    return { already_processed: false, applied: Boolean(next) };
  });
  if (result.applied) await sendRedeliveryNotice(notice);
  return result;
}
