import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { adminDb } from "@/lib/integration/server/admin";
import { isAdminEmail } from "@/lib/adminAuthorization";
import { BUSINESS_CONTACT } from "@/lib/businessContact";
import { IS_HML } from "@/lib/buildInfo";
import { currentPixKey, PIX_KEY_DOC, validPixKey } from "@/lib/pixKey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store, max-age=0" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
/** Trocar o destino do dinheiro pede login feito há pouco, não uma aba esquecida aberta. */
const RECENT_LOGIN_SECONDS = 15 * 60;

async function ownerOf(request: NextRequest) {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  if (!bearer) return null;
  try {
    const claims = await adminAuth.verifyIdToken(bearer, true);
    return isAdminEmail(claims.email) && claims.email_verified ? claims : null;
  } catch { return null; }
}

export async function GET(request: NextRequest) {
  if (!(await ownerOf(request))) return json({ ok: false, error: "UNAUTHORIZED" }, 401);
  try {
    const ref = adminDb.doc(PIX_KEY_DOC);
    const [snap, history] = await Promise.all([ref.get(), ref.collection("history").orderBy("at", "desc").limit(5).get()]);
    const data = snap.data();
    return json({
      ok: true, key: currentPixKey(data, BUSINESS_CONTACT.pixKey), type: String(data?.type ?? ""), registered: snap.exists,
      history: history.docs.map((entry) => { const item = entry.data(); return { id: entry.id, at: item.at?.toMillis?.() ?? 0, by: String(item.by ?? ""), from: String(item.from ?? ""), to: String(item.to ?? "") }; }),
    });
  } catch { return json({ ok: false, error: "PIX_UNAVAILABLE" }, 503); }
}

export async function POST(request: NextRequest) {
  const claims = await ownerOf(request);
  if (!claims) return json({ ok: false, error: "UNAUTHORIZED" }, 401);
  if (Date.now() / 1000 - Number(claims.auth_time || 0) > RECENT_LOGIN_SECONDS) return json({ ok: false, error: "RECENT_LOGIN_REQUIRED" }, 403);
  const raw = await request.text();
  if (raw.length > 1_000) return json({ ok: false, error: "PAYLOAD_TOO_LARGE" }, 413);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return json({ ok: false, error: "INVALID_REQUEST" }, 400); }
  const key = validPixKey(body.type, body.key, IS_HML);
  if (!key || validPixKey(body.type, body.repeat, IS_HML) !== key) return json({ ok: false, error: "PIX_KEY_INVALID" }, 400);
  try {
    const ref = adminDb.doc(PIX_KEY_DOC);
    const outcome = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const from = currentPixKey(snap.data(), BUSINESS_CONTACT.pixKey);
      // Outra pessoa trocou depois que a tela abriu: confira antes de sobrescrever.
      if (body.expected !== from) return "CHANGED_SINCE";
      if (from === key) return "SAME_KEY";
      tx.set(ref, { key, type: String(body.type), updatedBy: String(claims.email), updatedAt: FieldValue.serverTimestamp() });
      tx.set(ref.collection("history").doc(), { from, to: key, by: String(claims.email), at: FieldValue.serverTimestamp() });
      return "OK";
    });
    return outcome === "OK" ? json({ ok: true }) : json({ ok: false, error: outcome }, 409);
  } catch { return json({ ok: false, error: "PIX_UNAVAILABLE" }, 503); }
}
