import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/integration/server/admin";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { customerRedelivery, type RedeliveryAction } from "@/lib/integration/server/redelivery";
import { redeliveryRequestsEnabled } from "@/lib/redelivery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const reply = (body: unknown, status: number) => NextResponse.json(body, { status, headers });
const digest = (value: string) => createHash("sha256").update(value).digest();
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));
const text = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";

/** Só o dono do pedido: conta conectada, ou a chave aleatória da compra de convidado. */
async function owns(request: NextRequest, orderId: string, trackingKey: string) {
  const bearer = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (bearer) {
    const decoded = await adminAuth.verifyIdToken(bearer, true).catch(() => null);
    if (!decoded) return false;
    const snap = await adminDb.collection("Pedidos").doc(orderId).get();
    return snap.exists && snap.data()?.userId === decoded.uid;
  }
  if (!/^site_[a-f0-9]{40}$/.test(orderId) || !/^[A-Za-z0-9_-]{16,80}$/.test(trackingKey)) return false;
  const actorId = `guest_${digest(trackingKey).toString("hex").slice(0, 24)}`;
  if (!same(orderId, `site_${digest(actorId + ":" + trackingKey).toString("hex").slice(0, 40)}`)) return false;
  const order = (await adminDb.collection("Pedidos").doc(orderId).get()).data();
  return order?.customerMode === "guest" && order.checkoutChannel === "site" && typeof order.clientRequestId === "string" && same(order.clientRequestId, trackingKey);
}

export async function POST(request: NextRequest) {
  try {
    const raw = await request.text();
    if (!raw || raw.length > 1200) return reply({ ok: false, error: "INVALID" }, 422);
    const body = JSON.parse(raw) as Record<string, unknown>;
    const orderId = text(body.orderId, 160);
    if (!/^[A-Za-z0-9_-]{1,160}$/.test(orderId)) return reply({ ok: false, error: "INVALID" }, 422);
    const action: RedeliveryAction | null = body.action === "request"
      ? { action: "request", input: { note: body.note, reference: body.reference, location: body.location } }
      : body.action === "accept_fee" ? { action: "accept_fee", version: body.version, feeCents: body.feeCents } : null;
    if (!action) return reply({ ok: false, error: "INVALID" }, 422);
    if (action.action === "request" && !redeliveryRequestsEnabled()) {
      return reply({ ok: false, error: "REDELIVERY_REQUEST_DISABLED" }, 409);
    }
    if (!(await owns(request, orderId, text(body.trackingKey, 90)))) return reply({ ok: false, error: "NOT_FOUND" }, 404);
    return reply({ ok: true, redelivery: await customerRedelivery(orderId, action) }, 200);
  } catch (error) {
    if (error instanceof SyntaxError) return reply({ ok: false, error: "INVALID" }, 422);
    const code = error instanceof Error ? error.message : "";
    if (code === "REDELIVERY_UNAVAILABLE" || code === "REDELIVERY_CONFLICT" || code === "REDELIVERY_REQUEST_DISABLED") return reply({ ok: false, error: code }, 409);
    console.error("[redelivery] indisponível", error instanceof Error ? error.name : "UNKNOWN");
    return reply({ ok: false, error: "UNAVAILABLE" }, 503);
  }
}
