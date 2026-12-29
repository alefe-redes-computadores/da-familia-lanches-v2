/** Quando o Pix será pago é escolha do cliente, separada de o dinheiro ter entrado. Pedido sem a escolha
 * gravada (anterior a 28/12/2026) não presume nada: não é tratado como antecipado nem como pago. */
export type PixMoment = "antecipado" | "entrega";
export const isPixMoment = (value: unknown): value is PixMoment => value === "antecipado" || value === "entrega";
export function pixMomentOf(order: Record<string, unknown> | null | undefined): PixMoment | null {
  if (String(order?.metodoPagamento ?? "").trim().toLowerCase() !== "pix") return null;
  return isPixMoment(order?.pixMoment) ? order.pixMoment : null;
}
export const pixOnDeliveryLabel = (pickup: boolean) => pickup ? "Pix na retirada" : "Pix na entrega";
export const pixMomentName = (value: unknown, pickup: boolean) => value === "antecipado" ? "Pix antecipado" : value === "entrega" ? pixOnDeliveryLabel(pickup) : "Pix sem momento definido";
/** O que o cliente lê sobre o pagamento, igual em "Meus pedidos", aparelho sem conta e pedidos vinculados.
 * Registrado nunca é pago; pedido sem a escolha gravada fica só com a forma de pagamento. */
export function customerPaymentLine(method: unknown, moment: unknown, paid: boolean, pickup: boolean): string {
  const said = String(method ?? "").trim().toLowerCase();
  if (said !== "pix") return said === "cartao" ? "Cartão" : said === "dinheiro" ? "Dinheiro" : "";
  if (paid) return "Pix confirmado";
  return moment === "entrega" ? `${pixOnDeliveryLabel(pickup)} (QR Code ao receber)` : moment === "antecipado" ? "Pix antecipado · aguardando confirmação" : "Pix";
}
