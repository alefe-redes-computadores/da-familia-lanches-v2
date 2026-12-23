"use client";

import { createContext } from "react";
import type { CatalogSeed } from "@/lib/publicCatalogClient";

/** Cardápio lido pelo servidor para a página em exibição (só a vitrine o fornece). */
export const CatalogSeedContext = createContext<CatalogSeed | null>(null);
