import "server-only";
import { cache } from "react";
import { getPublicCatalogSnapshot, isFreshCatalogSnapshot, SEO_SNAPSHOT_MAX_AGE_MS } from "./publicCatalogSnapshot";
import { products as fallback } from "@/data/products";
import { publishedProducts } from "@/lib/catalog";
import { mergeCategories, normalizeRemoteCategoryRecord } from "@/lib/catalogCategories";
import type { CatalogCategory } from "@/lib/catalogCategories";

const unavailable = () => ({ products: fallback.filter(p => p.disponivel !== false), verified: false as const });

async function readPublicSeoCatalog() {
  try {
    const data = await getPublicCatalogSnapshot();
    // Metadata and price use the same materialized authority and freshness rule.
    if (!isFreshCatalogSnapshot(data, SEO_SNAPSHOT_MAX_AGE_MS)) return unavailable();
    const products = publishedProducts(data.products);
    const categories = mergeCategories(data.categories.map(r => normalizeRemoteCategoryRecord(r.id, r.data)).filter((c): c is CatalogCategory => Boolean(c)));
    const allowed = new Set(categories.filter(c => c.active).map(c => c.id));
    return { products: products.filter(p => p.disponivel !== false && allowed.has(p.category)), verified: true as const };
  } catch {
    return unavailable();
  }
}

// React cache deduplicates reads within a server render, not across mutations.
export const publicSeoCatalog=cache(readPublicSeoCatalog);
