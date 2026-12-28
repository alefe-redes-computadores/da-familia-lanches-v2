import { NextResponse } from "next/server";
import { readPublicVisualCampaigns as read } from "@/lib/integration/server/visualCampaignsRead";

import { CAMPAIGNS_EDGE_SECONDS, EDGE_TAGS, edgeCacheHeaders } from "@/lib/server/edgeCache";

export const runtime = "nodejs";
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
