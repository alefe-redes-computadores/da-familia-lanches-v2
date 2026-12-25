import "server-only";
import { adminDb } from "@/lib/integration/server/admin";
import { campaignMessage } from "@/lib/campaignMessages";
import { chooseVisualCampaign, normalizeCampaignList, type CampaignMoment } from "@/lib/visualCampaigns";

const MOMENT: Partial<Record<string, CampaignMoment>> = {
  "order.created": "received", "order.production": "preparing", "order.ready": "ready", "order.pickup_completed": "completed",
  "delivery.started": "outForDelivery", "delivery.completed": "completed",
};

/** Texto sazonal gravado junto do aviso na criação: retentativa repete o mesmo conteúdo, mesmo que a campanha mude.
 * Não cria aviso, não altera os demais campos e nunca impede o envio operacional. */
export async function campaignStamp(eventType: string, values: { nome?: string | null; pedido?: string | null }): Promise<{ campaign_message?: { campaign_id: string; version: number; moment: CampaignMoment; text: string } }> {
  const moment = MOMENT[eventType];
  if (!moment) return {};
  try {
    const snap = await adminDb.collection("settings").doc("visualCampaigns").get();
    const campaign = snap.exists ? chooseVisualCampaign(normalizeCampaignList(snap.data()?.items)) : null;
    const text = campaignMessage(campaign, moment, values);
    return campaign && text ? { campaign_message: { campaign_id: campaign.id, version: Number(snap.data()?.revision) || 0, moment, text } } : {};
  } catch {
    return {};
  }
}
