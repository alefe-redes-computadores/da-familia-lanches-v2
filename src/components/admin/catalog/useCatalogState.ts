"use client";

/** Dados do catálogo e estado de tela do Cardápio. */
import { useState, useCallback, useEffect, useRef, useDeferredValue } from "react";
import { useAdminConfirm } from "@/components/admin/ui/AdminExperienceProvider";
import { auth } from "@/lib/firebase";
import { type ProductCategory } from "@/data/products";
import { useCatalog } from "@/hooks/useCatalog";
import { useCatalogCategories } from "@/hooks/useCatalogCategories";
import { type PauseNote } from "@/lib/pauseNote";
import { haptic } from "@/lib/haptics";
import { ProductDraft, AddonDraft, ProductEditorStep, CatalogView } from "@/components/admin/catalog/catalogShared";

export function useCatalogState() {
  const { products, addons, allAddons, source, remoteProducts, remoteAddons, loading, error:catalogError, refreshing:catalogRefreshing } = useCatalog();
  const { categories, remoteCategories, loading: categoriesLoading } = useCatalogCategories();
  const [productDraft, setProductDraft] = useState<ProductDraft | null>(null);
  const [comboLabId, setComboLabId] = useState<string | null>(null);
  const [productMode, setProductMode] = useState<"create" | "edit" | null>(null);
  const [addonDraft, setAddonDraft] = useState<AddonDraft | null>(null);
  const [pauseNotes, setPauseNotes] = useState<Record<string, PauseNote>>({});
  const [offerNotes, setOfferNotes] = useState<Record<string, string>>({});
  const pauseRequest = useCallback(async (init?: RequestInit) => {
    const user = auth.currentUser;
    if (!user) return null;
    const response = await fetch("/api/admin/pause-notes", { ...init, headers: { Authorization: `Bearer ${await user.getIdToken()}`, "Content-Type": "application/json" } });
    return response.ok ? response.json() : null;
  }, []);
  useEffect(() => { void pauseRequest().then((data) => { if (data?.notes) setPauseNotes(data.notes); if (data?.offers) setOfferNotes(data.offers); }).catch(() => {}); }, [pauseRequest]);
  useEffect(() => {
    const stale = products.find((product) => product.disponivel && pauseNotes[product.id]);
    if (!stale) return;
    setPauseNotes((all) => { const next = { ...all }; delete next[stale.id]; return next; });
    void pauseRequest({ method: "PUT", body: JSON.stringify({ id: stale.id }) }).catch(() => {});
  }, [products, pauseNotes, pauseRequest]);
  const [addonMode, setAddonMode] = useState<"create" | "edit" | null>(null);
  const [busy, setBusy] = useState("");
  const [imageUploading, setImageUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [advancedProduct, setAdvancedProduct] = useState(false);
  const [showAddonChoices, setShowAddonChoices] = useState(false);
  const [productStep, setProductStep] = useState<ProductEditorStep>("essencial");
  const saveProductBusy = useRef(false);
  const productPhotoInputRef = useRef<HTMLInputElement>(null);
  const productBaseline = useRef("");
  const addonBaseline = useRef("");
 // DFL-R91-GESTAO-COMERCIAL
  const confirmProductClose = useAdminConfirm();
  const confirmOffer = useAdminConfirm();
  useEffect(() => {
    if (!message) return;
    haptic(/falha|erro|inválid|não foi|obrigatóri|informe|precisa|não pode/i.test(message) ? "error" : "success");
    const timer = window.setTimeout(() => setMessage(""), 4800);
    return () => window.clearTimeout(timer);
  }, [message]);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [pauseReview, setPauseReview] = useState<Array<{id:string;name:string}>>([]);
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem("dfl:catalog-pause-review");
      if (!raw) return;
      window.sessionStorage.removeItem("dfl:catalog-pause-review");
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      const entries = parsed.filter((item): item is {id:string;name:string} =>
        !!item && typeof item === "object" && typeof item.id === "string" && typeof item.name === "string"
      ).slice(0, 30);
      setPauseReview(entries);
      setView("produtos");
      setCategoryFilter("all");
      setAvailabilityFilter("all");
    } catch { /* Dados locais opcionais não podem bloquear o catálogo. */ }
  }, []);
  const [categoryFilter, setCategoryFilter] = useState<"all" | ProductCategory>("all");
  const [availabilityFilter, setAvailabilityFilter] = useState<"all" | "active" | "paused">("all");
  // DFL-R91-GESTAO-COMERCIAL: ferramentas de listagem de adicionais, sem consultas extras.
  const [addonSearch, setAddonSearch] = useState("");
  const deferredAddonSearch = useDeferredValue(addonSearch);
  const [addonFilter, setAddonFilter] = useState<"all" | "active" | "paused">("all");
  const [addonSort, setAddonSort] = useState<"manual" | "name" | "priceAsc" | "priceDesc">("manual");
  // DFL-R89-ADMIN-MACRO: filtros de auditoria e ordenacao 100% locais.
  const [reviewFilter, setReviewFilter] = useState<"all" | "photo" | "description" | "bundle" | "commercial" | "ingredients" | "confirm" | "removals">("all");
  const [listSort, setListSort] = useState<"manual" | "name" | "priceAsc" | "priceDesc">("manual");
  const [openAllGroups, setOpenAllGroups] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [rowMenuId, setRowMenuId] = useState<string | null>(null);
  const [categoryDraft, setCategoryDraft] = useState<{ id: string; label: string; mode: "create" | "edit" } | null>(null);
  const [categoryDeleteConfirm, setCategoryDeleteConfirm] = useState<string | null>(null);
  const [view, setView] = useState<CatalogView>("produtos");
  const [standardizePreview, setStandardizePreview] = useState<Array<{ id: string; name: string; data: Record<string, unknown>; changes: string[] }> | null>(null);
  const [catalogBackupId, setCatalogBackupId] = useState("");
  const [restoreConfirm, setRestoreConfirm] = useState(false);

  return { products, addons, allAddons, source, loading, catalogError, catalogRefreshing, categories, categoriesLoading, offerNotes, setOfferNotes, productDraft, setProductDraft, comboLabId, setComboLabId, productMode, setProductMode, addonDraft, setAddonDraft, pauseNotes, setPauseNotes, pauseRequest, addonMode, setAddonMode, busy, setBusy, imageUploading, setImageUploading, message, setMessage, advancedProduct, setAdvancedProduct, showAddonChoices, setShowAddonChoices, productStep, setProductStep, saveProductBusy, productPhotoInputRef, productBaseline, addonBaseline, confirmProductClose, confirmOffer, search, setSearch, deferredSearch, pauseReview, setPauseReview, categoryFilter, setCategoryFilter, availabilityFilter, setAvailabilityFilter, addonSearch, setAddonSearch, deferredAddonSearch, addonFilter, setAddonFilter, addonSort, setAddonSort, reviewFilter, setReviewFilter, listSort, setListSort, openAllGroups, setOpenAllGroups, filtersOpen, setFiltersOpen, rowMenuId, setRowMenuId, categoryDraft, setCategoryDraft, categoryDeleteConfirm, setCategoryDeleteConfirm, view, setView, standardizePreview, setStandardizePreview, catalogBackupId, setCatalogBackupId, restoreConfirm, setRestoreConfirm };
}
