/** Quando o Pix será pago é escolha do cliente, separada de o dinheiro ter entrado. Escolher Pix não é informação
 * faltando: sem antecipação pedida pelo cliente, o Pix é recebido na entrega ou retirada (dono, 29/12/2026).
 * Vale também para pedido antigo, sem a escolha gravada; nada é regravado nem tratado como pago. */
export type PixMoment = "antecipado" | "entrega";
export const isPixMoment = (value: unknown): value is PixMoment => value === "antecipado" || value === "entrega";
export function pixMomentOf(order: Record<string, unknown> | null | undefined): PixMoment | null {
  if (String(order?.metodoPagamento ?? "").trim().toLowerCase() !== "pix") return null;
  return order?.pixMoment === "antecipado" ? "antecipado" : "entrega";
}
export const pixOnDeliveryLabel = (pickup: boolean) => pickup ? "Pix na retirada" : "Pix na entrega";
export const pixMomentName = (value: unknown, pickup: boolean) => value === "antecipado" ? "Pix antecipado" : pixOnDeliveryLabel(pickup);
/** O que o cliente lê sobre o pagamento, igual em "Meus pedidos", aparelho sem conta e pedidos vinculados.
 * Registrado nunca é pago. */
export function customerPaymentLine(method: unknown, moment: unknown, paid: boolean, pickup: boolean): string {
  const said = String(method ?? "").trim().toLowerCase();
  if (said !== "pix") return said === "cartao" ? "Cartão" : said === "dinheiro" ? "Dinheiro" : "";
  if (paid) return "Pix confirmado";
  return moment === "antecipado" ? "Pix antecipado · aguardando confirmação" : `${pixOnDeliveryLabel(pickup)} (QR Code ao receber)`;
}
/** Baixa autorizada de pedido com Pix na entrega vale como recebimento (dono, 30/12/2026). Antecipado continua
 * exigindo conferência antes da saída; retorno, cancelamento e tentativa frustrada não passam por aqui. */
export const pixReceivedOnDelivery = (order: Record<string, unknown>, nextStatus: string, paid: boolean) =>
  nextStatus === "Finalizado" && !paid && pixMomentOf(order) === "entrega" && Math.round(Number(order.total) * 100) > 0;
