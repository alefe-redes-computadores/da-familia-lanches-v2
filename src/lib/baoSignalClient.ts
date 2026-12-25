import { signalTerm, type BaoOutcome, type BaoTopic } from "@/lib/baoSignals";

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

const post = (kind: "topic" | "party" | "learned" | "feedback", term: string) => {
  if (sent.has(`${kind}:${term}`)) return;
  sent.add(`${kind}:${term}`);
  void fetch("/api/customer/bao-signal", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, term }) }).catch(() => {});
};
const TOPICS_KEY = "dfl-bao-topics";
const visitTopics = (): string[] => { try { return JSON.parse(window.sessionStorage.getItem(TOPICS_KEY) || "[]"); } catch { return []; } };
/** Uma vez por assunto em cada visita; só o nome do assunto, nunca a pergunta. */
export function sendBaoTopic(topic: BaoTopic | null, unanswered: boolean): void {
  if (!topic || typeof window === "undefined") return;
  post("topic", `${topic}_asked`);
  if (unanswered) post("topic", `${topic}_unknown`);
  try { window.sessionStorage.setItem(TOPICS_KEY, JSON.stringify([...new Set([...visitTopics(), topic])])); } catch {}
}
export function sendBaoParty(people: number | null | undefined): void {
  if (typeof window !== "undefined" && Number.isInteger(people) && people! >= 2 && people! <= 30) post("party", `p${people}`);
}
/** Pedido registrado nesta visita: marca quais assuntos perguntados terminaram em pedido. */
export function noteBaoOrder(): void {
  if (typeof window === "undefined") return;
  for (const topic of visitTopics()) post("topic", `${topic}_ordered`);
}
/** "Não ajudou": marca o assunto, sem o texto. */
export function sendBaoBad(topic: BaoTopic | null): void {
  if (topic && typeof window !== "undefined") post("topic", `${topic}_bad`);
}
/** Um ensinamento foi usado nesta conversa: resolveu ou não. */
export function sendBaoLearned(term: string, solved: boolean): void {
  if (typeof window !== "undefined") post("learned", `${solved ? "ok" : "miss"}:${term}`);
}
/** Elogio, sugestão ou reclamação: só o tipo e o item citado. */
export function sendBaoFeedback(key: string): void {
  if (typeof window !== "undefined") post("feedback", key);
}
