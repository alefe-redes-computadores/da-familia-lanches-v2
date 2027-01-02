"use client";

import { useEffect, useMemo } from "react";
import { useCatalog } from "@/hooks/useCatalog";
import { useCartStore } from "@/store/cart.store";
import { cartCatalogSignature, reconcileCartCatalog } from "@/lib/cartCatalogReconciliation";

/** Sacola e checkout conferem os preços pela mesma regra: sem isso o checkout retomado mostrava o valor antigo do aparelho. */
export function useCartCatalogReview() {
  const items = useCartStore((state) => state.items);
  const replaceItems = useCartStore((state) => state.replaceItems);
  const { products, allAddons, loading, error, source } = useCatalog({ sellable: true });
  const reconciliation = useMemo(() => {
    // Falha da consulta nunca sobrescreve preço nem disponibilidade da sacola guardada; o servidor confere no envio.
    if (loading || !items.length || error || source !== "hybrid") return null;
    return reconcileCartCatalog(items, new Map(products.map((product) => [product.id, product])), allAddons);
  }, [allAddons, loading, error, source, items, products]);
  // Diferença só de cadastro (texto, ordem, campo novo): atualiza sozinho, sem pedir confirmação.
  useEffect(() => {
    if (!reconciliation || reconciliation.material) return;
    if (cartCatalogSignature(useCartStore.getState().items) === reconciliation.originalSignature) replaceItems(reconciliation.next);
  }, [reconciliation, replaceItems]);
  return reconciliation;
}
