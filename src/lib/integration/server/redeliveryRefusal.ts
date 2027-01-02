import "server-only";
import { adminDb } from "./admin";
import { refuseRedelivery } from "../../redelivery";

/** O Entregas recusou de vez um pedido do cliente: o Site para de dizer que a solicitação foi recebida. */
export async function recordRedeliveryRefusal(orderId: string, sent: { attemptId?: unknown; version?: unknown }) {
  const orderRef = adminDb.collection("Pedidos").doc(orderId);
  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(orderRef);
    const next = snap.exists ? refuseRedelivery(snap.data() || {}, sent) : null;
    if (next) {
      tx.update(orderRef, { redelivery: next });
      tx.set(orderRef.collection("redelivery_history").doc(`${next.version}-refused`), { ...next, at: new Date().toISOString() });
    }
  });
}
