/** Troca, a pedido do cliente, de quando o Pix será pago (regra do dono, 28/12/2026). Só muda o momento:
 * nunca valores nem situação do pagamento. A mesma regra vale no servidor e na ação do Admin. */
import { isPixOrder, pixPaid } from "./integration/pixCustomerPolicy";
import { normalizarStatus } from "./orderUtils";
import { pixMomentOf, type PixMoment } from "./pixMoment";

export type PixMomentRefusal = "not_pix" | "paid" | "finished" | "left";
export const PIX_MOMENT_REFUSALS: Record<PixMomentRefusal, string> = {
  not_pix: "Este pedido não tem Pix a receber.",
  paid: "O Pix já foi confirmado. Não há o que trocar.",
  finished: "O pedido já foi encerrado.",
  left: "O pedido já saiu para entrega. Não dá para passar a exigir o Pix antes.",
};
export function pixMomentRefusal(order: Record<string, unknown>, to: PixMoment): PixMomentRefusal | null {
  if (!isPixOrder(order)) return "not_pix";
  if (pixPaid(order)) return "paid";
  const status = normalizarStatus(typeof order.status === "string" ? order.status : undefined);
  if (status === "Finalizado" || status === "Cancelado") return "finished";
  return to === "antecipado" && status === "Saiu para Entrega" && pixMomentOf(order) !== "antecipado" ? "left" : null;
}
