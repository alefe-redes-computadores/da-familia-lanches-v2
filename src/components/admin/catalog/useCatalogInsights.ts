"use client";

/** Conferências, filtros, contagens e navegação da lista. */
import { useMemo } from "react";
import { catalogProductMatchesSearch } from "@/lib/catalogAdminSearch";
import { auditCatalogBundles } from "@/lib/catalogIntegrityAudit";
import { auditCommercialCatalog, countValidPromotions } from "@/lib/catalogCommercialAudit";
import { type Product } from "@/data/products";
import { productGaps } from "@/lib/catalogCompleteness";
import { CatalogView } from "@/components/admin/catalog/catalogShared";
import type { useCatalogState } from "@/components/admin/catalog/useCatalogState";

export function useCatalogInsights(m: ReturnType<typeof useCatalogState>) {
  const { products, allAddons, categories, setSearch, deferredSearch, categoryFilter, setCategoryFilter, availabilityFilter, setAvailabilityFilter, deferredAddonSearch, addonFilter, addonSort, reviewFilter, setReviewFilter, listSort, setOpenAllGroups, setView } = m;
  const bundleAudit = useMemo(() => auditCatalogBundles(products), [products]);
  const productsWithBundleIssues = useMemo(() => new Set(bundleAudit.map((issue) => issue.productId)), [bundleAudit]);
  // DFL-R91-GESTAO-COMERCIAL: consulta apenas a lista de produtos ja carregada.
  const commercialAudit = useMemo(() => auditCommercialCatalog(products), [products]);
  const commercialIssueIds = useMemo(() => new Set(commercialAudit.map((issue) => issue.productId)), [commercialAudit]);
  const commercialOfferCount = useMemo(() => countValidPromotions(products), [products]);
  const activeFilterCount = [categoryFilter !== "all", availabilityFilter !== "all", reviewFilter !== "all", listSort !== "manual"].filter(Boolean).length;
  const filteredProducts = useMemo(() => {
    const term = deferredSearch.trim();
    return products.filter((product) => {
      if (categoryFilter !== "all" && product.category !== categoryFilter) return false;
      if (availabilityFilter === "active" && product.disponivel === false) return false;
      if (availabilityFilter === "paused" && product.disponivel !== false) return false;
      if (reviewFilter === "photo" && Boolean(product.image?.trim())) return false;
      if (reviewFilter === "description" && Boolean(product.description?.trim())) return false;
      if (reviewFilter === "bundle" && !productsWithBundleIssues.has(product.id)) return false;
      if (reviewFilter === "commercial" && !commercialIssueIds.has(product.id)) return false;
      if ((reviewFilter === "ingredients" || reviewFilter === "confirm" || reviewFilter === "removals") && !productGaps(product).includes(reviewFilter)) return false;
      if (!term) return true;
      return catalogProductMatchesSearch(product, term);
    }).sort((a, b) => {
      if (listSort === "name") return a.name.localeCompare(b.name, "pt-BR");
      if (listSort === "priceAsc" || listSort === "priceDesc") {
        const aPrice = Number.isFinite(a.price) ? a.price : Number.MAX_SAFE_INTEGER;
        const bPrice = Number.isFinite(b.price) ? b.price : Number.MAX_SAFE_INTEGER;
        return (listSort === "priceAsc" ? aPrice - bPrice : bPrice - aPrice) || a.name.localeCompare(b.name, "pt-BR");
      }
      if (availabilityFilter === "all" && (a.disponivel === false) !== (b.disponivel === false)) return a.disponivel === false ? 1 : -1;
      return (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER);
    });
  }, [products, deferredSearch, categoryFilter, availabilityFilter, reviewFilter, listSort, productsWithBundleIssues, commercialIssueIds]);
  const groupedProducts = useMemo(() => {
    const order = new Map(categories.map((category, index) => [category.id, index]));
    const groups = new Map<string, Product[]>();
    for (const product of filteredProducts) {
      const list = groups.get(product.category) ?? [];
      list.push(product);
      groups.set(product.category, list);
    }
    const categoryLabels = new Map(categories.map((category) => [category.id, category.label]));
    return [...groups.entries()]
      .sort(([a], [b]) => (order.get(a) ?? 9999) - (order.get(b) ?? 9999) || a.localeCompare(b, "pt-BR"))
      .map(([categoryId, items]) => ({ categoryId, label: categoryLabels.get(categoryId) ?? categoryId, items }));
  }, [filteredProducts, categories]);
  const activeProducts = products.filter((product) => product.disponivel !== false).length;
  const pausedProducts = products.length - activeProducts;
  const missingPhotos = products.filter((product) => !product.image?.trim()).length;
  const missingDescriptions = products.filter((product) => !product.description?.trim()).length;
  const missingIngredientCount = products.filter((product) => productGaps(product).includes("ingredients")).length;
  const toConfirmCount = products.filter((product) => productGaps(product).includes("confirm")).length;
  const missingRemovalCount = products.filter((product) => productGaps(product).includes("removals")).length;
  const activeAddons = allAddons.filter((addon) => addon.disponivel !== false).length;
  const filteredAddons = useMemo(() => {
    const term = deferredAddonSearch.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    return allAddons.filter((addon) => {
      if (addonFilter === "active" && addon.disponivel === false) return false;
      if (addonFilter === "paused" && addon.disponivel !== false) return false;
      if (!term) return true;
      const haystack = `${addon.name} ${addon.id}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      return haystack.includes(term);
    }).sort((a,b) => {
      if (addonSort === "name") return a.name.localeCompare(b.name, "pt-BR");
      if (addonSort === "priceAsc") return a.price - b.price || a.name.localeCompare(b.name, "pt-BR");
      if (addonSort === "priceDesc") return b.price - a.price || a.name.localeCompare(b.name, "pt-BR");
      return (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER);
    });
  }, [allAddons, deferredAddonSearch, addonFilter, addonSort]);
  const jumpToCatalog = (target: CatalogView, mode: "all" | "paused" | "active" = "all") => {
    setView(target);
    setSearch("");
    setCategoryFilter("all");
    setReviewFilter("all");
    setAvailabilityFilter(mode === "paused" ? "paused" : mode === "active" ? "active" : "all");
    setOpenAllGroups(mode === "paused");
    window.requestAnimationFrame(() => document.getElementById("dfl-r89-catalog-workspace")?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };
  const categoryOptions = categories.map((category) => ({ value: category.id, label: `${category.label}${category.active ? "" : " (oculta)"}` }));
  const categoryLabel = (id: string) => categories.find((category) => category.id === id)?.label ?? id;
  const productsInCategory = (id: string) => products.filter((product) => product.category === id);

  return { ...m, bundleAudit, productsWithBundleIssues, commercialAudit, commercialIssueIds, commercialOfferCount, activeFilterCount, filteredProducts, groupedProducts, activeProducts, pausedProducts, missingPhotos, missingDescriptions, missingIngredientCount, toConfirmCount, missingRemovalCount, activeAddons, filteredAddons, jumpToCatalog, categoryOptions, productsInCategory };
}
