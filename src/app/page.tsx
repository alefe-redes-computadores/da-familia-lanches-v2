import { InitialCatalog } from "@/components/home/InitialCatalog";
import { getPublicCatalogSnapshot } from "@/lib/integration/server/publicCatalogSnapshot";
import HomeView from "./HomeView";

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

export default async function Page() {
  return <InitialCatalog seed={await initialCatalog()}><HomeView /></InitialCatalog>;
}
