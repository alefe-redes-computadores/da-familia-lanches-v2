"use client";

import { startTransition, useContext, useEffect, useMemo, useState } from "react";
import {
  availableAddonsForProduct,
  publishedProducts,
  publishedAddons,
  type CatalogSource,
} from "@/lib/catalog";
import {
  seededPublicCatalog,
  reloadPublicCatalog,
  subscribePublicCatalog,
} from "@/lib/publicCatalogClient";
import { withComboAvailability } from "@/lib/comboAvailability";
import { CatalogSeedContext } from "@/lib/catalogSeedContext";
import type { Product } from "@/data/products";
import type { Addon } from "@/data/addons";
import { adaptCatalogKnowledge, eligibleAddonsWithWitness } from "@/lib/one/catalogKnowledgeAdapter";
import { buildCatalogKnowledgeIndex } from "@/lib/one/catalogKnowledge";
import { addonPolicy } from "@/lib/catalogAddonPolicy";
import { productGroupConfiguration, inspectProductSelections } from "@/lib/catalogModifierGroups";

export const reloadCatalog = reloadPublicCatalog;

export function useCatalog(options:{withRelations?:boolean;sellable?:boolean} = {}) {
  const seed = useContext(CatalogSeedContext);
  const [snapshot, setSnapshot] = useState(() => seededPublicCatalog(seed));

  // A chegada do cardápio redesenha muita coisa: como transição, o React fatia o trabalho e o toque continua respondendo.
  useEffect(() => subscribePublicCatalog(next => startTransition(() => setSnapshot(next))), []);

  const records = snapshot.payload;
  const remoteProducts=useMemo(()=>publishedProducts(records?.products??[]),[records]);
  const remoteAddons=useMemo(()=>publishedAddons(records?.addons??[]),[records]);
  const verified=Boolean(snapshot.ready&&!snapshot.stale&&!snapshot.error&&records?.generatedAt&&Number.isFinite(Date.parse(records.generatedAt)));
  // Never promote static seed prices, missing products or stale snapshots to
  // current offers. Last-confirmed cart/order snapshots are handled separately.
  // Lado público: combo com item pausado não está à venda. O Admin continua vendo o cadastro como foi salvo.
  const products=useMemo(()=>options.sellable?withComboAvailability(remoteProducts):remoteProducts,[options.sellable,remoteProducts]);
  const allAddons=remoteAddons;
  const addons=useMemo(()=>allAddons.filter(a=>a.disponivel===true),[allAddons]);
  const confirmedProducts=useMemo(()=>verified?products.filter(product=>product.disponivel===true):[],[products,verified]);
  const source:CatalogSource=verified?"hybrid":"fallback";

  // Only Home requests the relational index. No additional listener or network.
  // Use published normalized records, never fallback-merged composition as proof.
  const relationIndex = useMemo(() => {
    const revision=records?.generatedAt;
    if(!options.withRelations || !snapshot.ready || snapshot.stale || snapshot.error || !revision) return [];
    return buildCatalogKnowledgeIndex(adaptCatalogKnowledge(products,remoteAddons,revision,{
      eligibleAddons:(p,a)=>{
        const overall=addonPolicy(p),config=productGroupConfiguration(p);
        return eligibleAddonsWithWitness(availableAddonsForProduct(p,[...a]),{valid:overall.valid&&config.valid,min:overall.min,max:overall.max,groups:config.groups},ids=>inspectProductSelections(p,ids).valid);
      },
      permittedRemovals:p=>p.removableIngredients??[],
      // Só o que o dono declarou como lista completa; nunca inferido.
      completeCompositionIds:new Set(products.filter(p=>p.ingredientsComplete&&p.detailsItems?.length).map(p=>p.id)),
    }));
  },[options.withRelations,snapshot.ready,snapshot.stale,snapshot.error,records?.generatedAt,products,remoteAddons]);
  return {
    relationIndex,
    confirmedProducts,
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
