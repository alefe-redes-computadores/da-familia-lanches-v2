/** Estado de uma comunicação com o cliente, só até onde há prova.
 * Aceita = o serviço devolveu um identificador. Enviada, entregue e lida só existem com recibo do
 * próprio WhatsApp (`receipt`). Cliente com confirmação de leitura desligada nunca chega a "Lida". */
export type ProviderReceipt = "server" | "delivered" | "read" | "error";
export type CommunicationRecord = { state: string; providerAccepted: boolean; receipt?: ProviderReceipt | null; failureCode?: string | null };
export type CommunicationKey = "queued" | "sending" | "accepted" | "sent" | "delivered" | "read" | "failed" | "not_sent" | "unverified";

const LABEL: Record<CommunicationKey, string> = {
  queued: "Enfileirada", sending: "Entregando ao serviço", accepted: "Aceita pelo serviço", sent: "Enviada", delivered: "Entregue",
  read: "Lida", failed: "Falha de comunicação", not_sent: "Não enviada", unverified: "Sem comprovação",
};

export function communicationState(record: CommunicationRecord): { key: CommunicationKey; label: string } {
  const key = keyOf(record);
  return { key, label: LABEL[key] };
}

function keyOf({ state, providerAccepted, receipt, failureCode }: CommunicationRecord): CommunicationKey {
  // Aviso que deixou de valer (pedido cancelado, versão antiga) não é falha: ele não saiu de propósito.
  if (state === "suppressed" || failureCode?.startsWith("SKIPPED_")) return "not_sent";
  if (state === "pending") return "queued";
  if (state === "processing") return "sending";
  if (state === "failed" || state === "dead_letter") return "failed";
  if (state !== "sent" || !providerAccepted) return "unverified";
  if (receipt === "read" || receipt === "delivered") return receipt;
  if (receipt === "server") return "sent";
  return receipt === "error" ? "failed" : "accepted";
}
