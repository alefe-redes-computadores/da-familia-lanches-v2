import { auth } from "@/lib/firebase";
import { historySnapshot, type HistoryTarget } from "@/lib/changeHistory";

export const HISTORY_EVENT = "dfl:change-history";
export async function historyRequest(path: string, body?: unknown) {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("SEM_SESSAO");
  const response = await fetch(path, { method: body ? "POST" : "GET", cache: "no-store", headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(String(data?.error || response.status));
  return data;
}
/** Depois de salvar. Falhar aqui nunca desfaz nem bloqueia o salvamento. */
export function recordChange(target: HistoryTarget, before: unknown) {
  void historyRequest("/api/admin/history", { action: "record", target, before: historySnapshot(before) })
    .then(() => window.dispatchEvent(new CustomEvent(HISTORY_EVENT, { detail: target })))
    .catch(() => undefined);
}
