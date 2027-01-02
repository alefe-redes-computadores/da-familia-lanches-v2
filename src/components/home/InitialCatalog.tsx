"use client";

import type { ReactNode } from "react";
import { CatalogSeedContext } from "@/lib/catalogSeedContext";
import { hydratePublicCatalog, type CatalogSeed } from "@/lib/publicCatalogClient";

/** Entrega à vitrine o cardápio que o servidor acabou de ler, no primeiro desenho (servidor e navegador). */
export function InitialCatalog({ seed, children }: { seed: CatalogSeed | null; children: ReactNode }) {
  if (seed && typeof window !== "undefined") hydratePublicCatalog(seed);
  return <CatalogSeedContext.Provider value={seed}>{children}</CatalogSeedContext.Provider>;
}
