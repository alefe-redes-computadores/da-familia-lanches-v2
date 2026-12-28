/** Antes de publicar: o banner abre mesmo e o botão não leva a área da equipe. Só a resposta definitiva de
 * "não existe" ou "sem acesso" recusa; falha de rede não impede o dono de salvar. */
import { customerPagePath, privateDestination, type VisualCampaign } from "@/lib/visualCampaigns";

const live = (campaign: VisualCampaign) => !campaign.archived && (campaign.status === "active" || campaign.status === "scheduled");
const MISSING = new Set([401, 403, 404, 410]);

export async function unavailableCampaignMedia(next: readonly VisualCampaign[], previous: readonly VisualCampaign[], origin: string, probe: typeof fetch = fetch): Promise<string | null> {
  for (const campaign of next.filter(live)) {
    const before = previous.find((item) => item.id === campaign.id);
    const fresh = !before || !live(before);
    if (campaign.destination === "url" && privateDestination(campaign.destinationUrl) && (fresh || before!.destinationUrl !== campaign.destinationUrl)) return "CAMPAIGN_URL_PRIVATE";
    if (campaign.destination === "url" && !customerPagePath(campaign.destinationUrl) && (fresh || before!.destinationUrl !== campaign.destinationUrl)) return "CAMPAIGN_URL_MISSING";
    for (const key of ["bannerDesktop", "bannerMobile"] as const) {
      const url = campaign[key];
      if (!url || (!fresh && before![key] === url)) continue;
      try {
        const response = await probe(new URL(url, origin), { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(4000) });
        if (MISSING.has(response.status)) return "CAMPAIGN_IMAGE_UNAVAILABLE";
      } catch { /* sem resposta: o site já troca para o banner reserva se a imagem não abrir */ }
    }
  }
  return null;
}
