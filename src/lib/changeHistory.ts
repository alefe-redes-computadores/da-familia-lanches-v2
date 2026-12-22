/** Histórico de configurações do Admin: comparação pura, sem Firebase. */
export const HISTORY_COLLECTION = "admin_change_history";
export const HISTORY_TARGETS = {
  loyalty: "RecompensasConfig/loyalty",
  channels: "settings/officialChannels",
  store: "settings/loja",
} as const;
export type HistoryTarget = keyof typeof HISTORY_TARGETS;
export const isHistoryTarget = (value: unknown): value is HistoryTarget => typeof value === "string" && Object.hasOwn(HISTORY_TARGETS, value);

/** O carimbo de gravação não é conteúdo: fica fora da comparação e da restauração. */
export function historySnapshot(data: unknown): Record<string, unknown> | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const rest: Record<string, unknown> = { ...(data as Record<string, unknown>) };
  delete rest.updatedAt;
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
  active: "campanha ligada/pausada", title: "nome", description: "descrição", everyOrders: "pedidos por benefício",
  discountType: "tipo de desconto", discountValue: "valor do desconto", minOrder: "pedido mínimo", expiresDays: "validade",
  channels: "canais", welcome: "boas-vindas", mode: "modo da loja", schedule: "horários", exceptions: "exceções",
  operationalNotice: "aviso da operação", testAllowedEmails: "e-mails de teste",
};
export function changedFields(before: Record<string, unknown> | null, after: Record<string, unknown> | null): string[] {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  return [...keys].filter((key) => key !== "schemaVersion" && canonical(before?.[key]) !== canonical(after?.[key])).map((key) => LABELS[key] ?? "outros ajustes");
}
