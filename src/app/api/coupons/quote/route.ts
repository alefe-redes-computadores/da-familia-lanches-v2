/** Prévia de cupom com as regras avançadas (primeira compra, limites, itens elegíveis). Só leitura: o pedido revalida tudo na transação. */
import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { adminDb } from "@/lib/integration/server/admin";
import { couponDenialMessage, parseCouponRules, quoteCoupon, type CouponLine } from "@/lib/couponPolicy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store, max-age=0", "x-content-type-options": "nosniff" };
const json = (v: unknown, status = 200) => NextResponse.json(v, { status, headers });
const millis = (v: unknown): number | null => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const t = v as { toMillis?: () => number } | null;
  return t && typeof t.toMillis === "function" ? t.toMillis() : null;
};

export async function POST(request: NextRequest) {
  const text = await request.text();
  if (!text || text.length > 40_000) return json({ ok: false, error: "PAYLOAD_INVALID" }, 413);
  let body: Record<string, unknown>;
  try { body = JSON.parse(text); } catch { return json({ ok: false, error: "PAYLOAD_INVALID" }, 400); }
  const code = String(body.code ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9_-]{1,32}$/.test(code) || !Array.isArray(body.lines) || body.lines.length > 60) return json({ ok: false, error: "PAYLOAD_INVALID" }, 400);
  const lines: CouponLine[] = [];
  for (const raw of body.lines as Array<Record<string, unknown>>) {
    const unitPrice = Number(raw?.unitPrice), quantity = Math.trunc(Number(raw?.quantity));
    if (!Number.isFinite(unitPrice) || unitPrice < 0 || !Number.isFinite(quantity) || quantity < 1 || quantity > 30) return json({ ok: false, error: "PAYLOAD_INVALID" }, 400);
    lines.push({ productId: String(raw?.productId ?? "").slice(0, 120), category: String(raw?.category ?? "").slice(0, 60), unitPrice, quantity, promotional: raw?.promotional === true });
  }
  const subtotal = lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  let uid = "";
  if (bearer) { try { uid = (await adminAuth.verifyIdToken(bearer)).uid; } catch { return json({ ok: false, error: "AUTH_REQUIRED" }, 401); } }

  const couponSnap = await adminDb.collection("Cupons").doc(code).get();
  if (!couponSnap.exists) return json({ ok: false, reason: "not-found", message: "Cupom não encontrado." });
  const couponRaw = couponSnap.data() as Record<string, unknown>;
  const rules = parseCouponRules(code, couponRaw, millis);
  let priorOrders = 0, usesByCustomer = 0;
  if (uid) {
    const marker = await adminDb.doc(`Usuarios/${uid}/CupomUsos/${code}`).get();
    usesByCustomer = Math.max(0, Number(marker.data()?.count) || 0);
    if (rules.firstPurchaseOnly) {
      const prior = await adminDb.collection("Pedidos").where("userId", "==", uid).limit(25).get();
      priorOrders = prior.docs.filter(d => d.data().hmlSynthetic !== true).length;
    }
  }
  const quote = quoteCoupon(rules, lines, subtotal, { loggedIn: Boolean(uid), priorOrders, couponUsesByCustomer: usesByCustomer, couponUsesTotal: Math.max(0, Number(couponRaw.usos) || 0) }, Date.now());
  if (!quote.ok) return json({ ok: false, reason: quote.reason, message: couponDenialMessage(quote.reason, rules.minOrder) });
  return json({ ok: true, discount: quote.discount, eligible: quote.eligible, excludedPromotional: quote.excludedPromotional });
}
