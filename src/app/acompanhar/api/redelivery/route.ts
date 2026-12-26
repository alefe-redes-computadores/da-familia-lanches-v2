import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/integration/server/admin";
import { customerRedelivery, type RedeliveryAction } from "@/lib/integration/server/redelivery";
import { redeliveryView } from "@/lib/redelivery";
import { orderPhoneLast4, publicRedeliveryView, redeliveryScopeOrderId, PUBLIC_PHONE_TRIES } from "@/lib/tracking/publicRedelivery";
import { callEntregas, isSafeTrackingRequest, trackingCookieName, trackingEnabled, trackingFailure, trackingNoStoreHeaders, unsealScope } from "@/lib/tracking/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: trackingNoStoreHeaders });
const deny = (status = 404) => reply(trackingFailure, status);
// Desligado até o Entregas publicar a consulta do pedido do link e o dono homologar.
const enabled = () => trackingEnabled() && process.env.DFL_SITE_TRACKING_REDELIVERY_ENABLED === "1";

async function linkedOrder(request: NextRequest) {
  const scope = unsealScope(request.cookies.get(trackingCookieName)?.value);
  if (!scope) return null;
  const result = await callEntregas("/api/integration/tracking/v1/redelivery-scope", { contract: "dfl.tracking.access", version: 1, action: "redelivery-scope", scope_handle: scope });
  const orderId = result.ok ? redeliveryScopeOrderId(result.data) : null;
  if (!orderId) return null;
  const ref = adminDb.collection("Pedidos").doc(orderId);
  const order = (await ref.get()).data();
  return order && order.sourceSystem === "dfl_site" ? { orderId, ref, order } : null;
}

export async function GET(request: NextRequest) {
  if (!enabled() || !isSafeTrackingRequest(request, false)) return deny();
  try {
    const linked = await linkedOrder(request);
    return linked ? reply({ ok: true, redelivery: publicRedeliveryView(redeliveryView(linked.order)) }) : deny();
  } catch { return deny(503); }
}

export async function POST(request: NextRequest) {
  if (!enabled() || !isSafeTrackingRequest(request, true)) return deny();
  try {
    const raw = await request.text();
    if (!raw || raw.length > 1200) return reply({ ok: false, error: "INVALID" }, 422);
    const body = JSON.parse(raw) as Record<string, unknown>;
    const action: RedeliveryAction | null = body.action === "request"
      ? { action: "request", input: { note: body.note, reference: body.reference, location: body.location } }
      : body.action === "accept_fee" ? { action: "accept_fee", version: body.version, feeCents: body.feeCents } : null;
    const digits = typeof body.phoneLast4 === "string" && /^\d{4}$/.test(body.phoneLast4) ? body.phoneLast4 : null;
    if (!action || !digits) return reply({ ok: false, error: "INVALID" }, 422);
    const linked = await linkedOrder(request);
    if (!linked) return deny();
    // Conta as tentativas no próprio pedido: adivinhar o telefone não é viável.
    const check = await adminDb.runTransaction(async (tx) => {
      const order = (await tx.get(linked.ref)).data() || {};
      const attemptId = String(order.deliveryFailedAttemptId || "");
      const seen = order.redeliveryPublicCheck as { attemptId?: string; failures?: number } | undefined;
      const failures = seen?.attemptId === attemptId ? Number(seen.failures) || 0 : 0;
      if (failures >= PUBLIC_PHONE_TRIES) return "blocked";
      if (orderPhoneLast4(order) === digits) return "ok";
      tx.update(linked.ref, { redeliveryPublicCheck: { attemptId, failures: failures + 1 } });
      return "wrong";
    });
    if (check !== "ok") return reply({ ok: false, error: check === "blocked" ? "PHONE_BLOCKED" : "PHONE_MISMATCH" }, check === "blocked" ? 429 : 403);
    return reply({ ok: true, redelivery: publicRedeliveryView(await customerRedelivery(linked.orderId, action)) });
  } catch (error) {
    if (error instanceof SyntaxError) return reply({ ok: false, error: "INVALID" }, 422);
    const code = error instanceof Error ? error.message : "";
    if (code === "REDELIVERY_UNAVAILABLE" || code === "REDELIVERY_CONFLICT") return reply({ ok: false, error: code }, 409);
    return deny(503);
  }
}
