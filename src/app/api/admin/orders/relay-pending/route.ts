import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { isAdminEmail } from "@/lib/adminAuthorization";
import { drainIntegrationOutbox } from "@/lib/integration/server/relay";
import { getRelayConfig } from "@/lib/integration/server/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** "Reenviar pendentes": o mesmo envio do agendamento, pedido por quem administra. Respeita o intervalo entre
 * tentativas, o limite e a identidade de cada aviso; a fila de falhas definitivas não é reativada. */
export async function POST(req: NextRequest) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  const decoded = token ? await adminAuth.verifyIdToken(token, true).catch(() => null) : null;
  if (!decoded?.email || !isAdminEmail(decoded.email)) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  if (!getRelayConfig().enabled) return NextResponse.json({ ok: false, error: "Envio ao Entregas desligado neste ambiente." }, { status: 409 });
  try {
    const { claimed, sent, failed } = await drainIntegrationOutbox();
    return NextResponse.json({ ok: true, claimed, sent, failed }, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false, error: "Não foi possível reenviar agora." }, { status: 503 });
  }
}
