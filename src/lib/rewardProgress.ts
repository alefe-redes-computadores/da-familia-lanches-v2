/** Pedidos finalizados que faltam para o próximo benefício. Mesma conta da tela de fidelidade. */
export function ordersUntilReward(completed: number, everyOrders: number): number | null {
  if (!Number.isInteger(completed) || completed < 0 || !Number.isInteger(everyOrders) || everyOrders < 1) return null;
  const progress = completed % everyOrders;
  return progress === 0 ? everyOrders : Math.max(1, everyOrders - progress);
}
