import { NextResponse } from "next/server";
import { readPublicVisualCampaigns as read } from "@/lib/integration/server/visualCampaignsRead";

export const runtime = "nodejs";
export async function GET() {
  try {
    const items = await read();
    return NextResponse.json({items}, {headers:{"Cache-Control":"no-store"}});
  } catch (error) {
    console.error("[visual-campaigns] read failed", error);
    // Falha aberta somente para identidade visual. Nunca altera pedidos.
    return NextResponse.json({items:[],degraded:true}, {headers:{"Cache-Control":"no-store"}});
  }
}
