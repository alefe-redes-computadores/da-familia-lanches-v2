import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { adminDb } from "@/lib/integration/server/admin";
import { isAdminEmail } from "@/lib/adminAuthorization";
import { EDGE_TAGS, purgeEdge } from "@/lib/server/edgeCache";

export const runtime = "nodejs";
const noStore = { "Cache-Control": "no-store" };

/**
 * Para as poucas telas do Admin que gravam direto no banco (ordem das categorias, funcionamento da loja):
 * depois de salvar, o cardápio materializado e a cópia guardada na borda deixam de valer. Não grava dado comercial.
 */
export async function POST(request: NextRequest) {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  const admin = bearer ? await adminAuth.verifyIdToken(bearer, true).catch(() => null) : null;
  if (!admin || !isAdminEmail(admin.email)) return NextResponse.json({ ok: false, error: "AUTH_REQUIRED" }, { status: 401, headers: noStore });
  await adminDb.collection("public_materialized").doc("catalog_v1").delete().catch(() => undefined);
  try { revalidateTag("public-catalog", { expire: 0 }); revalidateTag("dfl-store-status", { expire: 0 }); revalidateTag("public-promotions", { expire: 0 }); } catch { /* sem autoridade em cache neste ambiente */ }
  const purged = (await Promise.all([purgeEdge(EDGE_TAGS.catalog), purgeEdge(EDGE_TAGS.promotions)])).every(Boolean);
  return NextResponse.json({ ok: true, purged }, { headers: noStore });
}
