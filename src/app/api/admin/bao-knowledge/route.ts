import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { adminDb } from "@/lib/integration/server/admin";
import { isAdminReader } from "@/lib/integration/server/adminReader";
import { isAdminEmail } from "@/lib/adminAuthorization";
import { BAO_KNOWLEDGE_PRIVATE, BAO_KNOWLEDGE_PUBLIC, knowledgeHasPersonalData, normalizeBaoKnowledge, publicBaoKnowledge } from "@/lib/baoKnowledge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store, max-age=0" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
const claimsOf = async (request: NextRequest) => {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  try { return bearer ? await adminAuth.verifyIdToken(bearer, true) : null; } catch { return null; }
};

export async function GET(request: NextRequest) {
  const claims = await claimsOf(request);
  let allowed = false;
  try { allowed = Boolean(claims) && await isAdminReader(claims!); } catch { allowed = false; }
  if (!allowed) return json({ ok: false, error: "UNAUTHORIZED" }, 401);
  try {
    const snap = await adminDb.doc(BAO_KNOWLEDGE_PRIVATE).get();
    return json({ ok: true, knowledge: normalizeBaoKnowledge(snap.data()) });
  } catch { return json({ ok: false, error: "UNAVAILABLE" }, 503); }
}

/** Grava o cadastro completo e, na mesma operação, a projeção pública mínima. Só o administrador permanente. */
export async function PUT(request: NextRequest) {
  const claims = await claimsOf(request);
  if (!claims || !isAdminEmail(claims.email)) return json({ ok: false, error: "UNAUTHORIZED" }, 401);
  const raw = await request.text();
  if (raw.length > 60_000) return json({ ok: false, error: "PAYLOAD_TOO_LARGE" }, 413);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return json({ ok: false, error: "INVALID_REQUEST" }, 400); }
  const knowledge = normalizeBaoKnowledge((body as { knowledge?: unknown })?.knowledge);
  if (knowledgeHasPersonalData(knowledge)) return json({ ok: false, error: "PERSONAL_DATA" }, 422);
  try {
    const batch = adminDb.batch();
    batch.set(adminDb.doc(BAO_KNOWLEDGE_PRIVATE), { schemaVersion: 1, ...knowledge, updatedAt: FieldValue.serverTimestamp() });
    batch.set(adminDb.doc(BAO_KNOWLEDGE_PUBLIC), { ...publicBaoKnowledge(knowledge), updatedAt: FieldValue.serverTimestamp() });
    await batch.commit();
    return json({ ok: true, knowledge });
  } catch { return json({ ok: false, error: "UNAVAILABLE" }, 503); }
}
