import { NextRequest, NextResponse } from "next/server";
import { isBaoOutcome, signalTerm } from "@/lib/baoSignals";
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
  const term = signalTerm(body.term);
  if (!term || (body.kind !== "search" && body.kind !== "unanswered")) return new NextResponse(null, { status: 400 });
  await recordBaoSignal(body.kind, term);
  return new NextResponse(null, { status: 204 });
}
