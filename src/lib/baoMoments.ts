import { pixMomentOf } from "./pixMoment";
import { isPixOrder, pixPaid } from "@/lib/integration/pixCustomerPolicy";
import { normalizarStatus } from "@/lib/orderUtils";

/** Momentos contextuais do Bão (inteligência comercial determinística, sem texto gerado).
 * Usa SOMENTE estados já existentes e confirmados: pedido, pagamento e status. Nunca inventa pagamento, previsão ou desconto,
 * e não cria segunda fonte de verdade: a autoridade do pagamento continua em `pixCustomerPolicy`. */
const FINAL = new Set(["Finalizado", "Cancelado"]);

/** Pedido Pix ainda sem confirmação de pagamento (conta logada). "Pedido recebido" nunca é "pagamento confirmado". */
export function isPixPaymentPending(order: Record<string, unknown>): boolean {
  // Pix na entrega não é cobrança pendente agora: o cliente paga quando receber.
  if (!isPixOrder(order) || pixPaid(order) || pixMomentOf(order) === "entrega") return false;
  return !FINAL.has(normalizarStatus(String(order.status ?? "")));
}

/** Pedido de convidado (memória do aparelho): só considera pendente quando o aparelho já registrou `pixConfirmed === false`. */
export function isGuestPixPending(order: { status: string; pixConfirmed?: boolean; pixMoment?: string }): boolean {
  return order.pixMoment === "antecipado" && order.pixConfirmed === false && !FINAL.has(normalizarStatus(order.status));
}

export type BaoInstallDecision = { offer: boolean; reason: "pix_pending" | "ok" };
/** O convite de instalação não compete com ações prioritárias: enquanto houver Pix a pagar, ele espera. */
export function baoInstallDecision(input: { pixPending: boolean }): BaoInstallDecision {
  return input.pixPending ? { offer: false, reason: "pix_pending" } : { offer: true, reason: "ok" };
}

/** Linha contextual do Bão para pedido com Pix pendente (texto aprovado pelo dono). */
export const BAO_PIX_PENDING_LINE = { title: "Falta só o Pix", text: "Já pagou? A equipe vai conferir o pagamento." } as const;
/** Depois que o cliente avisa, a mesma pendência muda de fala: não se pede de novo o que já foi feito. */
export const BAO_PIX_INFORMED_LINE = { title: "Aviso recebido", text: "A equipe vai conferir o seu Pix." } as const;
export const BAO_PIX_PROOF_LINE={title:"Comprovante recebido",text:"A equipe ainda vai conferir o crédito."};
