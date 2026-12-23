import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { adminDb } from "@/lib/integration/server/admin";
import { isAdminReader } from "@/lib/integration/server/adminReader";
import { BAO_SIGNALS_COLLECTION, SIGNAL_RETENTION_DAYS as DAYS, summarizeSignals } from "@/lib/baoSignals";
import { pruneBaoSignals, signalDay } from "@/lib/server/baoSignals";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store, max-age=0" };

export async function GET(request: NextRequest) {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  let allowed = false;
  try { allowed = Boolean(bearer) && await isAdminReader(await adminAuth.verifyIdToken(bearer, true)); } catch { allowed = false; }
  if (!allowed) return NextResponse.json({ ok: false, error: "UNAUTHORIZED" }, { status: 401, headers });
  try {
    await pruneBaoSignals();
    const refs = Array.from({ length: DAYS }, (_, index) => adminDb.collection(BAO_SIGNALS_COLLECTION).doc(signalDay(Date.now() - index * 86_400_000)));
    const docs = (await adminDb.getAll(...refs)).flatMap((snap) => snap.exists ? [snap.data()!] : []);
    return NextResponse.json({ ok: true, ...summarizeSignals(docs) }, { headers });
  } catch { return NextResponse.json({ ok: false, error: "SIGNALS_UNAVAILABLE" }, { status: 503, headers }); }
}
