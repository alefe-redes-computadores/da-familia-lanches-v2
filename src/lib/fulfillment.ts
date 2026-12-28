/** Retirada ou entrega, numa leitura só. Pedidos antigos gravaram "Retirada"/"Entrega"; os atuais, "pickup"/"delivery". */
export type Fulfillment = "pickup" | "delivery";

export function fulfillmentOf(value: unknown): Fulfillment | null {
  const said = String(value ?? "").trim().toLowerCase();
  return said === "pickup" || said === "retirada" ? "pickup" : said === "delivery" || said === "entrega" ? "delivery" : null;
}

/** Na leitura do banco: o pedido chega às telas já com a grafia atual (o registro não é alterado). */
export function withFulfillment<T extends object>(order: T): T {
  const saved = (order as { tipoEntrega?: unknown }).tipoEntrega;
  const read = fulfillmentOf(saved);
  return read && read !== saved ? { ...order, tipoEntrega: read } : order;
}
