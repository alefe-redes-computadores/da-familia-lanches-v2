import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { adminDb } from "@/lib/integration/server/admin";
import { isAdminReader } from "@/lib/integration/server/adminReader";
import { isAdminEmail } from "@/lib/adminAuthorization";
import { signalTerm } from "@/lib/baoSignals";
import { BAO_SIGNALS_COLLECTION, SIGNAL_RETENTION_DAYS as DAYS, summarizeSignals } from "@/lib/baoSignals";
import { pruneBaoSignals, signalDay } from "@/lib/server/baoSignals";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store, max-age=0" };

const claimsOf = async (request: NextRequest) => {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  try { return bearer ? await adminAuth.verifyIdToken(bearer, true) : null; } catch { return null; }
};
/** Termos que o gestor mandou ignorar: privados e com o mesmo prazo das contagens. */
const IGNORED = "store_private/baoIgnored";
const alive = (data: Record<string, unknown> | undefined) => {
  const limit = signalDay(Date.now() - DAYS * 86_400_000);
  return Object.fromEntries(Object.entries((data?.terms ?? {}) as Record<string, string>).filter(([, day]) => typeof day === "string" && day > limit));
};

export async function GET(request: NextRequest) {
  const claims = await claimsOf(request);
  let allowed = false;
  try { allowed = Boolean(claims) && await isAdminReader(claims!); } catch { allowed = false; }
  if (!allowed) return NextResponse.json({ ok: false, error: "UNAUTHORIZED" }, { status: 401, headers });
  try {
    await pruneBaoSignals();
    const refs = Array.from({ length: DAYS }, (_, index) => adminDb.collection(BAO_SIGNALS_COLLECTION).doc(signalDay(Date.now() - index * 86_400_000)));
    const docs = (await adminDb.getAll(...refs)).flatMap((snap) => snap.exists ? [snap.data()!] : []);
    const ignored = Object.keys(alive((await adminDb.doc(IGNORED).get()).data()));
    return NextResponse.json({ ok: true, ...summarizeSignals(docs), ignored }, { headers });
  } catch { return NextResponse.json({ ok: false, error: "SIGNALS_UNAVAILABLE" }, { status: 503, headers }); }
}

export async function POST(request: NextRequest) {
  const claims = await claimsOf(request);
  if (!claims || !isAdminEmail(claims.email)) return NextResponse.json({ ok: false, error: "UNAUTHORIZED" }, { status: 401, headers });
  let body: { action?: unknown; term?: unknown };
  try { body = JSON.parse((await request.text()).slice(0, 500)); } catch { return NextResponse.json({ ok: false, error: "INVALID_REQUEST" }, { status: 400, headers }); }
  const term = signalTerm(body.term);
  if (!term || (body.action !== "ignore" && body.action !== "restore")) return NextResponse.json({ ok: false, error: "INVALID_REQUEST" }, { status: 400, headers });
  try {
    const ref = adminDb.doc(IGNORED);
    await adminDb.runTransaction(async (tx) => {
      const terms = alive((await tx.get(ref)).data());
      if (body.action === "ignore") terms[term] = signalDay(); else delete terms[term];
      tx.set(ref, { terms });
    });
    return NextResponse.json({ ok: true }, { headers });
  } catch { return NextResponse.json({ ok: false, error: "SIGNALS_UNAVAILABLE" }, { status: 503, headers }); }
}
