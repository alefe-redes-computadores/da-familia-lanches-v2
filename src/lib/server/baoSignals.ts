import { adminDb } from "@/lib/integration/server/admin";
import { BAO_SIGNALS_COLLECTION, SIGNAL_RETENTION_DAYS, type BaoSignalKind, type BaoOutcome } from "@/lib/baoSignals";

const MAX_DISTINCT = 150;
export const signalDay = (at = Date.now()) => new Date(at - 3 * 3_600_000).toISOString().slice(0, 10);

/** Apaga os dias fora do prazo (janela de 60 dias para trás, cobre períodos sem movimento). */
export async function pruneBaoSignals(): Promise<void> {
  try {
    const batch = adminDb.batch();
    for (let age = SIGNAL_RETENTION_DAYS; age < SIGNAL_RETENTION_DAYS + 60; age++) batch.delete(adminDb.collection(BAO_SIGNALS_COLLECTION).doc(signalDay(Date.now() - age * 86_400_000)));
    await batch.commit();
  } catch (error) { console.warn("[bao-signals]", error instanceof Error ? error.name : "UNKNOWN"); }
}

/** Contagem do dia; nunca derruba quem chamou. */
export async function recordBaoSignal(kind: BaoSignalKind, key: string): Promise<void> {
  if (!key) return;
  try {
    const ref = adminDb.collection(BAO_SIGNALS_COLLECTION).doc(signalDay());
    const firstOfDay = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const data = (snap.data() ?? {}) as Record<string, Record<string, number> | undefined>;
      const current = data[kind] ?? {};
      if (!(key in current) && Object.keys(current).length >= MAX_DISTINCT) return false;
      tx.set(ref, { [kind]: { [key]: (current[key] ?? 0) + 1 } }, { merge: true });
      return !snap.exists;
    });
    if (firstOfDay) await pruneBaoSignals();
  } catch (error) { console.warn("[bao-signals]", error instanceof Error ? error.name : "UNKNOWN"); }
}

/** Um número a mais no desfecho do dia; guarda no máximo 62 dias. */
export const BAO_QUALITY = "store_private/baoQuality";
export async function recordBaoOutcome(outcome: BaoOutcome): Promise<void> {
  try {
    const ref = adminDb.doc(BAO_QUALITY);
    await adminDb.runTransaction(async (tx) => {
      const days = { ...(((await tx.get(ref)).data()?.days ?? {}) as Record<string, Record<string, number>>) };
      const today = signalDay();
      days[today] = { ...days[today], [outcome]: (days[today]?.[outcome] ?? 0) + 1 };
      tx.set(ref, { days: Object.fromEntries(Object.entries(days).sort().slice(-62)) });
    });
  } catch (error) { console.warn("[bao-quality]", error instanceof Error ? error.name : "UNKNOWN"); }
}
