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
