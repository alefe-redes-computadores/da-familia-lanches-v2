/** Linhas do total de um pedido, só com valores gravados nele. Se as parcelas não fecham com o total, mostra
 * apenas o total: nenhuma linha é calculada ou inventada para completar a conta. */
export function orderTotalLines(order: object): { label: string; value: number }[] {
  const raw = order as { subtotal?: unknown; taxaEntrega?: unknown; desconto?: unknown; total?: unknown };
  const cents = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
  const total = cents(raw.total), subtotal = cents(raw.subtotal);
  if (total === null) return [];
  const fee = raw.taxaEntrega === undefined ? 0 : cents(raw.taxaEntrega), discount = raw.desconto === undefined ? 0 : cents(raw.desconto);
  const last = { label: "Total", value: total / 100 };
  if (subtotal === null || fee === null || discount === null || Math.max(0, subtotal + fee - discount) !== total) return [last];
  return [
    { label: "Itens", value: subtotal / 100 },
    ...(fee ? [{ label: "Entrega", value: fee / 100 }] : []),
    ...(discount ? [{ label: "Desconto", value: -discount / 100 }] : []),
    last,
  ];
}
