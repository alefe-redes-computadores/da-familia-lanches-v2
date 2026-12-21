/**
 * Cupom dentro da transação do pedido (servidor). Leituras ANTES das escritas; o uso é gravado no mesmo commit do pedido.
 * Compartilhado pela rota de pedidos e pelo laboratório de concorrência (Firestore Emulator).
 */
import { FieldValue } from "firebase-admin/firestore";
import { isAdvancedCoupon, isPromotionalProduct, needsServerCheck, parseCouponRules, quoteCoupon, type CouponLine } from "@/lib/couponPolicy";

type Raw = Record<string, unknown>;
export type CouponCartItem = { id: unknown; category?: unknown; price: number; quantity: number; oldPrice?: number; pricingSnapshot: { catalogUnitPrice: number; type: string } };
export type CouponUsagePlan = { couponRef: FirebaseFirestore.DocumentReference; markerRef: FirebaseFirestore.DocumentReference | null; code: string };
/** Condições contratadas que uma revisão comercial consegue recalcular. Cupom com regra avançada fica `null`: a revisão pede conferência em vez de recalcular. */
export type CouponTerms = { type: "percent" | "fixed"; value: number; minOrder: number } | null;
export type CouponEvaluation = { discount: number; snapshot: Raw; usage: CouponUsagePlan | null; terms: CouponTerms };

const DENIAL_CODES: Record<string, string> = {
  "login-required": "COUPON_LOGIN_REQUIRED", "not-first-purchase": "COUPON_NOT_FIRST_PURCHASE", "limit-reached": "COUPON_LIMIT",
  "customer-limit-reached": "COUPON_LIMIT", "no-eligible-items": "COUPON_NO_ELIGIBLE_ITEMS",
};

export async function evaluateCouponInTransaction(tx: FirebaseFirestore.Transaction, db: FirebaseFirestore.Firestore, input: {
  code: string; uid: string | null; items: CouponCartItem[]; subtotal: number; now: number; millis: (v: unknown) => number | null;
}): Promise<CouponEvaluation> {
  const { code, uid, items, subtotal, now, millis } = input;
  const couponRef = db.collection("Cupons").doc(code);
  const snap = await tx.get(couponRef); if (!snap.exists) throw new Error("COUPON_NOT_FOUND");
  const couponRaw = snap.data() as Raw;
  const rules = parseCouponRules(code, couponRaw, millis);
  const lines: CouponLine[] = items.map(item => ({
    productId: String(item.id), category: String(item.category ?? ""), unitPrice: item.price, quantity: item.quantity,
    promotional: isPromotionalProduct({ price: item.pricingSnapshot.catalogUnitPrice, oldPrice: item.oldPrice, category: String(item.category ?? "") }, item.pricingSnapshot.type === "upsell"),
  }));
  let priorOrders = 0, usesByCustomer = 0;
  const markerRef = uid && needsServerCheck(rules) ? db.doc(`Usuarios/${uid}/CupomUsos/${code}`) : null;
  if (uid && markerRef) {
    const marker = await tx.get(markerRef); usesByCustomer = Math.max(0, Number(marker.data()?.count) || 0);
    if (rules.firstPurchaseOnly) {
      const prior = await tx.get(db.collection("Pedidos").where("userId", "==", uid).limit(25));
      // Pedidos sintéticos de homologação não contam como compra anterior.
      priorOrders = prior.docs.filter(d => d.data().hmlSynthetic !== true).length;
    }
  }
  const quote = quoteCoupon(rules, lines, subtotal, { loggedIn: Boolean(uid), priorOrders, couponUsesByCustomer: usesByCustomer, couponUsesTotal: Math.max(0, Number(couponRaw.usos) || 0) }, now);
  if (!quote.ok) throw new Error(DENIAL_CODES[quote.reason] ?? "COUPON_CHANGED");
  const snapshot: Raw = { code, type: rules.type, value: rules.value, eligibleSubtotal: quote.eligible, excludedPromotionalSubtotal: quote.excludedPromotional, excludedOtherSubtotal: quote.excludedOther, discount: quote.discount, policyVersion: 1 };
  const terms: CouponTerms = isAdvancedCoupon(rules) ? null : { type: rules.type as "percent" | "fixed", value: rules.value, minOrder: rules.minOrder };
  return { discount: quote.discount, snapshot, usage: needsServerCheck(rules) ? { couponRef, markerRef, code } : null, terms };
}

/** Grava o uso no MESMO commit do pedido (chamar depois de todas as leituras). */
export function commitCouponUsage(tx: FirebaseFirestore.Transaction, usage: CouponUsagePlan, orderId: string) {
  tx.set(usage.couponRef, { usos: FieldValue.increment(1), ultimoUsoEm: FieldValue.serverTimestamp() }, { merge: true });
  if (usage.markerRef) tx.set(usage.markerRef, { code: usage.code, count: FieldValue.increment(1), lastOrderId: orderId, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
}
