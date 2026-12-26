import "server-only";
import { unstable_cache } from "next/cache";
import { adminDb } from "@/lib/integration/server/admin";
import { DEFAULT_VISUAL_CAMPAIGNS, normalizeCampaignList } from "@/lib/visualCampaigns";

/** Uma leitura só, usada pela rota pública e pela vitrine desenhada no servidor. */
export const readPublicVisualCampaigns = unstable_cache(async () => {
  const snap = await adminDb.doc("settings/visualCampaigns").get();
  return snap.exists ? normalizeCampaignList(snap.data()?.items) : DEFAULT_VISUAL_CAMPAIGNS;
}, ["dfl-visual-campaigns-v1"], { revalidate: 120, tags: ["dfl-visual-campaigns"] });
