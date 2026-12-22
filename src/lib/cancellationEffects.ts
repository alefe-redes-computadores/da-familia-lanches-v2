/** O que um cancelamento deixa por fazer, só com o que o pedido já mostra. Não estorna, não avisa ninguém. */
import { isPixOrder, pixPaid } from "@/lib/integration/pixCustomerPolicy";
import { normalizarStatus } from "@/lib/orderUtils";

export function cancellationEffects(order: Record<string, unknown>): string[] {
  const status = normalizarStatus(String(order.status ?? ""));
  const effects: string[] = [];
  if (isPixOrder(order) && pixPaid(order)) effects.push("O Pix consta como recebido. Cancelar não devolve o dinheiro: combine a devolução com o cliente.");
  if (status === "Saiu para Entrega") effects.push("O pedido já saiu: avise quem está entregando.");
  else if (status === "Em Produção" || status === "Pronto") effects.push("O preparo já começou: avise a cozinha.");
  if (status === "Agendado") effects.push("O horário agendado deixa de valer.");
  return effects;
}
