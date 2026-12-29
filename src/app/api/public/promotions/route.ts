import { unstable_cache } from "next/cache";
import { NextResponse } from "next/server";
import { adminDb } from "@/lib/integration/server/admin";
import { errorCode, finishRouteTrace, startRouteTrace } from "@/lib/server/observability";
import { EDGE_TAGS, PROMOTIONS_EDGE_SECONDS, edgeCacheHeaders } from "@/lib/server/edgeCache";
import { couponMillis } from "@/lib/couponPolicy";
import { offerableNow } from "@/lib/couponWindow";

export const runtime = "nodejs";

const readPromotions = unstable_cache(async () => {
  const trace = startRouteTrace("public.promotions.refresh");
  const snapshot = await adminDb.doc("settings/publicPromotions").get();
  const raw = snapshot.exists && Array.isArray(snapshot.data()?.items)
    ? snapshot.data()!.items as Array<Record<string, unknown>>
    : [];

  // A vitrine só escolhe QUAIS códigos aparecem; valor, pausa e validade vêm do cadastro de cada cupom.
  const codes = [...new Set(raw.map((item) => String(item.code ?? "").trim().toUpperCase()).filter((code) => /^[A-Z0-9_-]{1,32}$/.test(code)))].slice(0, 12);
  const coupons = codes.length ? await adminDb.getAll(...codes.map((code) => adminDb.collection("Cupons").doc(code))) : [];
  const items = coupons.flatMap((coupon) => {
    if (!coupon.exists) return [];
    const data = coupon.data() as Record<string, unknown>;
    if (data.ativo !== true && data.active !== true) return [];
    return [{
      code: coupon.id, active: true, type: data.tipo ?? data.type, value: data.valor ?? data.percent, minOrder: data.minOrder ?? data.pedidoMinimo,
      description: data.description ?? data.descricao, startsAt: couponMillis(data.startsAt ?? data.inicio), expiresAt: couponMillis(data.expiresAt ?? data.validade),
      firstPurchaseOnly: data.firstPurchaseOnly === true || data.primeiraCompra === true,
      stackWithPromotions: data.stackWithPromotions ?? data.cumulativoComPromocoes,
      maxUses: data.maxUses ?? data.limiteTotal, perCustomerLimit: data.perCustomerLimit ?? data.limitePorCliente,
    }];
  });

  finishRouteTrace(trace, "ok", { firestoreDocuments: snapshot.exists ? 1 : 0, promotions: items.length });
  return { items, generatedAt: new Date().toISOString() };
}, ["public-promotions-v4"], { revalidate: PROMOTIONS_EDGE_SECONDS, tags: ["public-promotions"] }); // validade curta: se a purga falhar, o cupom antigo some em minutos

export async function GET() {
  const trace = startRouteTrace("public.promotions.request");
  try {
    const cached = await readPromotions();
    // Vigência e valor valem na hora de responder, mesmo com a leitura guardada; a borda não passa da próxima virada.
    const window = offerableNow(cached.items, Date.now(), PROMOTIONS_EDGE_SECONDS);
    const payload = { ...cached, items: window.items };
    finishRouteTrace(trace, "ok", { cachePolicy: "edge-120s" });
    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, max-age=0, must-revalidate",
        ...edgeCacheHeaders(EDGE_TAGS.promotions, window.seconds),
        "x-dfl-trace-id": trace.id,
      },
    });
  } catch (error) {
    finishRouteTrace(trace, "error", { errorCode: errorCode(error) });
    return NextResponse.json(
      { items: [], generatedAt: null, degraded: true },
      { status: 503, headers: { "Cache-Control": "no-store", "x-dfl-trace-id": trace.id } },
    );
  }
}
