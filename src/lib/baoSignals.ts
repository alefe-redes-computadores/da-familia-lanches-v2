/**
 * Sinais para o Bão Gestor: buscas sem resultado, perguntas sem resposta e pedidos recusados. Só contagem por dia, sem
 * conta, telefone ou aparelho. O termo é texto digitado: os filtros reduzem, mas NÃO garantem que não seja pessoal
 * (um nome próprio passa). Por isso há descarte após SIGNAL_RETENTION_DAYS.
 */
export type BaoSignalKind = "search" | "unanswered" | "refusal";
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

export type BaoSignalSummary = { quality?: BaoQuality; ignored?: string[]; coverageMonthStart?: number | null; days: number; searches: { term: string; count: number }[]; unanswered: { term: string; count: number }[]; refusals: { code: string; label: string; count: number }[] };

export function summarizeSignals(docs: readonly Record<string, unknown>[]): BaoSignalSummary {
  const total = (field: string) => {
    const sum = new Map<string, number>();
    for (const doc of docs) for (const [key, value] of Object.entries((doc[field] as Record<string, unknown>) ?? {})) if (typeof value === "number") sum.set(key, (sum.get(key) ?? 0) + value);
    return [...sum].sort((a, b) => b[1] - a[1]);
  };
  // Termo visto uma única vez pode ser engano ou algo pessoal: só aparece o que se repetiu.
  const terms = (field: string) => total(field).filter(([, count]) => count > 1).slice(0, 60).map(([term, count]) => ({ term, count }));
  return { days: docs.length, searches: terms("search"), unanswered: terms("unanswered"), refusals: total("refusal").filter(([code]) => REFUSAL_LABELS[code]).map(([code, count]) => ({ code, label: REFUSAL_LABELS[code], count })) };
}
