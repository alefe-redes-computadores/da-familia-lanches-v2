/** O que um cancelamento deixa por fazer, só com o que o pedido já mostra. Não estorna, não avisa ninguém. */
import { isPixOrder, pixPaid } from "@/lib/integration/pixCustomerPolicy";
import { normalizarStatus } from "@/lib/orderUtils";
import { redeliveryView } from "@/lib/redelivery";

export function cancellationEffects(order: Record<string, unknown>): string[] {
  const status = normalizarStatus(String(order.status ?? ""));
  const effects: string[] = [];
  if (isPixOrder(order) && pixPaid(order)) effects.push("O Pix consta como recebido. Cancelar não devolve o dinheiro: combine a devolução com o cliente.");
  if (status === "Saiu para Entrega") effects.push("O pedido já saiu: avise quem está entregando.");
  else if (status === "Em Produção" || status === "Pronto") effects.push("O preparo já começou: avise a cozinha.");
  // Entrega que falhou: cancelar aqui é encerrar a VENDA, não apenas a entrega (no Entregas, pedido do Site só se encerra por aqui).
  if (redeliveryView(order)) effects.push("A entrega não deu certo e ainda cabe nova tentativa. Cancelar encerra a venda, não só a entrega.");
  if (status === "Agendado") effects.push("O horário agendado deixa de valer.");
  // O uso é gravado na criação do pedido e o cancelamento não o devolve.
  if (order.rewardId) effects.push("O benefício de fidelidade usado continua como usado. Se for o caso, combine uma compensação com o cliente.");
  else if (typeof order.cupom === "string" && order.cupom) effects.push(`O uso do cupom ${order.cupom} continua contado nos limites dele.`);
  return effects;
}
