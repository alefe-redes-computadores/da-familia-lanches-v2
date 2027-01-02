import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/integration/server/admin";
import { isChannelStatCode } from "@/lib/channelRoutes";
import { readCommercialLinks } from "@/lib/integration/server/commercialLinks";
import { CAMPAIGN_EVENT_TYPES, commercialLinkState, findCommercialLink, sanitizeCampaignOrigin, linkStatDay, type CampaignEventType } from "@/lib/commercialLinks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };

// Contador anonimo por link. Nao grava endereco de rede, aparelho nem dado pessoal. Falha em silencio: nunca atrapalha o cliente.
export async function POST(request: NextRequest) {
  try {
    const text = await request.text();
    if (text.length > 200) return NextResponse.json({ ok: false }, { status: 413, headers: noStore });
    const body = JSON.parse(text) as { code?: unknown; type?: unknown };
    const code = sanitizeCampaignOrigin(body.code);
    const type = body.type as CampaignEventType;
    if (!code || !CAMPAIGN_EVENT_TYPES.includes(type)) return NextResponse.json({ ok: false }, { status: 400, headers: noStore });
    // Codigo de canal oficial (lista fechada) conta direto; link de campanha so se existir e estiver no ar.
    if (!isChannelStatCode(code)) {
      const { links } = await readCommercialLinks();
      const link = findCommercialLink(links, code);
      // So conta link que existe e esta no ar: codigo inventado ou encerrado nao cria registro.
      if (!link || commercialLinkState(link) !== "active") return new NextResponse(null, { status: 204, headers: noStore });
    }
    await adminDb.doc(`CampaignLinkStats/${code}`).set({ [type]: FieldValue.increment(1), days: { [linkStatDay(new Date())]: { [type]: FieldValue.increment(1) } }, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400, headers: noStore });
  }
}
