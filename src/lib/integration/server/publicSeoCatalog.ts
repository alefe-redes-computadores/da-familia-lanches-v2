import "server-only";
import { getPublicCatalogSnapshot, isFreshCatalogSnapshot, SEO_SNAPSHOT_MAX_AGE_MS } from "./publicCatalogSnapshot";
import { products as fallback } from "@/data/products";
import { mergeProducts, normalizeRemoteProductRecord } from "@/lib/catalog";
import { mergeCategories, normalizeRemoteCategoryRecord } from "@/lib/catalogCategories";
import type { Product } from "@/data/products";
import type { CatalogCategory } from "@/lib/catalogCategories";

const unavailable = () => ({ products: fallback.filter(p => p.disponivel !== false), verified: false as const });

export async function publicSeoCatalog() {
  try {
    const data = await getPublicCatalogSnapshot();
    // Next may serve its previous snapshot while revalidating. Do not certify
    // an expired cache as current or create an independent failing cache loop.
    // Bound is wider than the API's (materialized age + cache entry age).
    if (!isFreshCatalogSnapshot(data, SEO_SNAPSHOT_MAX_AGE_MS)) return unavailable();
    const products = mergeProducts(data.products.map(r => normalizeRemoteProductRecord(r.id, r.data)).filter((p): p is Product => Boolean(p)));
    const categories = mergeCategories(data.categories.map(r => normalizeRemoteCategoryRecord(r.id, r.data)).filter((c): c is CatalogCategory => Boolean(c)));
    const allowed = new Set(categories.filter(c => c.active).map(c => c.id));
    return { products: products.filter(p => p.disponivel !== false && allowed.has(p.category)), verified: true as const };
  } catch {
    return unavailable();
  }
}
