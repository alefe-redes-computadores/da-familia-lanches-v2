import "server-only";
import { adminDb } from "./admin";
import type { EntregasOutcome } from "../../entregasOutcome";
import { orderDateToMillis } from "../../orderCompat";

/** Guarda no pedido a última resposta do Entregas. Não muda etapa, valores nem a hora do status. */
export async function recordEntregasSync(orderId: string, status: string, eventId: string, outcome: EntregasOutcome, reason = "", occurredAt = "") {
  const ref = adminDb.collection("Pedidos").doc(orderId);
  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    // Uma resposta atrasada de etapa antiga não cobre a situação atual.
    if (!snap.exists || snap.data()?.status !== status) return;
    const current = snap.data();
    const previous = current?.entregasSync;
    const eventAt = orderDateToMillis(occurredAt);
    // Uma segunda passagem pela mesma etapa não autoriza um ACK antigo a cobrir a nova tentativa.
    if (eventAt && (eventAt < orderDateToMillis(current?.statusUpdatedAt) || eventAt < orderDateToMillis(previous?.occurredAt))) return;
    // Um ACK legado sem resultado não apaga evidência para o mesmo evento.
    if (previous?.eventId === eventId && previous.outcome !== "not_sent" &&
        (outcome === "not_sent" || outcome === "received")) return;
    tx.update(ref, { entregasSync: { status, eventId, outcome, reason, ...(eventAt ? { occurredAt } : {}), at: new Date().toISOString() } });
  });
}
