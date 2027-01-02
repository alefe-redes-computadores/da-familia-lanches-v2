/**
 * Desfazer a última mudança de cupom. Só volta se ninguém mexeu depois: a "marca" é o horário da
 * gravação que se quer desfazer (ou a ausência do cupom, no caso de exclusão).
 */
export type CouponUndo = { code: string; label: string; kind: "saved" | "removed"; previous: Record<string, unknown>; mark: string };

export function couponMark(data: Record<string, unknown> | undefined): string {
  if (!data) return "ausente";
  const at = data.updatedAt as { seconds?: number; nanoseconds?: number } | undefined;
  return at && typeof at.seconds === "number" ? `${at.seconds}.${at.nanoseconds ?? 0}` : "sem-horario";
}

/** Campos que o gestor edita. Contadores de uso e datas de criação não voltam no tempo. */
export const COUPON_EDITABLE = ["ativo", "tipo", "valor", "minOrder", "startsAt", "expiresAt", "description", "firstPurchaseOnly", "stackWithPromotions", "maxUses", "perCustomerLimit"] as const;

export function couponRestorePatch(previous: Record<string, unknown>, absent: unknown): Record<string, unknown> {
  return Object.fromEntries(COUPON_EDITABLE.map((key) => [key, key in previous ? previous[key] : absent]));
}
