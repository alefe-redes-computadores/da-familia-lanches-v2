/** Retirada ou entrega, numa leitura só. Pedidos antigos gravaram "Retirada"/"Entrega"; os atuais, "pickup"/"delivery". */
export type Fulfillment = "pickup" | "delivery";

export function fulfillmentOf(value: unknown): Fulfillment | null {
  const said = String(value ?? "").trim().toLowerCase();
  return said === "pickup" || said === "retirada" ? "pickup" : said === "delivery" || said === "entrega" ? "delivery" : null;
}

/** Retirada nunca sai para entrega: um registro antigo nesse estado vale como pronto no balcão.
 * Telas e servidor leem por aqui, para o botão oferecido ser o mesmo que o servidor aceita. */
export function currentStatus(order: object): unknown {
  const { status, tipoEntrega } = order as { status?: unknown; tipoEntrega?: unknown };
  return fulfillmentOf(tipoEntrega) === "pickup" && status === "Saiu para Entrega" ? "Pronto" : status;
}

/** Na leitura do banco: o pedido chega às telas já com a grafia atual (o registro não é alterado). */
export function withFulfillment<T extends object>(order: T): T {
  const saved = (order as { tipoEntrega?: unknown }).tipoEntrega;
  const read = fulfillmentOf(saved);
  const status = currentStatus(order);
  const stranded = status !== (order as { status?: unknown }).status;
  return (read && read !== saved) || stranded ? { ...order, tipoEntrega: read, ...(stranded ? { status } : {}) } : order;
}
