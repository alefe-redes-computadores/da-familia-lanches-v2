/** Avisos das etapas de nova tentativa (MSG/D01–D05): dados que o robô precisará para escrever a mensagem.
 * Desligado por padrão: o robô ainda não tem modelos, e não se cria aviso que ninguém envia.
 * Nenhuma regra de cobrança nasce aqui; tudo sai do estado já gravado em `Redelivery`. */
import type { Redelivery } from "@/lib/redelivery";

export type RedeliveryMoment = "requested" | "fee_informed" | "confirmed_free" | "declined" | "fee_accepted" | "fee_paid";
export type RedeliveryNotice = { moment: RedeliveryMoment; version: number; attempt_id: string; fee_cents: number | null };

export const redeliveryNoticesEnabled = (env: Record<string, string | undefined>) => env.DFL_REDELIVERY_NOTICES === "1";

const BY_EVENT: Record<string, (next: Redelivery) => RedeliveryMoment | null> = {
  "order.redelivery_requested": () => "requested",
  "order.redelivery_fee_accepted": () => "fee_accepted",
  "delivery.redelivery_fee_settled": (next) => next.feeState === "paid" ? "fee_paid" : null,
  "delivery.redelivery_decided": (next) => next.status === "declined" ? "declined" : next.status !== "confirmed" ? null
    : next.feeState === "proposed" ? "fee_informed" : next.feeState === "none" ? "confirmed_free" : null,
};

export function redeliveryNotice(eventType: string, next: Redelivery): RedeliveryNotice | null {
  const moment = BY_EVENT[eventType]?.(next);
  return moment ? { moment, version: next.version, attempt_id: next.attemptId, fee_cents: next.feeCents } : null;
}

const fee = (cents: number | null) => cents && cents > 0 ? (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\u00a0/g, " ") : null;

/** Textos aprovados pelo dono em 26/12/2026 (D03). Sem valor conhecido não há texto de taxa: o aviso não sai. */
export function redeliveryNoticeText(notice: RedeliveryNotice, orderId: string): string | null {
  const pedido = `#${orderId.slice(-8).toUpperCase()}`, valor = fee(notice.fee_cents);
  switch (notice.moment) {
    case "requested": return `Olá! Recebemos sua solicitação de nova entrega do pedido ${pedido}. Vamos conferir e avisaremos por aqui assim que tivermos uma resposta.`;
    case "fee_informed": return valor && `Podemos realizar uma nova entrega do seu pedido ${pedido} com uma taxa de ${valor}. Acesse Meus pedidos para conferir e aceitar a proposta.`;
    case "confirmed_free": return `Tudo certo! A nova entrega do seu pedido ${pedido} foi aprovada sem custo adicional. Avisaremos quando sair para entrega. ❤️`;
    case "declined": return `No momento, não conseguimos aprovar uma nova entrega do pedido ${pedido}. Caso precise de ajuda, fale com nossa equipe de atendimento.`;
    case "fee_accepted": return valor && `Recebemos seu aceite da taxa de ${valor} para a nova entrega do pedido ${pedido}.`;
    case "fee_paid": return valor && `Pagamento da taxa de ${valor} confirmado para a nova entrega do pedido ${pedido}. Obrigado!`;
    default: return null;
  }
}

/** Aviso de uma versão que já mudou não é mais verdade e não deve sair. */
export const redeliveryNoticeIsStale = (notice: RedeliveryNotice, current: Redelivery | null) =>
  !current || current.attemptId !== notice.attempt_id || current.version !== notice.version
  || (notice.moment === "fee_informed" && current.feeState !== "proposed");
