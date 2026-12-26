/** Histórico de configurações do Admin: comparação pura, sem Firebase. */
export const HISTORY_COLLECTION = "admin_change_history";
export const HISTORY_TARGETS = {
  loyalty: "RecompensasConfig/loyalty",
  channels: "settings/officialChannels",
  store: "settings/loja",
  storeProfile: "settings/storeProfile",
  paymentFacts: "settings/paymentFacts",
  baoKnowledge: "store_private/baoKnowledge",
} as const;
export type HistoryTarget = keyof typeof HISTORY_TARGETS;
export const isHistoryTarget = (value: unknown): value is HistoryTarget => typeof value === "string" && Object.hasOwn(HISTORY_TARGETS, value);

/** O carimbo de gravação não é conteúdo: fica fora da comparação e da restauração. */
export function historySnapshot(data: unknown): Record<string, unknown> | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const rest: Record<string, unknown> = { ...(data as Record<string, unknown>) };
  delete rest.updatedAt;
  // Privado: nunca entra no histórico nem volta ao documento público ao desfazer.
  delete rest.testAllowedEmails;
  return rest;
}
/** Só tipos simples podem ser restaurados sem perda. */
export function isRestorable(value: unknown): boolean {
  if (value === null || ["string", "boolean"].includes(typeof value)) return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isRestorable);
  if (typeof value !== "object" || Object.getPrototypeOf(Object.getPrototypeOf(value) ?? Object.prototype) !== null) return false;
  return Object.values(value as object).every(isRestorable);
}
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(",")}}`;
  return JSON.stringify(value) ?? "null";
}

const LABELS: Record<string, string> = {
  active: "campanha ligada/pausada", voice: "tom do Bão", title: "nome", description: "descrição", everyOrders: "pedidos por benefício",
  discountType: "tipo de desconto", discountValue: "valor do desconto", minOrder: "pedido mínimo", expiresDays: "validade",
  channels: "canais", welcome: "boas-vindas", mode: "modo da loja", schedule: "horários", exceptions: "exceções",
  operationalNotice: "aviso da operação", name: "nome", street: "rua e número", district: "bairro", city: "cidade", state: "estado", cep: "CEP", reference: "ponto de referência", mapsUrl: "link do mapa", testAllowedEmails: "e-mails de teste", facts: "formas de pagamento", deliveryTime: "tempo de entrega", disabledMethods: "meios do pedido pelo Site", aliases: "outros nomes", answers: "respostas oficiais",
};
export function changedFields(before: Record<string, unknown> | null, after: Record<string, unknown> | null): string[] {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  return [...keys].filter((key) => key !== "schemaVersion" && canonical(before?.[key]) !== canonical(after?.[key])).map((key) => LABELS[key] ?? "outros ajustes");
}

export type ChangeDetail = { label: string; from: string | null; to: string | null };
const MODES: Record<string, string> = { auto: "automático", force_open: "aberta", force_closed: "fechada", platforms_pickup_only: "plataformas e retirada", test_open: "teste" };
function readable(key: string, value: unknown): string | null {
  if (value === undefined || value === null || value === "") return "vazio";
  if (key === "active") return value ? "ligada" : "pausada";
  if (key === "discountType") return value === "percent" ? "porcentagem" : "valor em R$";
  if (key === "mode") return MODES[String(value)] ?? "outro";
  if (key === "expiresDays") return `${value} dias`;
  if (typeof value === "boolean") return value ? "sim" : "não";
  if (typeof value === "number") return value.toLocaleString("pt-BR");
  if (typeof value === "string") return value.length > 40 ? `${value.slice(0, 39)}…` : value;
  return null; // listas e grupos: só o nome do que mudou
}
/** Antes e depois em linguagem de gente; sem registro anterior não há comparação. */
export function describeChanges(before: Record<string, unknown> | null, after: Record<string, unknown> | null): ChangeDetail[] {
  if (!before) return [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after ?? {})]);
  return [...keys].filter((key) => key !== "schemaVersion" && canonical(before[key]) !== canonical(after?.[key])).map((key) => {
    const simple = key !== "testAllowedEmails";
    const from = simple ? readable(key, before[key]) : null, to = simple ? readable(key, after?.[key]) : null;
    return { label: LABELS[key] ?? "outros ajustes", from: from === null || to === null ? null : from, to: from === null || to === null ? null : to };
  });
}
