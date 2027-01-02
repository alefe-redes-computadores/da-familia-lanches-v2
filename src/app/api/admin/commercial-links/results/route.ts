import { NextRequest, NextResponse } from "next/server";
import { isAdminReader } from "@/lib/integration/server/adminReader";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { adminDb } from "@/lib/integration/server/admin";
import { COMMERCIAL_LINK_CODE, summarizeLinkOrders, lastSevenDays } from "@/lib/commercialLinks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store, private" };
const LIMIT = 500;

// Somente leitura. Conta pedidos que carregam o codigo do link; nao altera nada.
export async function GET(request: NextRequest) {
  try {
    const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
    const claims = bearer ? await adminAuth.verifyIdToken(bearer, true) : null;
    if (!claims || !(await isAdminReader(claims))) return NextResponse.json({ ok: false, error: "AUTH_REQUIRED" }, { status: 401, headers: noStore });
    const codes = [...new Set((request.nextUrl.searchParams.get("codes") || "").split(",").map((c) => c.trim().toLowerCase()).filter((c) => COMMERCIAL_LINK_CODE.test(c)))].slice(0, 40);
    const results = await Promise.all(codes.map(async (code) => {
      const snap = await adminDb.collection("Pedidos").where("campaignOrigin", "==", code).select("total", "status").limit(LIMIT).get();
      const stats = (await adminDb.doc(`CampaignLinkStats/${code}`).get()).data() || {};
      return { ...summarizeLinkOrders(code, snap.docs.map((d) => d.data())), views: Number(stats.view) || 0, views7: lastSevenDays(stats.days, "view"), whatsapp: Number(stats.whatsapp) || 0, truncated: snap.size >= LIMIT };
    }));
    return NextResponse.json({ ok: true, results }, { headers: noStore });
  } catch (error) {
    console.error("[admin/commercial-links/results]", error instanceof Error ? error.name : "UNKNOWN");
    return NextResponse.json({ ok: false, error: "RESULTS_READ_FAILED" }, { status: 500, headers: noStore });
  }
}
