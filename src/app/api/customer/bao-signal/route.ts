import { NextRequest, NextResponse } from "next/server";
import { isBaoOutcome, LEARNED_KEY, PARTY_KEY, signalTerm, TOPIC_KEY } from "@/lib/baoSignals";
import { FEEDBACK_KEY } from "@/lib/baoFeedback";
import { recordBaoOutcome, recordBaoSignal } from "@/lib/server/baoSignals";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (raw.length > 200) return new NextResponse(null, { status: 413 });
  let body: { kind?: unknown; term?: unknown };
  try { body = JSON.parse(raw); } catch { return new NextResponse(null, { status: 400 }); }
  if (body.kind === "outcome") {
    if (!isBaoOutcome(body.term)) return new NextResponse(null, { status: 400 });
    await recordBaoOutcome(body.term);
    return new NextResponse(null, { status: 204 });
  }
  if (body.kind === "topic" || body.kind === "party" || body.kind === "learned" || body.kind === "feedback") {
    if (typeof body.term !== "string" || !{ topic: TOPIC_KEY, party: PARTY_KEY, learned: LEARNED_KEY, feedback: FEEDBACK_KEY }[body.kind].test(body.term)) return new NextResponse(null, { status: 400 });
    await recordBaoSignal(body.kind, body.term);
    return new NextResponse(null, { status: 204 });
  }
  const term = signalTerm(body.term);
  if (!term || (body.kind !== "search" && body.kind !== "unanswered")) return new NextResponse(null, { status: 400 });
  await recordBaoSignal(body.kind, term);
  return new NextResponse(null, { status: 204 });
}
