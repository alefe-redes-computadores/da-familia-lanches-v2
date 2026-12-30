import "server-only";
import { adminDb } from "./admin";
import type { EntregasOutcome } from "../../entregasOutcome";

/** Guarda no pedido a última resposta do Entregas. Não muda etapa, valores nem a hora do status. */
export async function recordEntregasSync(orderId: string, status: string, eventId: string, outcome: EntregasOutcome, reason = "") {
  const ref = adminDb.collection("Pedidos").doc(orderId);
  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    // Uma resposta atrasada de etapa antiga não cobre a situação atual.
    if (!snap.exists || snap.data()?.status !== status) return;
    const previous = snap.data()?.entregasSync;
    // Um ACK legado sem resultado não apaga evidência para o mesmo evento.
    if (previous?.eventId === eventId && previous.outcome !== "not_sent" &&
        (outcome === "not_sent" || outcome === "received")) return;
    tx.update(ref, { entregasSync: { status, eventId, outcome, reason, at: new Date().toISOString() } });
  });
}
