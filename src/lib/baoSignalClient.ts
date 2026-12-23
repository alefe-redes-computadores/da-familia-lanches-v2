import { signalTerm, type BaoOutcome } from "@/lib/baoSignals";

const sent = new Set<string>();
/** Uma vez por termo em cada visita; falhar não muda nada para o cliente. */
export function sendBaoSignal(kind: "search" | "unanswered", value: string | null | undefined): void {
  const term = signalTerm(value);
  if (!term || typeof window === "undefined" || sent.has(`${kind}:${term}`) || sent.size >= 10) return;
  sent.add(`${kind}:${term}`);
  void fetch("/api/customer/bao-signal", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, term }) }).catch(() => {});
}

/** Desfecho de uma resposta: só o tipo, nunca o que foi perguntado. No máximo 40 por visita. */
let outcomes = 0;
export function sendBaoOutcome(outcome: BaoOutcome): void {
  if (typeof window === "undefined" || outcomes >= 40) return;
  outcomes++;
  void fetch("/api/customer/bao-signal", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "outcome", term: outcome }) }).catch(() => {});
}
