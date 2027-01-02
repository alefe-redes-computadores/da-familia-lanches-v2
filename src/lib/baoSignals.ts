/**
 * Sinais para o Bão Gestor: buscas sem resultado, perguntas sem resposta e pedidos recusados. Só contagem por dia, sem
 * conta, telefone ou aparelho. O termo é texto digitado: os filtros reduzem, mas NÃO garantem que não seja pessoal
 * (um nome próprio passa). Por isso há descarte após SIGNAL_RETENTION_DAYS.
 */
import { FEEDBACK_KEY, type BaoFeedbackKind } from "@/lib/baoFeedback";
export type BaoSignalKind = "search" | "unanswered" | "refusal" | "topic" | "party" | "learned" | "feedback";
/** Assunto da conversa (nunca o texto): quantas visitas perguntaram, ficaram sem resposta e pediram depois. */
export const BAO_TOPICS = ["payment", "delivery", "ingredients", "personalization"] as const;
export type BaoTopic = (typeof BAO_TOPICS)[number];
export const TOPIC_KEY = /^(payment|delivery|ingredients|personalization)_(asked|unknown|ordered|bad)$/;
/** Uso de um ensinamento da loja: resolveu ou continuou sem resposta. A chave é o termo que o gestor cadastrou. */
export const LEARNED_KEY = /^(ok|miss):[a-z0-9][a-z0-9 ]{2,31}$/;
export const PARTY_KEY = /^p([1-9]|[12][0-9]|30)$/;
export function baoTopicOf(text: string): BaoTopic | null {
  const said = String(text ?? "").slice(0, 240).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/\b(pix|cartao|dinheiro|pagamento|pagar|vale|sodexo|alelo|ticket|bandeira|troco|credito|debito)\b/.test(said)) return "payment";
  if (/\b(entrega\w*|frete|taxa|bairro|retirad\w*|retirar)\b/.test(said)) return "delivery";
  if (/\b(personaliz\w*|tirar|adicional|adicionar|sem o|sem a)\b/.test(said)) return "personalization";
  if (/\b(ingredientes?|vem (no|na|nele|nela)|leva|composicao|tem (bacon|queijo|cebola|tomate|ovo|presunto|milho))\b/.test(said)) return "ingredients";
  return null;
}
export type BaoTopicCount = { topic: BaoTopic; asked: number; unknown: number; ordered: number; bad: number; unknownRecent: number; unknownPrior: number };
export const BAO_SIGNALS_COLLECTION = "bao_signals";
export const SIGNAL_RETENTION_DAYS = 14;
/** Palavras que indicam endereço, identificação ou contato: o termo inteiro é descartado. */
const PERSONAL = /\b(rua|avenida|av|travessa|praca|bairro|casa|apto|apartamento|bloco|cep|cpf|rg|nome|chamo|telefone|celular|zap|whatsapp|senha|endereco|moro)\b/;

/** Termo curto e sem dado pessoal reconhecível, ou "" (não guarda). */
export function signalTerm(value: unknown): string {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw || raw.length > 32 || /[\d@]/.test(raw)) return "";
  const term = raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]+/g, " ").trim();
  return term.length >= 3 && term.split(" ").length <= 3 && !PERSONAL.test(term) ? term : "";
}

/** Recusas que o gestor pode resolver; o resto é técnico ou do próprio aparelho. */
export const REFUSAL_LABELS: Record<string, string> = {
  PRODUCT_UNAVAILABLE: "item indisponível na hora de fechar",
  ADDON_UNAVAILABLE: "adicional indisponível",
  PRICE_CHANGED: "preço mudou durante o pedido",
  DELIVERY_CHANGED: "taxa de entrega mudou durante o pedido",
  COUPON_INVALID: "cupom recusado",
  ADDRESS_INVALID: "endereço não aceito",
  SCHEDULE_REQUIRED: "tentativa com a loja fechada",
  SCHEDULE_UNAVAILABLE: "horário de agendamento indisponível",
  STORE_PICKUP_ONLY: "tentativa de entrega em modo somente retirada",
  PAYMENT_DISABLED: "forma de pagamento desligada",
  PAYMENT_CHANGE_SHORT: "troco menor que o total do pedido",
};
export const refusalKey = (code: string) => code.startsWith("COUPON_") ? "COUPON_INVALID" : code.startsWith("SCHEDULE_") && code !== "SCHEDULE_REQUIRED" ? "SCHEDULE_UNAVAILABLE" : code;

/** Qualidade das respostas: só contagem por desfecho e por dia. Nenhum texto de conversa, conta ou aparelho. */
export const BAO_OUTCOMES = ["answered", "unknown", "handoff", "helped", "not_helped"] as const;
export type BaoOutcome = (typeof BAO_OUTCOMES)[number];
export type BaoQuality = Record<BaoOutcome, number>;
export const isBaoOutcome = (value: unknown): value is BaoOutcome => (BAO_OUTCOMES as readonly unknown[]).includes(value);
export function summarizeQuality(days: Record<string, Record<string, unknown>>, since: string): BaoQuality {
  const total = Object.fromEntries(BAO_OUTCOMES.map((key) => [key, 0])) as BaoQuality;
  for (const [day, counts] of Object.entries(days)) if (day > since) for (const key of BAO_OUTCOMES) if (typeof counts?.[key] === "number") total[key] += counts[key] as number;
  return total;
}

export type BaoSignalSummary = { feedback?: { kind: BaoFeedbackKind; subject: string; count: number }[]; qualityRecent?: BaoQuality; singles?: { term: string; source: "busca" | "pergunta" }[]; fresh?: string[]; learned?: Record<string, { ok: number; miss: number }>; topics?: BaoTopicCount[]; party?: { people: number; count: number }[]; quality?: BaoQuality; ignored?: string[]; coverageMonthStart?: number | null; days: number; searches: { term: string; count: number }[]; unanswered: { term: string; count: number }[]; refusals: { code: string; label: string; count: number }[] };

/** `recentSince`: dias (campo `day`) depois dele são "a semana atual"; o resto, a anterior. */
export function summarizeSignals(docs: readonly Record<string, unknown>[], recentSince = ""): BaoSignalSummary {
  const counter = (list: readonly Record<string, unknown>[], field: string, key: string) =>
    list.reduce((sum, doc) => sum + (Number((doc[field] as Record<string, unknown> | undefined)?.[key]) || 0), 0);
  const recent = docs.filter((doc) => String(doc.day ?? "") > recentSince), prior = docs.filter((doc) => String(doc.day ?? "") <= recentSince);
  const topics = BAO_TOPICS.map((topic) => ({ topic, asked: counter(docs, "topic", `${topic}_asked`), unknown: counter(docs, "topic", `${topic}_unknown`), ordered: counter(docs, "topic", `${topic}_ordered`), bad: counter(docs, "topic", `${topic}_bad`),
    unknownRecent: counter(recent, "topic", `${topic}_unknown`), unknownPrior: counter(prior, "topic", `${topic}_unknown`) })).filter((item) => item.asked > 0);
  const party = Array.from({ length: 30 }, (_, index) => ({ people: index + 1, count: counter(docs, "party", `p${index + 1}`) })).filter((item) => item.count > 0).sort((a, b) => b.count - a.count);
  const total = (field: string) => {
    const sum = new Map<string, number>();
    for (const doc of docs) for (const [key, value] of Object.entries((doc[field] as Record<string, unknown>) ?? {})) if (typeof value === "number") sum.set(key, (sum.get(key) ?? 0) + value);
    return [...sum].sort((a, b) => b[1] - a[1]);
  };
  // Termo visto uma única vez pode ser engano ou algo pessoal: só aparece o que se repetiu.
  const terms = (field: string) => total(field).filter(([, count]) => count > 1).slice(0, 60).map(([term, count]) => ({ term, count }));
  const singles = (["search", "unanswered"] as const).flatMap((field) => total(field).filter(([, count]) => count === 1).slice(0, 40).map(([term]) => ({ term, source: field === "search" ? "busca" as const : "pergunta" as const })));
  const keys = (list: readonly Record<string, unknown>[]) => new Set(list.flatMap((doc) => ["search", "unanswered"].flatMap((field) => Object.keys((doc[field] as object) ?? {}))));
  const before = keys(prior), fresh = before.size ? [...keys(recent)].filter((term) => !before.has(term)) : [];
  const learned: Record<string, { ok: number; miss: number }> = {};
  for (const [key, count] of total("learned")) if (LEARNED_KEY.test(key)) { const [how, term] = key.split(":"); (learned[term] ??= { ok: 0, miss: 0 })[how as "ok" | "miss"] += count; }
  const feedback = total("feedback").filter(([key]) => FEEDBACK_KEY.test(key)).slice(0, 40).map(([key, count]) => { const [kind, subject] = key.split(":"); return { kind: kind as BaoFeedbackKind, subject, count }; });
  return { feedback, singles, fresh, learned, topics, party, days: docs.length, searches: terms("search"), unanswered: terms("unanswered"), refusals: total("refusal").filter(([code]) => REFUSAL_LABELS[code]).map(([code, count]) => ({ code, label: REFUSAL_LABELS[code], count })) };
}
