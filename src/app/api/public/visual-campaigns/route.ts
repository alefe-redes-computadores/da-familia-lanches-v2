import { unstable_cache } from "next/cache";
import { NextResponse } from "next/server";
import { adminDb } from "@/lib/integration/server/admin";
import { DEFAULT_VISUAL_CAMPAIGNS, normalizeCampaignList } from "@/lib/visualCampaigns";

import { CAMPAIGNS_EDGE_SECONDS, EDGE_TAGS, edgeCacheHeaders } from "@/lib/server/edgeCache";

export const runtime = "nodejs";
const read = unstable_cache(async () => {
  const snap = await adminDb.doc("settings/visualCampaigns").get();
  return snap.exists ? normalizeCampaignList(snap.data()?.items) : DEFAULT_VISUAL_CAMPAIGNS;
}, ["dfl-visual-campaigns-v1"], { revalidate: 120, tags: ["dfl-visual-campaigns"] });

export async function GET() {
  try {
    const items = await read();
    return NextResponse.json({items}, {headers:{"Cache-Control":"no-store", ...edgeCacheHeaders(EDGE_TAGS.campaigns, CAMPAIGNS_EDGE_SECONDS)}});
  } catch (error) {
    console.error("[visual-campaigns] read failed", error);
    // Falha aberta somente para identidade visual. Nunca altera pedidos.
    return NextResponse.json({items:[],degraded:true}, {headers:{"Cache-Control":"no-store"}});
  }
}
