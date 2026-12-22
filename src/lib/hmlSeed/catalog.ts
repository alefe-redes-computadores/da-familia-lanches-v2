/** Cardápio fictício da homologação. O Site só mostra catálogo publicado, então a HML precisa do seu. */
import { products } from '../../data/products';
import { ADDONS } from '../../data/addons';
import { HML_MARK, HML_SEED_VERSION, type SeedDoc } from './policy';

export const HML_CATALOG_COLLECTIONS = ['CatalogoProdutos', 'CatalogoAdicionais'] as const;
export const HML_CATALOG_SNAPSHOT = 'public_materialized/catalog_v1';

const clean = (value: object) => ({ ...JSON.parse(JSON.stringify(value)), [HML_MARK]: true, hmlSeedVersion: HML_SEED_VERSION });
export function buildCatalogDocs(): SeedDoc[] {
  return [
    ...products.map((p) => ({ path: `CatalogoProdutos/${p.id}`, data: clean({ ...p, disponivel: p.disponivel !== false }) })),
    ...ADDONS.map((a) => ({ path: `CatalogoAdicionais/${a.id}`, data: clean({ ...a, disponivel: a.disponivel !== false }) })),
  ];
}
