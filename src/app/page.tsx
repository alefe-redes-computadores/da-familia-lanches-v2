import { InitialCatalog } from "@/components/home/InitialCatalog";
import { getPublicCatalogSnapshot } from "@/lib/integration/server/publicCatalogSnapshot";
import HomeView from "./HomeView";
import { SeededVisualCampaign } from "@/components/layout/VisualCampaignProvider";
import { readPublicVisualCampaigns } from "@/lib/integration/server/visualCampaignsRead";
import { readPublicStoreStatus } from "@/lib/integration/server/storeStatusRead";
import { brazilClock, brazilDate } from "@/lib/visualCampaigns";

// Por requisição: a vitrine já chega com o cardápio autoritativo (a mesma fonte de /api/public/catalog), sem preço reserva.
export const dynamic = "force-dynamic";
// Nunca segura a página: passando disso, o cardápio é buscado pelo navegador como antes.
const SSR_CATALOG_BUDGET_MS = 1_500;

async function initialCatalog() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const snapshot = await Promise.race([
      getPublicCatalogSnapshot(),
      new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), SSR_CATALOG_BUDGET_MS); }),
    ]);
    return snapshot?.products.length ? { payload: JSON.parse(JSON.stringify(snapshot)), servedAt: Date.now() } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// A campanha só antecipa o desenho: se demorar ou falhar, o navegador consulta como antes.
async function initialCampaign() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const items = await Promise.race([
      readPublicVisualCampaigns(),
      new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), SSR_CATALOG_BUDGET_MS); }),
    ]);
    return items ? { items: JSON.parse(JSON.stringify(items)), today: brazilDate(), clock: brazilClock() } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Aviso da loja já no HTML: sem espaço reservado por palpite e sem a vitrine pular depois.
async function initialStoreStatus() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      readPublicStoreStatus(),
      new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), SSR_CATALOG_BUDGET_MS); }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export default async function Page() {
  const [catalog, campaign, store] = await Promise.all([initialCatalog(), initialCampaign(), initialStoreStatus()]);
  return <InitialCatalog seed={catalog}><SeededVisualCampaign seed={campaign}><HomeView seedStatus={store} /></SeededVisualCampaign></InitialCatalog>;
}
