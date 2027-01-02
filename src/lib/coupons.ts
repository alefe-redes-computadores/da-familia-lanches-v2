import { couponMillis } from "@/lib/couponPolicy";
import { Timestamp } from "firebase/firestore";

import { discountOnBase } from "./money";

export type CouponDiscountType = "fixed" | "percent";

export type StoreCoupon = {
  code: string;
  active: boolean;
  type: CouponDiscountType;
  value: number;
  minOrder: number;
  startsAt: Timestamp | null;
  expiresAt: Timestamp | null;
  description: string;
  /** Regras avançadas (couponPolicy). Ausentes = comportamento antigo. */
  firstPurchaseOnly?: boolean;
  stackWithPromotions?: boolean;
  maxUses?: number | null;
  perCustomerLimit?: number | null;
};

const clean = (value: unknown) => String(value ?? "").trim();
const finite = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
// Qualquer formato gravado conta: data que só o servidor entendia deixava cupom futuro parecer disponível.
const timestampOrNull = (value: unknown) => { if (value instanceof Timestamp) return value; const time = couponMillis(value); return time === null ? null : Timestamp.fromMillis(time); };

export function normalizeCoupon(code: string, data: unknown): StoreCoupon {
  const raw = data && typeof data === "object" ? data as Record<string, unknown> : {};
  return {
    code: code.trim().toUpperCase(),
    active: raw.ativo === true || raw.active === true,
    type: raw.tipo === "percent" || raw.tipo === "porcentagem" || raw.type === "percent" ? "percent" : "fixed",
    value: Math.max(0, finite(raw.valor ?? raw.percent ?? 0, 0)),
    minOrder: Math.max(0, finite(raw.minOrder ?? raw.pedidoMinimo, 0)),
    startsAt: timestampOrNull(raw.startsAt ?? raw.inicio),
    expiresAt: timestampOrNull(raw.expiresAt ?? raw.validade),
    description: clean(raw.description ?? raw.descricao),
    ...(raw.firstPurchaseOnly === true || raw.primeiraCompra === true ? { firstPurchaseOnly: true } : {}),
    ...(typeof (raw.stackWithPromotions ?? raw.cumulativoComPromocoes) === "boolean" ? { stackWithPromotions: (raw.stackWithPromotions ?? raw.cumulativoComPromocoes) as boolean } : {}),
    ...(finite(raw.maxUses ?? raw.limiteTotal, 0) > 0 ? { maxUses: Math.floor(finite(raw.maxUses ?? raw.limiteTotal, 0)) } : {}),
    ...(finite(raw.perCustomerLimit ?? raw.limitePorCliente, 0) > 0 ? { perCustomerLimit: Math.floor(finite(raw.perCustomerLimit ?? raw.limitePorCliente, 0)) } : {}),
  };
}

export function couponAvailability(coupon: StoreCoupon, subtotal: number, now = Date.now()) {
  if (!coupon.active) return { ok: false as const, reason: "inactive" as const };
  if (coupon.value <= 0) return { ok: false as const, reason: "invalid" as const };
  if (coupon.startsAt && coupon.startsAt.toMillis() > now) return { ok: false as const, reason: "not-started" as const };
  if (coupon.expiresAt && coupon.expiresAt.toMillis() < now) return { ok: false as const, reason: "expired" as const };
  if (subtotal < coupon.minOrder) return { ok: false as const, reason: "min-order" as const };
  return { ok: true as const };
}

export function couponDiscount(coupon: StoreCoupon, subtotal: number) {
  return discountOnBase(coupon.type, coupon.value, subtotal);
}
