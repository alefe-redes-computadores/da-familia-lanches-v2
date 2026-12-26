import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { adminDb } from "@/lib/integration/server/admin";
import { isAdminEmail } from "@/lib/adminAuthorization";
import { effectiveTestEmails, testEmailList, TEST_ACCESS_DOC } from "@/lib/testAccess";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store, max-age=0" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });

async function adminOf(request: NextRequest) {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  if (!bearer) return null;
  try { const claims = await adminAuth.verifyIdToken(bearer, true); return isAdminEmail(claims.email) ? claims : null; } catch { return null; }
}

/** Lê a lista e, na mesma transação, tira do documento público o que ainda estiver lá. */
async function apply(by: string, change: (emails: string[]) => string[]) {
  const privateRef = adminDb.doc(TEST_ACCESS_DOC), storeRef = adminDb.doc("settings/loja");
  return adminDb.runTransaction(async (tx) => {
    const [secret, store] = await Promise.all([tx.get(privateRef), tx.get(storeRef)]);
    const current = effectiveTestEmails(secret.data(), store.data());
    const next = testEmailList(change(current));
    const legacy = store.data()?.testAllowedEmails !== undefined;
    if (legacy || JSON.stringify(next) !== JSON.stringify(current)) tx.set(privateRef, { emails: next, updatedBy: by, updatedAt: FieldValue.serverTimestamp() });
    if (legacy) tx.update(storeRef, { testAllowedEmails: FieldValue.delete() });
    return next;
  });
}

export async function GET(request: NextRequest) {
  const claims = await adminOf(request);
  if (!claims) return json({ ok: false, error: "UNAUTHORIZED" }, 401);
  try { return json({ ok: true, emails: await apply(String(claims.email), (emails) => emails) }); }
  catch { return json({ ok: false, error: "TEST_ACCESS_UNAVAILABLE" }, 503); }
}

export async function POST(request: NextRequest) {
  const claims = await adminOf(request);
  if (!claims) return json({ ok: false, error: "UNAUTHORIZED" }, 401);
  const raw = await request.text();
  if (raw.length > 1_000) return json({ ok: false, error: "PAYLOAD_TOO_LARGE" }, 413);
  let body: { action?: unknown; email?: unknown };
  try { body = JSON.parse(raw); } catch { return json({ ok: false, error: "INVALID_REQUEST" }, 400); }
  const [email] = testEmailList([body.email]);
  if (!email || (body.action !== "add" && body.action !== "remove")) return json({ ok: false, error: "INVALID_REQUEST" }, 400);
  try {
    return json({ ok: true, emails: await apply(String(claims.email), (emails) => body.action === "add" ? [...emails, email] : emails.filter((item) => item !== email)) });
  } catch { return json({ ok: false, error: "TEST_ACCESS_UNAVAILABLE" }, 503); }
}
