import { NextResponse } from "next/server";
import { parseCspReports } from "@/lib/cspReport";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Evita inundar o log com a mesma violacao repetida (por instancia do servidor). */
const seen = new Set<string>();
const MAX_SEEN = 500;

/**
 * Recebe relatorios da CSP em modo Report-Only. Nao autentica (o navegador envia sozinho), nao grava em
 * banco e nao devolve conteudo: so registra uma linha compacta e deduplicada no log do servidor.
 */
export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > 16_384) return new NextResponse(null, { status: 413 });
  let raw = "";
  try { raw = (await request.text()).slice(0, 16_384); } catch { return new NextResponse(null, { status: 204 }); }
  for (const violation of parseCspReports(raw)) {
    const key = `${violation.directive}|${violation.blocked}|${violation.document}`;
    if (seen.has(key)) continue;
    if (seen.size >= MAX_SEEN) seen.clear();
    seen.add(key);
    console.warn("[csp-report]", JSON.stringify(violation));
  }
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

export function GET() {
  return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
}
