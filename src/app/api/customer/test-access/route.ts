import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { adminDb } from "@/lib/integration/server/admin";
import { effectiveTestEmails, TEST_ACCESS_DOC } from "@/lib/testAccess";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store, max-age=0" };

/** Responde só sobre a própria conta: "este e-mail está liberado?". Nunca devolve a lista. */
export async function GET(request: NextRequest) {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  if (!bearer) return NextResponse.json({ allowed: false }, { status: 401, headers });
  let email = "";
  try { const claims = await adminAuth.verifyIdToken(bearer); if (claims.email_verified) email = String(claims.email ?? "").toLowerCase(); }
  catch { return NextResponse.json({ allowed: false }, { status: 401, headers }); }
  try {
    const [secret, store] = await Promise.all([adminDb.doc(TEST_ACCESS_DOC).get(), adminDb.doc("settings/loja").get()]);
    return NextResponse.json({ allowed: Boolean(email) && effectiveTestEmails(secret.data(), store.data()).includes(email) }, { headers });
  } catch { return NextResponse.json({ allowed: false }, { status: 503, headers }); }
}
