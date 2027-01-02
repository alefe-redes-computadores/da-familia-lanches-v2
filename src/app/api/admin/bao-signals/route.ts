import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { adminDb } from "@/lib/integration/server/admin";
import { isAdminReader } from "@/lib/integration/server/adminReader";
import { isAdminEmail } from "@/lib/adminAuthorization";
import { signalTerm } from "@/lib/baoSignals";
import { BAO_SIGNALS_COLLECTION, SIGNAL_RETENTION_DAYS as DAYS, summarizeQuality, summarizeSignals } from "@/lib/baoSignals";
import { BAO_QUALITY, pruneBaoSignals, signalDay } from "@/lib/server/baoSignals";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store, max-age=0" };

const claimsOf = async (request: NextRequest) => {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  try { return bearer ? await adminAuth.verifyIdToken(bearer, true) : null; } catch { return null; }
};
/** Termos que o gestor mandou ignorar: privados e com o mesmo prazo das contagens. */
const IGNORED = "store_private/baoIgnored";
/** Leituras diárias da cobertura (só o número), para mostrar evolução medida e nunca estimada. */
const COVERAGE = "store_private/baoCoverage";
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
    const docs = (await adminDb.getAll(...refs)).flatMap((snap) => snap.exists ? [{ ...snap.data()!, day: snap.id }] : []);
    const ignored = Object.keys(alive((await adminDb.doc(IGNORED).get()).data()));
    const days = ((await adminDb.doc(COVERAGE).get()).data()?.days ?? {}) as Record<string, number>;
    // Comparação com a primeira leitura do mês corrente; sem leitura anterior a hoje, não há evolução a mostrar.
    const today = signalDay(), first = Object.keys(days).filter((day) => day.startsWith(today.slice(0, 7)) && day < today).sort()[0];
    const quality = ((await adminDb.doc(BAO_QUALITY).get()).data()?.days ?? {}) as Record<string, Record<string, unknown>>;
    return NextResponse.json({ ok: true, ...summarizeSignals(docs, signalDay(Date.now() - 7 * 86_400_000)), ignored, coverageMonthStart: first ? days[first] : null, quality: summarizeQuality(quality, signalDay(Date.now() - DAYS * 86_400_000)), qualityRecent: summarizeQuality(quality, signalDay(Date.now() - 7 * 86_400_000)) }, { headers });
  } catch { return NextResponse.json({ ok: false, error: "SIGNALS_UNAVAILABLE" }, { status: 503, headers }); }
}

export async function POST(request: NextRequest) {
  const claims = await claimsOf(request);
  if (!claims || !isAdminEmail(claims.email)) return NextResponse.json({ ok: false, error: "UNAUTHORIZED" }, { status: 401, headers });
  let body: { action?: unknown; term?: unknown };
  try { body = JSON.parse((await request.text()).slice(0, 500)); } catch { return NextResponse.json({ ok: false, error: "INVALID_REQUEST" }, { status: 400, headers }); }
  const value = (body as { value?: unknown }).value;
  if (body.action === "coverage") {
    if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 100) return NextResponse.json({ ok: false, error: "INVALID_REQUEST" }, { status: 400, headers });
    try {
      const ref = adminDb.doc(COVERAGE);
      await adminDb.runTransaction(async (tx) => {
        const days = { ...(((await tx.get(ref)).data()?.days ?? {}) as Record<string, number>), [signalDay()]: value };
        tx.set(ref, { days: Object.fromEntries(Object.entries(days).sort().slice(-62)) });
      });
      return NextResponse.json({ ok: true }, { headers });
    } catch { return NextResponse.json({ ok: false, error: "SIGNALS_UNAVAILABLE" }, { status: 503, headers }); }
  }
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
