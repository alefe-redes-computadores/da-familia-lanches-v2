/** O que o Entregas fez com o aviso do Site. Receber não é aplicar: sem resposta explícita, nada se afirma. */
export type EntregasOutcome = "applied" | "already_applied" | "pending" | "refused" | "received" | "not_sent";
const KNOWN = ["applied", "already_applied", "pending", "refused"];

export function entregasOutcome(ack: unknown): { outcome: Exclude<EntregasOutcome, "not_sent">; reason: string } {
  const value = (ack ?? {}) as { outcome?: unknown; outcome_reason?: unknown };
  const outcome = KNOWN.includes(String(value.outcome)) ? String(value.outcome) as Exclude<EntregasOutcome, "not_sent"> : "received";
  return { outcome, reason: typeof value.outcome_reason === "string" ? value.outcome_reason.slice(0, 80) : "" };
}

const REASONS: Record<string, string> = {
  return_open: "a entrega voltou para a loja e o retorno está em aberto",
  cancelled: "o pedido está cancelado lá",
  stale_revision: "lá existe uma atualização mais nova",
};
/** Linha do cartão do Admin; vazio quando não há divergência a mostrar. */
export function entregasSyncLine(order: Record<string, unknown>): string {
  const sync = order.entregasSync as { status?: unknown; outcome?: unknown; reason?: unknown } | undefined;
  if (!sync || sync.status !== order.status) return "";
  if (sync.outcome === "refused") return `O Entregas não aplicou "${String(sync.status)}": ${REASONS[String(sync.reason)] ?? "confira o pedido lá"}.`;
  if (sync.outcome === "pending") return "O Entregas recebeu, mas ainda não aplicou esta etapa.";
  if (sync.outcome === "not_sent") return "Gravado aqui. Ainda não chegou ao Entregas; o reenvio é automático.";
  return "";
}
