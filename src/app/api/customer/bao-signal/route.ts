import { NextRequest, NextResponse } from "next/server";
import { signalTerm } from "@/lib/baoSignals";
import { recordBaoSignal } from "@/lib/server/baoSignals";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (raw.length > 200) return new NextResponse(null, { status: 413 });
  let body: { kind?: unknown; term?: unknown };
  try { body = JSON.parse(raw); } catch { return new NextResponse(null, { status: 400 }); }
  const term = signalTerm(body.term);
  if (!term || (body.kind !== "search" && body.kind !== "unanswered")) return new NextResponse(null, { status: 400 });
  await recordBaoSignal(body.kind, term);
  return new NextResponse(null, { status: 204 });
}
