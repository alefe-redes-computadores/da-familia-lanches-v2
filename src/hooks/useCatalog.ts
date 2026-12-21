"use client";

import { useEffect, useMemo, useState } from "react";
import {
  availableAddonsForProduct,
  mergeAddons,
  mergeAllAddons,
  mergeProducts,
  normalizeRemoteAddonRecord,
  normalizeRemoteProductRecord,
  type CatalogSource,
} from "@/lib/catalog";
import {
  readPublicCatalog,
  reloadPublicCatalog,
  subscribePublicCatalog,
} from "@/lib/publicCatalogClient";
import type { Product } from "@/data/products";
import type { Addon } from "@/data/addons";
import { adaptCatalogKnowledge, eligibleAddonsWithWitness } from "@/lib/one/catalogKnowledgeAdapter";
import { buildCatalogKnowledgeIndex } from "@/lib/one/catalogKnowledge";
import { addonPolicy } from "@/lib/catalogAddonPolicy";
import { productGroupConfiguration, inspectProductSelections } from "@/lib/catalogModifierGroups";

const recordData = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

export const reloadCatalog = reloadPublicCatalog;

export function useCatalog(options:{withRelations?:boolean} = {}) {
  const [snapshot, setSnapshot] = useState(readPublicCatalog);

  useEffect(() => subscribePublicCatalog(setSnapshot), []);

  const records = snapshot.payload;
  const remoteProducts = useMemo(
    () =>
      (Array.isArray(records?.products) ? records.products : [])
        .map((item) =>
          normalizeRemoteProductRecord(
            String(item?.id ?? ""),
            recordData(item?.data),
          ),
        )
        .filter((item): item is Product => Boolean(item)),
    [records],
  );

  const remoteAddons = useMemo(
    () =>
      (Array.isArray(records?.addons) ? records.addons : [])
        .map((item) =>
          normalizeRemoteAddonRecord(
            String(item?.id ?? ""),
            recordData(item?.data),
          ),
        )
        .filter((item): item is Addon => Boolean(item)),
    [records],
  );

  const products = useMemo(() => mergeProducts(remoteProducts), [remoteProducts]);
  const allAddons = useMemo(() => mergeAllAddons(remoteAddons), [remoteAddons]);
  const addons = useMemo(() => mergeAddons(remoteAddons), [remoteAddons]);
  const source: CatalogSource =
    remoteProducts.length || remoteAddons.length ? "hybrid" : "fallback";

  // Only Home requests the relational index. No additional listener or network.
  // Use published normalized records, never fallback-merged composition as proof.
  const relationIndex = useMemo(() => {
    const revision=records?.generatedAt;
    if(!options.withRelations || !snapshot.ready || snapshot.stale || snapshot.error || !revision) return [];
    return buildCatalogKnowledgeIndex(adaptCatalogKnowledge(remoteProducts,remoteAddons,revision,{
      eligibleAddons:(p,a)=>{
        const overall=addonPolicy(p),config=productGroupConfiguration(p);
        return eligibleAddonsWithWitness(availableAddonsForProduct(p,[...a]),{valid:overall.valid&&config.valid,min:overall.min,max:overall.max,groups:config.groups},ids=>inspectProductSelections(p,ids).valid);
      },
      permittedRemovals:p=>p.removableIngredients??[],
      // No approved complete-ingredient field exists in the current public schema.
    }));
  },[options.withRelations,snapshot.ready,snapshot.stale,snapshot.error,records?.generatedAt,remoteProducts,remoteAddons]);
  return {
    relationIndex,
    products,
    addons,
    allAddons,
    source,
    // loading = ainda não confirmado pelo servidor (inclui o cardápio guardado). Só a vitrine pode exibir `stale`.
    loading: !snapshot.ready || Boolean(snapshot.stale),
    stale: Boolean(snapshot.stale),
    error: snapshot.error,
    refreshing: snapshot.refreshing,
    reload: reloadCatalog,
    remoteProducts: remoteProducts.length,
    remoteAddons: remoteAddons.length,
  };
}
