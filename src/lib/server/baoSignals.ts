import { adminDb } from "@/lib/integration/server/admin";
import { BAO_SIGNALS_COLLECTION, type BaoSignalKind } from "@/lib/baoSignals";

const MAX_DISTINCT = 150;
export const signalDay = (at = Date.now()) => new Date(at - 3 * 3_600_000).toISOString().slice(0, 10);

/** Contagem do dia; nunca derruba quem chamou. */
export async function recordBaoSignal(kind: BaoSignalKind, key: string): Promise<void> {
  if (!key) return;
  try {
    const ref = adminDb.collection(BAO_SIGNALS_COLLECTION).doc(signalDay());
    await adminDb.runTransaction(async (tx) => {
      const data = ((await tx.get(ref)).data() ?? {}) as Record<string, Record<string, number> | undefined>;
      const current = data[kind] ?? {};
      if (!(key in current) && Object.keys(current).length >= MAX_DISTINCT) return;
      tx.set(ref, { [kind]: { [key]: (current[key] ?? 0) + 1 } }, { merge: true });
    });
  } catch (error) { console.warn("[bao-signals]", error instanceof Error ? error.name : "UNKNOWN"); }
}
