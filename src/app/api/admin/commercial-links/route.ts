import { NextRequest, NextResponse } from "next/server";
import { isAdminReader } from "@/lib/integration/server/adminReader";
import { createHash } from "node:crypto";
import { revalidateTag } from "next/cache";
import { FieldValue } from "firebase-admin/firestore";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { adminDb } from "@/lib/integration/server/admin";
import { isAdminEmail } from "@/lib/adminAuthorization";
import { COMMERCIAL_LINKS_DOC, DEFAULT_COMMERCIAL_LINKS, normalizeCommercialLinks } from "@/lib/commercialLinks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store, private" };
const revision = (items: unknown) => createHash("sha256").update(JSON.stringify(items)).digest("hex");
async function authenticate(request: NextRequest, readOnly = false) {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  if (!bearer) return null;
  const claims = await adminAuth.verifyIdToken(bearer, true);
  return isAdminEmail(claims.email) || (readOnly && await isAdminReader(claims)) ? claims : null;
}

export async function GET(request: NextRequest) {
  try {
    if (!await authenticate(request, true)) return NextResponse.json({ ok: false, error: "AUTH_REQUIRED" }, { status: 401, headers: noStore });
    const snap = await adminDb.doc(COMMERCIAL_LINKS_DOC).get();
    const items = snap.exists ? normalizeCommercialLinks(snap.data()?.items) : DEFAULT_COMMERCIAL_LINKS;
    return NextResponse.json({ ok: true, items, revision: revision(items), configured: snap.exists }, { headers: noStore });
  } catch (error) {
    console.error("[admin/commercial-links] read", error instanceof Error ? error.name : "UNKNOWN");
    return NextResponse.json({ ok: false, error: "LINKS_READ_FAILED" }, { status: 500, headers: noStore });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await authenticate(request);
    if (!user) return NextResponse.json({ ok: false, error: "AUTH_REQUIRED" }, { status: 401, headers: noStore });
    const body = await request.text();
    if (Buffer.byteLength(body, "utf8") > 40000) return NextResponse.json({ ok: false, error: "LINKS_PAYLOAD_TOO_LARGE" }, { status: 413, headers: noStore });
    const data = JSON.parse(body) as { items?: unknown; expectedRevision?: unknown };
    const items = normalizeCommercialLinks(data?.items);
    if (!Array.isArray(data?.items) || items.length !== (data.items as unknown[]).length) return NextResponse.json({ ok: false, error: "LINKS_INVALID" }, { status: 400, headers: noStore });
    const ref = adminDb.doc(COMMERCIAL_LINKS_DOC);
    const result = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists ? normalizeCommercialLinks(snap.data()?.items) : DEFAULT_COMMERCIAL_LINKS;
      // Quem salvou antes de voce vence: evita sobrescrever alteracao de outra aba/pessoa.
      if (data.expectedRevision !== revision(current)) return { conflict: true as const };
      tx.set(ref, { schemaVersion: 1, items, updatedBy: user.uid, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      return { conflict: false as const };
    });
    if (result.conflict) return NextResponse.json({ ok: false, error: "LINKS_REVISION_CONFLICT" }, { status: 409, headers: noStore });
    let cacheInvalidated = true;
    try { revalidateTag("dfl-commercial-links", { expire: 0 }); } catch { cacheInvalidated = false; }
    return NextResponse.json({ ok: true, items, revision: revision(items), cacheInvalidated }, { headers: noStore });
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ ok: false, error: "LINKS_INVALID" }, { status: 400, headers: noStore });
    console.error("[admin/commercial-links] save", error instanceof Error ? error.name : "UNKNOWN");
    return NextResponse.json({ ok: false, error: "LINKS_SAVE_FAILED" }, { status: 500, headers: noStore });
  }
}
