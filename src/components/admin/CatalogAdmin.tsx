"use client";

import { plural } from "@/lib/plural";
import { useDialogKeys } from "@/hooks/useDialogKeys";
import { flagFieldSoon } from "@/lib/fieldFeedback";
import { AdminNumberField } from "@/components/admin/ui/AdminNumberField";
import { takeAdminFocus } from "@/lib/adminFocus";
import { DflNotice } from "@/components/ui/DflNotice";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { catalogProductMatchesSearch } from "@/lib/catalogAdminSearch";
import { auditCatalogBundles } from "@/lib/catalogIntegrityAudit"; // DFL-R90-COMBO-AUDIT
import { auditCommercialCatalog, countValidPromotions } from "@/lib/catalogCommercialAudit"; // DFL-R91-GESTAO-COMERCIAL
import { ArrowUp, ArrowDown, Plus, Search, ChevronDown, X, Pencil, Pause, Play, SlidersHorizontal, EllipsisVertical, Wrench, Copy, Star, LayoutGrid } from "lucide-react";
import { useAdminConfirm } from "@/components/admin/ui/AdminExperienceProvider";
import { CatalogImage } from "@/components/ui/CatalogImage";
import { CatalogThumb } from "@/components/ui/CatalogThumb";
import { auth } from "@/lib/firebase";
import { prepareCatalogImage, prepareCatalogThumb } from "@/lib/catalogImageClient";
import { mutateCatalog } from "@/lib/adminCatalogClient";
import { type Product, type ProductCategory } from "@/data/products";
import { type Addon } from "@/data/addons";
import { useCatalog } from "@/hooks/useCatalog";
import { useCatalogCategories } from "@/hooks/useCatalogCategories";
import { CATALOG_ADDONS_COLLECTION, CATALOG_PRODUCTS_COLLECTION } from "@/lib/catalog";
import { CATALOG_CATEGORIES_COLLECTION, type CatalogCategory } from "@/lib/catalogCategories";
import { addonPriceNeighbors } from "@/lib/addonNeighbors";
import { pauseNoteLine, type PauseNote } from "@/lib/pauseNote";
import { AdminSwitch } from "@/components/admin/ui/AdminSwitch";
import { AdminDateField } from "@/components/admin/ui/AdminDateField";
import styles from "./CatalogAdmin.module.css";
import { AdminChoiceSelect as ChoicePicker } from "./ui/AdminChoiceSelect";
import { ComboComponentsEditor } from "./ComboComponentsEditor";
import { CatalogOrganizerAdmin } from "./CatalogOrganizerAdmin";
import { CatalogQualityPanel } from "./CatalogQualityPanel";
import { OfferConference } from "./OfferConference";
import { checkOffer } from "@/lib/offerCheck";
import { CatalogConversionPulse } from "./CatalogConversionPulse";
import { CatalogBulkOperations } from "./CatalogBulkOperations";
import { CatalogThumbBackfill } from "./CatalogThumbBackfill";
import { CatalogLaunchCenter } from "./CatalogLaunchCenter";
import { productPublicSection, productPublicSlug } from "@/lib/productRoutes";
import { displayComposition, validateBundleItems } from "@/lib/catalogComposition";
import { addonPolicy, addonPolicyHint } from "@/lib/catalogAddonPolicy";
import { productGroupConfiguration, type AddonChoiceGroup } from "@/lib/catalogModifierGroups";
import { AddonGroupsEditor } from "./AddonGroupsEditor";
import { CatalogRemovalOptions } from "./CatalogRemovalOptions";
import { CatalogCompletenessPanel } from "./CatalogCompletenessPanel";
import { productGaps } from "@/lib/catalogCompleteness";
import { ComboUnitPremiumLabAdmin } from "./ComboUnitPremiumLabAdmin";
import {parseCatalogRemovableIngredients,type CatalogRemovableIngredient} from "@/lib/catalogRemovableIngredients";
import { haptic } from "@/lib/haptics";


type ProductDraft = {
  pauseReason?: string;
  pauseReturn?: string;
  id: string;
  name: string;
  description: string;
  price: string;
  oldPrice: string;
  image: string;
  thumbImage: string;
  category: ProductCategory;
  disponivel: boolean;
  isSuggestion: boolean;
  showInOffers: boolean;
  sortOrder: string;
  addonIds?: string[];
  minAddonSelections: string;
  maxAddonSelections: string;
  addonGroups: AddonChoiceGroup[];
  detailsTitle: string;
  detailsItems: string;
  removableIngredients: CatalogRemovableIngredient[];
  ingredientsComplete: boolean;
  noRemovalsAllowed: boolean;
  includedExtras: string;
  bundleItems: Array<{ productId: string; quantity: number; note: string }>;
  publicSlug: string;
  publicSection: string;
  upsellProductId: string;
  upsellUnitPrice: string;
};

type AddonDraft = {
  id: string;
  name: string;
  price: string;
  disponivel: boolean;
  sortOrder: string;
};

type CatalogView = "produtos" | "categorias" | "adicionais" | "ordem";
type ProductEditorStep = "essencial" | "conteudo" | "venda" | "opcoes";

function slugify(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
}
function nextId(name: string, used: Set<string>) {
  const base = slugify(name) || "produto";
  if (!used.has(base)) return base;
  let index = 2;
  while (used.has(`${base}-${index}`)) index += 1;
  return `${base}-${index}`;
}

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function parseMoneyInput(value: string) {
  const cleaned = value.replace(/[^\d,.-]/g, "").trim();
  if (!cleaned) return null;
  const normalized = cleaned.includes(",") ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned;
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}
function moneyDraft(value: string) {
  const number = parseMoneyInput(value);
  return number == null ? "" : number.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function moneyTyping(value: string) {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  return (Number(digits) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function promoMetrics(priceText: string, oldPriceText: string) {
  const price = parseMoneyInput(priceText);
  const oldPrice = parseMoneyInput(oldPriceText);
  if (price == null || oldPrice == null || oldPrice <= price || oldPrice <= 0) return null;
  const saving = oldPrice - price;
  return { price, oldPrice, saving, percent: Math.round((saving / oldPrice) * 100) };
}

const draftFromProduct = (product: Product): ProductDraft => ({
  id: product.id,
  name: product.name,
  description: product.description,
  price: moneyDraft(String(product.price)),
  oldPrice: product.oldPrice == null ? "" : moneyDraft(String(product.oldPrice)),
  image: product.image,
  thumbImage: product.thumbImage ?? "",
  category: product.category,
  disponivel: product.disponivel,
  isSuggestion: Boolean(product.isSuggestion),
  showInOffers: product.promoPlacement === "home_showcase" || (product.promoPlacement == null && Boolean(product.isSuggestion) && typeof product.oldPrice === "number" && product.oldPrice > product.price),
  sortOrder: product.sortOrder == null ? "" : String(product.sortOrder),
  addonIds: product.addonIds,
  minAddonSelections: String(product.minAddonSelections ?? 0),
  maxAddonSelections: String(product.maxAddonSelections ?? 20),
  addonGroups: product.addonGroups ?? [],
  detailsTitle: product.detailsTitle ?? "",
  detailsItems: product.detailsItems?.join("\n") ?? "",
  removableIngredients: product.removableIngredients ?? [],
  ingredientsComplete: product.ingredientsComplete === true,
  noRemovalsAllowed: product.noRemovalsAllowed === true,
  includedExtras: product.includedExtras ?? "",
  bundleItems: (product.bundleItems ?? []).map((item) => ({ productId: item.productId, quantity: item.quantity, note: item.note ?? "" })),
  publicSlug: product.publicSlug ?? productPublicSlug(product),
  publicSection: product.publicSection ?? productPublicSection(product),
  upsellProductId: product.upsellProductId ?? "",
  upsellUnitPrice: product.upsellUnitPrice == null ? "" : String(product.upsellUnitPrice),
});

const draftFromAddon = (addon: Addon): AddonDraft => ({
  id: addon.id,
  name: addon.name,
  price: String(addon.price),
  disponivel: addon.disponivel !== false,
  sortOrder: addon.sortOrder == null ? "" : String(addon.sortOrder),
});

function ToolFold({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return <details className={styles.toolFold}>
    <summary><span><strong>{title}</strong>{hint && <small>{hint}</small>}</span><ChevronDown size={18} aria-hidden="true" /></summary>
    <div className={styles.toolFoldBody}>{children}</div>
  </details>;
}

export function CatalogAdmin() {
  const { products, addons, allAddons, source, remoteProducts, remoteAddons, loading, error:catalogError, refreshing:catalogRefreshing } = useCatalog();
  const { categories, remoteCategories, loading: categoriesLoading } = useCatalogCategories();
  const [productDraft, setProductDraft] = useState<ProductDraft | null>(null);
  const [comboLabId, setComboLabId] = useState<string | null>(null);
  const [productMode, setProductMode] = useState<"create" | "edit" | null>(null);
  const [addonDraft, setAddonDraft] = useState<AddonDraft | null>(null);
  const [pauseNotes, setPauseNotes] = useState<Record<string, PauseNote>>({});
  const pauseRequest = useCallback(async (init?: RequestInit) => {
    const user = auth.currentUser;
    if (!user) return null;
    const response = await fetch("/api/admin/pause-notes", { ...init, headers: { Authorization: `Bearer ${await user.getIdToken()}`, "Content-Type": "application/json" } });
    return response.ok ? response.json() : null;
  }, []);
  useEffect(() => { void pauseRequest().then((data) => { if (data?.notes) setPauseNotes(data.notes); }).catch(() => {}); }, [pauseRequest]);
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
  const addonBaseline = useRef(""); // DFL-R91-GESTAO-COMERCIAL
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

  const ingredientItems = (product: Product) => {
    if (product.detailsItems?.length) return product.detailsItems.map((item) => item.trim()).filter(Boolean);
    if (["bebidas", "promocoes", "combos"].includes(product.category)) return [];
    return product.description.replace(/\.\s*Acompanha.*$/i, "").replace(/^Com Purê!\s*/i, "")
      .split(/,\s*|\s+e\s+(?=[^,]+$)/i).map((item) => item.trim().replace(/\.$/, "")).filter(Boolean);
  };
  const defaultExtras = (product: Product) => {
    if (product.includedExtras?.trim()) return product.includedExtras.trim();
    const explicit = product.description.match(/\bAcompanha\s+(.+?)[.]?$/i)?.[1]?.trim();
    return explicit ? explicit.replace(/[.]$/, "") : "";
  };
  const comboBundleFromDetails = (product: Product) => product.bundleItems ?? [];
  const buildStandardizationPreview = () => products.map((product) => {
    const isCombo=product.category==="combos"||product.category==="promocoes"||product.id.startsWith("combo-");
    const detailsItems=isCombo?(product.detailsItems?.map(x=>x.trim()).filter(Boolean)??[]):ingredientItems(product);
    const bundleItems=isCombo?comboBundleFromDetails(product):(product.bundleItems??[]);
    const base=bundleItems.length===1?products.find(c=>c.id===bundleItems[0].productId):undefined;
    const data:Record<string,unknown>={id:product.id,name:product.name.trim(),description:product.description.trim(),price:product.price,oldPrice:product.oldPrice??null,image:product.image,category:product.category,disponivel:product.disponivel,isSuggestion:Boolean(product.isSuggestion),promoPlacement:product.promoPlacement??"none",sortOrder:product.sortOrder??null,minAddonSelections:product.minAddonSelections??0,maxAddonSelections:product.maxAddonSelections??20,addonGroups:product.addonGroups??null,addonIds:product.category==="bebidas"?[]:(product.addonIds??null),detailsTitle:isCombo?`O que vem no ${product.name}?`:(product.category==="bebidas"?null:`O que vem no ${product.name}?`),detailsItems,includedExtras:defaultExtras(product)||null,bundleItems:bundleItems.length?bundleItems:null,publicSlug:product.publicSlug??null,publicSection:product.publicSection??null,upsellProductId:product.upsellProductId??(isCombo&&base?.disponivel!==false?base?.id??null:null),upsellUnitPrice:product.upsellUnitPrice??null};
    const changes:string[]=[];
    if(!product.detailsTitle&&data.detailsTitle)changes.push("título dos detalhes");
    if(!(product.detailsItems?.length)&&detailsItems.length)changes.push("ingredientes");
    if(!product.includedExtras&&data.includedExtras)changes.push("acompanhamentos");
    if(!(product.bundleItems?.length)&&bundleItems.length)changes.push("composição vinculada");
    if(!product.upsellProductId&&data.upsellProductId)changes.push("lanche do Turbine");
    return {id:product.id,name:product.name,data,changes};
  }).filter(item=>item.changes.length);
  const previewStandardization=()=>{const preview=buildStandardizationPreview();setStandardizePreview(preview);setMessage(preview.length?`${plural(preview.length, "produto pode ser padronizado", "produtos podem ser padronizados")}. Revise a prévia antes de aplicar.`:"O catálogo já está no padrão.");};
  const applyStandardization=async()=>{if(!standardizePreview?.length)return;setBusy("standardize");try{const result=await mutateCatalog({action:"standardizeProducts",items:standardizePreview.map(({id,data})=>({id,data}))});const backupId=typeof result?.backupId==="string"?result.backupId:"";setCatalogBackupId(backupId);setStandardizePreview(null);setMessage(backupId?`Catálogo padronizado. Backup de segurança: ${backupId}.`:"Catálogo padronizado com backup de segurança.");}catch(error){console.error(error);setMessage(error instanceof Error?error.message:"Não foi possível padronizar o catálogo.");}finally{setBusy("");}};
  const restoreCatalogBackup=async()=>{if(!catalogBackupId||!restoreConfirm)return;setBusy("restore-backup");try{const result=await mutateCatalog({action:"restoreCatalogBackup",backupId:catalogBackupId});setRestoreConfirm(false);setMessage(`Backup ${catalogBackupId} restaurado${typeof result?.restoredCount==="number"?` em ${result.restoredCount} ${result.restoredCount===1?"produto":"produtos"}`:``}.${result?.keptCount?` ${result.keptCount} ${result.keptCount===1?"produto foi editado depois e ficou como está":"produtos foram editados depois e ficaram como estão"}.`:""}`);}catch(error){console.error(error);setMessage(error instanceof Error?error.message:"Não foi possível restaurar o backup.");}finally{setBusy("");}};

  const openCreateProduct = () => {
    setProductMode("create");
    setAdvancedProduct(false);
    setShowAddonChoices(false);
    setProductStep("essencial");
    const draft: ProductDraft = { id: "", name: "", description: "", price: "", oldPrice: "", image: "", thumbImage: "", category: categories.find((category) => category.active)?.id ?? "tradicionais", disponivel: true, isSuggestion: false, showInOffers: false, sortOrder: "", addonIds: undefined, minAddonSelections: "0", maxAddonSelections: "20", addonGroups: [], detailsTitle: "", detailsItems: "", removableIngredients: [], ingredientsComplete: false, noRemovalsAllowed: false, includedExtras: "", bundleItems: [], publicSlug: "", publicSection: "", upsellProductId: "", upsellUnitPrice: "" };
    productBaseline.current = JSON.stringify(draft);
    setProductDraft(draft);
    setMessage("");
  };

  // DFL-R89-ADMIN-MACRO: usa apenas texto, categoria e regras de adicionais como ponto de partida.
  // Nao replica identificador, foto, preco, promocao ou vinculos de combo.
  const openSimilarProduct = (product: Product) => {
    const base = draftFromProduct(product);
    const draft: ProductDraft = {
      ...base, id: "", name: "", price: "", oldPrice: "", image: "", thumbImage: "", sortOrder: "",
      disponivel: false, isSuggestion: false, showInOffers: false,
      bundleItems: [], detailsTitle: "", removableIngredients: [], ingredientsComplete: false, noRemovalsAllowed: false, publicSlug: "", publicSection: "",
      upsellProductId: "", upsellUnitPrice: "",
    };
    setProductMode("create");
    setAdvancedProduct(false);
    setShowAddonChoices(false);
    setProductStep("essencial");
    productBaseline.current = JSON.stringify(draft);
    setProductDraft(draft);
    setMessage("");
  };

  const openEditProduct = (product: Product) => {
    setProductMode("edit");
    setAdvancedProduct(false);
    setShowAddonChoices(false);
    setProductStep("essencial");
    const note = pauseNotes[product.id];
    const draft = { ...draftFromProduct(product), pauseReason: product.disponivel ? "" : note?.reason ?? "", pauseReturn: product.disponivel ? "" : note?.returnOn ?? "" };
    productBaseline.current = JSON.stringify(draft);
    setProductDraft(draft);
    setMessage("");
  };

  // Chegada pelo Bão Gestor: abre o produto pedido já na etapa dos ingredientes.
  useEffect(() => {
    if (!products.length) return;
    const wanted = takeAdminFocus("productId");
    const product = wanted ? products.find((item) => item.id === wanted) : null;
    if (product) { openEditProduct(product); setProductStep("conteudo"); }
  }, [products]);

  const closeProductEditor = async () => {
    if (busy.startsWith("product-") || imageUploading) return;
    if (productDraft && JSON.stringify(productDraft) !== productBaseline.current) {
      const approved = await confirmProductClose({
        title: "Descartar alterações do produto?",
        message: "Existem alterações ainda não salvas. Ao sair, os campos editados serão perdidos. Fotos já enviadas permanecem no armazenamento.",
        tone: "warning",
        confirmLabel: "Descartar alterações",
        cancelLabel: "Continuar editando",
      });
      if (!approved) return;
    }
    setProductDraft(null);
    setProductMode(null);
    productBaseline.current = "";
  };

  const uploadProductImage = async (file: File) => {
    if (!productDraft || imageUploading) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setMessage("Use uma imagem JPG, PNG ou WebP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMessage("A imagem precisa ter no máximo 5 MB.");
      return;
    }

    setImageUploading(true);
    setMessage("");
    try {
      await auth.authStateReady();
      const user = auth.currentUser;
      if (!user) throw new Error("ADMIN_AUTH_REQUIRED");
      const token = await user.getIdToken();
      const prepared = await prepareCatalogImage(file);
      const form = new FormData();
      form.set("file", prepared);
      form.set("productId", productDraft.id || slugify(productDraft.name) || "produto");
      form.set("mediaCategory",productDraft.bundleItems.length?"combos":productDraft.category);
      const response = await fetch("/api/admin/catalog-image", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const payload = await response.json().catch(() => null) as { ok?: boolean; path?: string; error?: string; redundancy?: string } | null;
      if (!response.ok || !payload?.ok || !payload.path) {
        if (payload?.error === "GITHUB_UPLOAD_NOT_CONFIGURED") {
          setMessage("Upload automático ainda não configurado no servidor. O campo de caminho continua disponível.");
          return;
        }
        throw new Error(payload?.error || "IMAGE_UPLOAD_FAILED");
      }
      // Miniatura opcional: se falhar, a foto principal segue valida e os cards usam a foto grande.
      let thumbPath = "";
      try {
        const thumbForm = new FormData();
        thumbForm.set("file", await prepareCatalogThumb(file));
        thumbForm.set("productId", productDraft.id || slugify(productDraft.name) || "produto");
        thumbForm.set("mediaCategory", productDraft.bundleItems.length ? "combos" : productDraft.category);
        thumbForm.set("variant", "thumb");
        const thumbResponse = await fetch("/api/admin/catalog-image", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: thumbForm });
        const thumbPayload = await thumbResponse.json().catch(() => null) as { ok?: boolean; path?: string } | null;
        if (thumbResponse.ok && thumbPayload?.ok && thumbPayload.path) thumbPath = thumbPayload.path;
      } catch (thumbError) { console.error(thumbError); }
      setProductDraft((current) => current ? { ...current, image: payload.path!, thumbImage: thumbPath } : current);
      setMessage((payload.redundancy==="verified"?"Imagem enviada com duas cópias verificadas.":"Imagem enviada pelo armazenamento existente; cópia R2 ainda não certificada.")+(thumbPath?" Miniatura criada.":" Miniatura não criada; os cards usarão a foto grande."));
    } catch (error) {
      console.error(error);
      setMessage("Não foi possível enviar a imagem. Você ainda pode informar o caminho manualmente.");
    } finally {
      setImageUploading(false);
    }
  };

  const saveProduct = async () => {
    if (!productDraft || !productMode || saveProductBusy.current || imageUploading) return;
    saveProductBusy.current = true;
    try {
      await persistProductDraft();
    } finally {
      saveProductBusy.current = false;
    }
  };

  const persistProductDraft = async () => {
    if (!productDraft || !productMode) return;
    const price = parseMoneyInput(productDraft.price);
    const oldPrice = productDraft.oldPrice.trim() ? parseMoneyInput(productDraft.oldPrice) : null;
    const sortOrder = productDraft.sortOrder.trim() ? Number(productDraft.sortOrder) : null;
    const upsellUnitPrice = productDraft.upsellUnitPrice.trim() ? parseMoneyInput(productDraft.upsellUnitPrice) : null;
    const policy = addonPolicy({minAddonSelections: Number(productDraft.minAddonSelections),maxAddonSelections: Number(productDraft.maxAddonSelections)});
    if (!policy.valid || !productDraft.minAddonSelections.trim() || !productDraft.maxAddonSelections.trim()) {
      setProductStep("venda");setShowAddonChoices(true);
      return setMessage("Revise os adicionais: mínimo e máximo devem ser números inteiros entre 0 e 20, com mínimo menor ou igual ao máximo.");
    }
    const groupPolicy=productGroupConfiguration({minAddonSelections:policy.min,maxAddonSelections:policy.max,addonGroups:productDraft.addonGroups});
    if(!groupPolicy.valid){setProductStep("venda");setShowAddonChoices(true);return setMessage(groupPolicy.reason);}
    const allowedSet=new Set(productDraft.addonIds===undefined?addons.map(a=>a.id):productDraft.addonIds);
    const invalidGroupOption=productDraft.addonGroups.some(group=>group.addonIds.some(id=>!allowedSet.has(id)||addons.find(a=>a.id===id)?.disponivel===false));
    if(invalidGroupOption){setProductStep("venda");setShowAddonChoices(true);return setMessage("Um grupo utiliza adicional não permitido, pausado ou não encontrado. Revise as opções.");}
    if (productDraft.category === "bebidas" && productDraft.addonGroups.length){setProductStep("venda");return setMessage("Bebidas não aceitam grupos de adicionais neste catálogo.");}
    if (productDraft.category === "bebidas" && policy.min > 0) {
      setProductStep("venda"); return setMessage("Bebidas não têm adicionais neste catálogo. Use mínimo zero.");
    }
    const selectableCount = productDraft.category === "bebidas" ? 0 : (productDraft.addonIds === undefined ? addons.length : addons.filter(item => productDraft.addonIds?.includes(item.id)).length);
    if (policy.min > selectableCount) {setProductStep("venda");setShowAddonChoices(true);return setMessage(`Você exige ${policy.min} adicionais, mas só há ${selectableCount} opções permitidas.`);}
    if (productDraft.upsellProductId && (products.find(p=>p.id===productDraft.upsellProductId)?.minAddonSelections ?? 0)>0) {
      setProductStep("opcoes");return setMessage("O produto Turbine exige personalização e não pode ser adicionado automaticamente.");
    }

    if (!productDraft.name.trim()) { setProductStep("essencial"); flagFieldSoon('[data-field="product-name"]'); return setMessage("Informe o nome do produto."); }
    if (!productDraft.description.trim()) { setProductStep("essencial"); flagFieldSoon('[data-field="product-description"]'); return setMessage("Informe a descrição do produto."); }
    if (!productDraft.image.trim()) { setProductStep("essencial"); flagFieldSoon('[data-field="product-image"]'); return setMessage("Selecione a foto do produto."); }
    if (price === null || price < 0) { setProductStep("venda"); flagFieldSoon('[data-field="product-price"]'); return setMessage("Informe um preço válido."); }
    if (oldPrice !== null && oldPrice < 0) { setProductStep("venda"); return setMessage("Preço anterior inválido."); }
    if (oldPrice !== null && oldPrice <= price) { setProductStep("venda"); return setMessage("Para criar promoção, o preço anterior precisa ser maior que o preço atual."); }
    if(productDraft.upsellProductId && (!products.some(p=>p.id===productDraft.upsellProductId)||productDraft.upsellProductId===productDraft.id)) return setMessage("Selecione um produto válido para o upsell.");
    if(productDraft.upsellProductId && (upsellUnitPrice===null||upsellUnitPrice<0)) { setAdvancedProduct(true); setProductStep("opcoes"); return setMessage("Informe o preço especial da oferta na etapa Opções, ou escolha “Sem oferta”."); }
    const bundleValidation = validateBundleItems(productDraft.bundleItems, new Set(products.map((item) => item.id)));
    if (!bundleValidation.valid) return setMessage(bundleValidation.errors[0] || "Revise a composição inclusa.");
    if (productDraft.bundleItems.some((item) => item.productId === productDraft.id)) return setMessage("O produto não pode incluir ele mesmo na composição.");
    let validatedRemovals:CatalogRemovableIngredient[]=[];
    try{validatedRemovals=parseCatalogRemovableIngredients(productDraft.removableIngredients,productDraft.detailsItems.split("\n").map(x=>x.trim()).filter(Boolean),productDraft.category,productDraft.bundleItems);}catch{setProductStep("conteudo");return setMessage("Ingredientes removíveis incompatíveis com o cadastro. Revise a seleção ou a composição.");}

    const duplicate = products.find((item) =>
      item.id !== productDraft.id && item.category === productDraft.category &&
      item.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("pt-BR") ===
      productDraft.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("pt-BR")
    );
    if (productMode === "create" && duplicate) {
      setProductStep("essencial");
      return setMessage(`Já existe um produto chamado ${duplicate.name} nesta categoria. Edite o existente para evitar duplicidade.`);
    }
    if (productDraft.disponivel && categories.find((item) => item.id === productDraft.category)?.active === false) {
      setProductStep("essencial");
      return setMessage("Esta categoria está oculta. Reative a categoria ou pause o produto antes de salvar.");
    }
    // Só pergunta quando ESTA edição cria a repetição (composição, preço ou disponibilidade mudou).
    const offer = checkOffer({ name: productDraft.name, detailsItems: productDraft.detailsItems.split("\n").map((x) => x.trim()).filter(Boolean), id: productMode === "edit" ? productDraft.id : "", price, oldPrice, disponivel: productDraft.disponivel, bundleItems: productDraft.bundleItems }, products);
    const before = productMode === "edit" ? products.find((item) => item.id === productDraft.id) : undefined;
    const offerChanged = !before || before.price !== price || before.disponivel === false || JSON.stringify((before.bundleItems ?? []).map((i) => [i.productId, i.quantity, i.note ?? ""])) !== JSON.stringify(productDraft.bundleItems.map((i) => [i.productId, i.quantity, i.note ?? ""]));
    if (offer.equivalents.length && offerChanged && !(await confirmOffer({ title: "Oferta repetida no cardápio", message: `${offer.equivalents.map((o) => o.name).join(", ")} tem a mesma composição. O cliente vai ver as duas.`, confirmLabel: "Salvar mesmo assim" }))) { setProductStep("venda"); return; }

    const usedIds = new Set(products.map((product) => product.id));
    const id = productMode === "edit" ? productDraft.id : nextId(productDraft.name, usedIds);

    setBusy(`product-${id}`);
    try {
      const payload: Record<string, unknown> = {
        id,
        name: productDraft.name.trim(),
        description: productDraft.description.trim(),
        price,
        oldPrice: oldPrice ?? null,
        image: productDraft.image.trim(),
        thumbImage: productDraft.thumbImage.trim() || null,
        category: productDraft.category,
        disponivel: productDraft.disponivel,
        isSuggestion: productDraft.isSuggestion,
        promoPlacement: productDraft.showInOffers ? "home_showcase" : "none",
        sortOrder: sortOrder !== null && Number.isFinite(sortOrder) ? sortOrder : null,
        minAddonSelections: policy.min,
        maxAddonSelections: policy.max,
        addonGroups: productDraft.addonGroups.length?productDraft.addonGroups:null,
        detailsTitle: productDraft.detailsTitle.trim() || null,
        detailsItems: productDraft.detailsItems.split("\n").map((item) => item.trim()).filter(Boolean),
        removableIngredients: validatedRemovals,
        ingredientsComplete: productDraft.ingredientsComplete && productDraft.detailsItems.trim().length > 0,
        noRemovalsAllowed: productDraft.noRemovalsAllowed && validatedRemovals.length === 0 && productDraft.detailsItems.trim().length > 0,
        includedExtras: productDraft.includedExtras.trim() || null,
        bundleItems: productDraft.bundleItems.length ? productDraft.bundleItems.map((item) => ({ productId: item.productId, quantity: Math.max(1, Math.trunc(item.quantity || 1)), ...(item.note.trim() ? { note: item.note.trim() } : {}) })) : null,
        publicSlug: slugify(productDraft.publicSlug) || null,
        publicSection: slugify(productDraft.publicSection) || null,
        upsellProductId: productDraft.upsellProductId || null,
        upsellUnitPrice: productDraft.upsellProductId && upsellUnitPrice !== null ? upsellUnitPrice : null,
        updatedAt: new Date().toISOString(),
      };

      if (productDraft.category === "bebidas") payload.addonIds = [];
      else payload.addonIds = productDraft.addonIds ?? null;

      await mutateCatalog({ action: "saveProduct", id, data: payload });
      let noteFailed = false;
      if (productMode === "edit" && !productDraft.disponivel) {
        const note = { reason: productDraft.pauseReason ?? "", returnOn: productDraft.pauseReturn ?? "" };
        const saved = await pauseRequest({ method: "PUT", body: JSON.stringify({ id, ...note }) }).catch(() => null);
        if (saved?.ok) setPauseNotes((all) => { const next = { ...all }; if (saved.note) next[id] = saved.note; else delete next[id]; return next; });
        else noteFailed = true;
      }
      productBaseline.current = "";
      setProductDraft(null);
      setProductMode(null);
      setMessage(noteFailed ? "Produto salvo, mas o motivo da pausa não foi guardado." : productMode === "create" ? `Produto criado com ID ${id}.` : "Produto atualizado.");
    } catch (error) {
      console.error(error);
      setMessage(error instanceof Error ? error.message : "Não foi possível salvar o produto.");
    } finally {
      setBusy("");
    }
  };

  const toggleProduct = async (product: Product) => {
    setBusy(`toggle-${product.id}`);
    try {
      await mutateCatalog({ action: "toggleProduct", id: product.id, data: {
        id: product.id, name: product.name, description: product.description, price: product.price,
        oldPrice: product.oldPrice ?? null, image: product.image, category: product.category,
        disponivel: !product.disponivel, isSuggestion: Boolean(product.isSuggestion), promoPlacement: product.promoPlacement ?? null,
        sortOrder: product.disponivel ? product.sortOrder ?? null :
           Math.max(0, ...products.filter(item => item.category === product.category && item.id !== product.id && item.disponivel !== false)
             .map(item => Number.isFinite(item.sortOrder) ? Number(item.sortOrder) : 0)) + 10,
         addonIds: product.addonIds ?? null,
         minAddonSelections: product.minAddonSelections ?? 0, maxAddonSelections: product.maxAddonSelections ?? 20,
         addonGroups: product.addonGroups ?? null,
        detailsTitle: product.detailsTitle ?? null, detailsItems: product.detailsItems ?? [],
        removableIngredients: product.removableIngredients ?? [],
        includedExtras: product.includedExtras ?? null, bundleItems: product.bundleItems ?? null,
        publicSlug: product.publicSlug ?? null, publicSection: product.publicSection ?? null,
        upsellProductId: product.upsellProductId ?? null, upsellUnitPrice: product.upsellUnitPrice ?? null,
        updatedAt: new Date().toISOString(),
      } });
      setMessage(product.disponivel ? "Produto pausado." : "Produto reativado.");
    } catch (error) {
      console.error(error);
      setMessage(error instanceof Error ? error.message : "Falha ao alterar a disponibilidade.");
    } finally {
      setBusy("");
    }
  };

  const saveCategory = async () => {
    if (!categoryDraft) return;
    const label = categoryDraft.label.trim();
    if (!label) { flagFieldSoon('[data-field="category-label"]'); return setMessage("Informe o nome da categoria."); }
    const id = categoryDraft.mode === "edit" ? categoryDraft.id : slugify(label);
    if (!id) return setMessage("Nome de categoria inválido.");
    if (categoryDraft.mode === "create" && categories.some((category) => category.id === id)) return setMessage("Já existe uma categoria com esse nome.");
    setBusy(`category-${id}`);
    try {
      const existing = categories.find((category) => category.id === id);
      await mutateCatalog({ action: "saveCategory", id, data: { id, label, active: existing?.active ?? true, sortOrder: existing?.sortOrder ?? (categories.length ? Math.max(...categories.map((category) => category.sortOrder)) + 10 : 0), updatedAt: new Date().toISOString() } });
      setCategoryDraft(null); setMessage(categoryDraft.mode === "create" ? "Categoria criada." : "Categoria atualizada.");
    } catch (error) { console.error(error); setMessage(error instanceof Error ? error.message : "Não foi possível salvar a categoria."); }
    finally { setBusy(""); }
  };

  const toggleCategory = async (category: CatalogCategory) => {
    setBusy(`category-toggle-${category.id}`);
    try { await mutateCatalog({ action: "toggleCategory", id: category.id, data: { ...category, active: !category.active } }); if (categoryFilter === category.id && category.active) setCategoryFilter("all"); setMessage(category.active ? "Categoria ocultada da vitrine." : "Categoria reativada."); }
    catch (error) { console.error(error); setMessage(error instanceof Error ? error.message : "Não foi possível alterar a categoria."); }
    finally { setBusy(""); }
  };

  const moveCategory = async (category: CatalogCategory, direction: -1 | 1) => {
    const ordered=[...categories].sort((a,b)=>a.sortOrder-b.sortOrder||a.label.localeCompare(b.label,"pt-BR")); const index=ordered.findIndex((item)=>item.id===category.id); const target=index+direction; if(index<0||target<0||target>=ordered.length)return;
    [ordered[index],ordered[target]]=[ordered[target],ordered[index]]; setBusy(`category-order-${category.id}`);
    try { await mutateCatalog({ action: "reorderCategories", items: ordered.map((item,pos)=>({id:item.id,sortOrder:pos*10})) }); setMessage("Ordem das categorias atualizada."); }
    catch(error){console.error(error);setMessage(error instanceof Error ? error.message : "Não foi possível reordenar as categorias.");} finally{setBusy("");}
  };

  const removeCategory = async (category: CatalogCategory) => {
    const count=productsInCategory(category.id).length; if(count>0){setCategoryDeleteConfirm(null);return setMessage(`Não dá para excluir "${category.label}": há ${plural(count, "produto", "produtos")} nela. Mova os produtos primeiro.`);} if(categoryDeleteConfirm!==category.id){setCategoryDeleteConfirm(category.id);return setMessage(`Toque novamente em excluir para confirmar "${category.label}".`);}
    setBusy(`category-delete-${category.id}`); try{await mutateCatalog({ action: "deleteCategory", id: category.id });setCategoryDeleteConfirm(null);setMessage("Categoria vazia excluída.");}catch(error){console.error(error);setMessage(error instanceof Error ? error.message : "Não foi possível excluir a categoria.");}finally{setBusy("");}
  };

  const openCreateAddon = () => {
    setAddonMode("create");
    const draft: AddonDraft = { id: "", name: "", price: "", disponivel: true, sortOrder: "" };
    addonBaseline.current = JSON.stringify(draft);
    setAddonDraft(draft);
    setMessage("");
  };

  const openEditAddon = (addon: Addon) => {
    setAddonMode("edit");
    const draft = draftFromAddon(addon);
    addonBaseline.current = JSON.stringify(draft);
    setAddonDraft(draft);
    setMessage("");
  };

  const closeAddonEditor = async () => {
    if (busy.startsWith("addon-")) return;
    if (addonDraft && JSON.stringify(addonDraft) !== addonBaseline.current) {
      const approved = await confirmProductClose({
        title: "Descartar alterações do adicional?",
        message: "Nome, preço e disponibilidade ainda não foram salvos.",
        tone: "warning", confirmLabel: "Descartar alterações", cancelLabel: "Continuar editando",
      });
      if (!approved) return;
    }
    addonBaseline.current = "";
    setAddonDraft(null);
    setAddonMode(null);
  };
  const categorySheetRef = useRef<HTMLElement>(null), productSheetRef = useRef<HTMLElement>(null), addonSheetRef = useRef<HTMLElement>(null);
  useDialogKeys(categorySheetRef, () => setCategoryDraft(null), Boolean(categoryDraft));
  useDialogKeys(productSheetRef, () => { void closeProductEditor(); }, Boolean(productDraft && productMode));
  useDialogKeys(addonSheetRef, () => { void closeAddonEditor(); }, Boolean(addonDraft && addonMode));

  const saveAddon = async () => {
    if (!addonDraft || !addonMode) return;
    const price = parseMoneyInput(addonDraft.price);
    const sortOrder = addonDraft.sortOrder.trim() ? Number(addonDraft.sortOrder) : null;
    if (!addonDraft.name.trim()) { flagFieldSoon('[data-field="addon-name"]'); return setMessage("Informe o nome do adicional."); }
    // DFL-R98-MACRO-FINAL: impedir duplicatas acidentais de adicionais antes da gravacao.
    const addonNameKey = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim().replace(/\s+/g, " ");
    if (allAddons.some((item) => item.id !== addonDraft.id && addonNameKey(item.name) === addonNameKey(addonDraft.name)))
      return setMessage("Já existe um adicional com esse nome. Edite o existente para evitar duplicidade.");
    if (price === null || price < 0) { flagFieldSoon('[data-field="addon-price"]'); return setMessage("Informe um preço válido para o adicional."); }

    const usedIds = new Set(allAddons.map((addon) => addon.id));
    const id = addonMode === "edit" ? addonDraft.id : nextId(addonDraft.name, usedIds);

    setBusy(`addon-${id}`);
    try {
      await mutateCatalog({ action: "toggleAddon", id: id, data: {
        id,
        name: addonDraft.name.trim(),
        price,
        disponivel: addonDraft.disponivel,
        sortOrder: sortOrder !== null && Number.isFinite(sortOrder) ? sortOrder : null,
        updatedAt: new Date().toISOString(),
      } });
      addonBaseline.current = "";
      setAddonDraft(null);
      setAddonMode(null);
      setMessage(addonMode === "create" ? `Adicional criado com ID ${id}.` : "Adicional atualizado.");
    } catch (error) {
      console.error(error);
      setMessage(error instanceof Error ? error.message : "Não foi possível salvar o adicional.");
    } finally {
      setBusy("");
    }
  };

  const toggleAddon = async (addon: Addon) => {
    setBusy(`addon-toggle-${addon.id}`);
    try {
      await mutateCatalog({ action: "toggleAddon", id: addon.id, data: {
        id: addon.id,
        name: addon.name,
        price: addon.price,
        disponivel: addon.disponivel === false,
        sortOrder: addon.sortOrder ?? null,
        updatedAt: new Date().toISOString(),
      } });
      setMessage(addon.disponivel === false ? "Adicional reativado." : "Adicional pausado.");
    } catch (error) {
      console.error(error);
      setMessage("Falha ao alterar o adicional.");
    } finally {
      setBusy("");
    }
  };

  if (loading || categoriesLoading) return <div className={styles.state}>Carregando catálogo...</div>;

  return <div className={styles.root}>
    <section className={styles.summary}>
      <div className={styles.summaryCopy}>
        {/* Categorias e adicionais já contam nas abas; aqui só o que está à venda e o que não está normal. */}
        <strong>{activeProducts} de {products.length} à venda</strong>
        {(catalogRefreshing || catalogError || source !== "hybrid") && <small>{catalogRefreshing ? "Atualizando…" : catalogError ? "Últimos dados disponíveis" : "Catálogo local"}</small>}
      </div>
      <div className={styles.summaryActions}>
        <button className={styles.mainAction} onClick={openCreateProduct}><Plus size={16}/>Produto</button>
      </div>
    </section>

    {message && <DflNotice surface="dark" tone={/falha|erro|inválid|não foi|obrigatóri|informe|precisa|não pode/i.test(message) ? "error" : "success"} onClose={() => setMessage("")}>{message}</DflNotice>}
    <div id="dfl-r89-catalog-workspace" className={styles.r89WorkspaceAnchor} />
    <nav className={styles.viewTabs} aria-label="Seções do cardápio">
      {([["produtos", "Produtos", products.length], ["categorias", "Categorias", categories.length], ["adicionais", "Adicionais", allAddons.length], ["ordem", "Ordem", null]] as Array<[CatalogView, string, number | null]>).map(([key, label, count]) => (
        <button key={key} type="button" data-active={view === key} onClick={() => setView(key)}><span>{label}</span>{count !== null && <b>{count}</b>}</button>
      ))}
    </nav>
    {view === "produtos" && <>
    <CatalogCompletenessPanel products={products}
      onFilter={(gap) => { setReviewFilter(gap); setFiltersOpen(true); setOpenAllGroups(true); setSearch(""); setCategoryFilter("all"); setAvailabilityFilter("all"); }}
      onApplied={(backupId, text) => { if (backupId) setCatalogBackupId(backupId); setMessage(text); }}
      onError={(text) => setMessage(text)} />
    <section className={styles.catalogTools}>
      <div className={styles.ad04Search}>
        <Search size={18} aria-hidden="true" />
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar produto" aria-label="Buscar produto no catálogo" autoComplete="off" />
        <button type="button" className={styles.ad04FilterButton} aria-expanded={filtersOpen || activeFilterCount > 0} aria-label={activeFilterCount > 0 ? `Filtros e ordem, ${activeFilterCount} ativos` : "Filtros e ordem"} onClick={() => setFiltersOpen((value) => !value)} data-active={activeFilterCount > 0}>
          <SlidersHorizontal size={18} aria-hidden="true" />{activeFilterCount > 0 && <b>{activeFilterCount}</b>}
        </button>
      </div>
      {(filtersOpen || activeFilterCount > 0) && <div className={styles.ad04FilterPanel}>
      <ChoicePicker label="Categoria" value={categoryFilter} onChange={setCategoryFilter} options={[
          { value: "all", label: "Todas" },
          ...categoryOptions,
        ]} />
        <ChoicePicker label="Estado" value={availabilityFilter} onChange={setAvailabilityFilter} options={[
          { value: "all", label: "Todos" },
          { value: "active", label: "Disponíveis" },
          { value: "paused", label: "Pausados" },
        ]} />
      </div>}
    </section>

    {(filtersOpen || activeFilterCount > 0) && <>
    <section className={styles.r89ReviewBar} aria-label="Revisão e ordenação de produtos">
      <div className={styles.r89ReviewTitle}><strong>Revisão rápida</strong><span>{filteredProducts.length === products.length ? `${products.length} produtos` : `${filteredProducts.length} de ${products.length} produtos`}</span>{(search || categoryFilter !== "all" || availabilityFilter !== "all" || reviewFilter !== "all") && <button type="button" className={styles.r89Clear} onClick={() => { setSearch(""); setCategoryFilter("all"); setAvailabilityFilter("all"); setReviewFilter("all"); }}>Limpar filtros</button>}</div>
      <div className={styles.r89ReviewChips} role="group" aria-label="Filtrar pendências do produto">
        <button type="button" data-active={reviewFilter === "all"} aria-pressed={reviewFilter === "all"} onClick={() => setReviewFilter("all")}>Todos</button>
        <button type="button" data-active={reviewFilter === "photo"} aria-pressed={reviewFilter === "photo"} onClick={() => { setReviewFilter("photo"); setOpenAllGroups(true); }}>Sem foto <b>{missingPhotos}</b></button>
        <button type="button" data-active={reviewFilter === "description"} aria-pressed={reviewFilter === "description"} onClick={() => { setReviewFilter("description"); setOpenAllGroups(true); }}>Sem descrição <b>{missingDescriptions}</b></button>
        <button type="button" data-active={reviewFilter === "bundle"} aria-pressed={reviewFilter === "bundle"} onClick={() => { setReviewFilter("bundle"); setOpenAllGroups(true); setSearch(""); setCategoryFilter("all"); setAvailabilityFilter("all"); }}>Combos a conferir <b>{productsWithBundleIssues.size}</b></button>
        <button type="button" data-active={reviewFilter === "commercial"} aria-pressed={reviewFilter === "commercial"} onClick={() => { setReviewFilter("commercial"); setOpenAllGroups(true); setSearch(""); setCategoryFilter("all"); setAvailabilityFilter("all"); }}>Revisão comercial <b>{commercialIssueIds.size}</b></button>
        <button type="button" data-active={reviewFilter === "ingredients"} aria-pressed={reviewFilter === "ingredients"} onClick={() => { setReviewFilter("ingredients"); setOpenAllGroups(true); setSearch(""); setCategoryFilter("all"); setAvailabilityFilter("all"); }}>Sem ingredientes <b>{missingIngredientCount}</b></button>
        <button type="button" data-active={reviewFilter === "confirm"} aria-pressed={reviewFilter === "confirm"} onClick={() => { setReviewFilter("confirm"); setOpenAllGroups(true); setSearch(""); setCategoryFilter("all"); setAvailabilityFilter("all"); }}>Lista a confirmar <b>{toConfirmCount}</b></button>
        <button type="button" data-active={reviewFilter === "removals"} aria-pressed={reviewFilter === "removals"} onClick={() => { setReviewFilter("removals"); setOpenAllGroups(true); setSearch(""); setCategoryFilter("all"); setAvailabilityFilter("all"); }}>Retirada a definir <b>{missingRemovalCount}</b></button>
      </div>
      <div className={styles.r89Sort}><ChoicePicker label="Ordenar" value={listSort} onChange={setListSort} options={[
        {value:"manual",label:"Ordem do cardápio"},{value:"name",label:"Nome (A–Z)"},
        {value:"priceAsc",label:"Menor preço"},{value:"priceDesc",label:"Maior preço"}
      ]}/></div>
      <button className={styles.r89Expand} type="button" onClick={() => setOpenAllGroups((value) => !value)} aria-pressed={openAllGroups}>{openAllGroups ? "Recolher tudo" : "Expandir tudo"}</button>
    </section>
    </>}

    {pauseReview.length > 0 && (
      <section className={styles.sectionBar} aria-label="Produtos para revisar após cancelamento">
        <div><span>Revisão após cancelamento</span><strong>{plural(pauseReview.length, "produto selecionado", "produtos selecionados")}</strong><small>Confira cada item abaixo. Nenhum produto foi pausado automaticamente.</small>
          <div style={{display:"flex",flexWrap:"wrap",gap:8,marginTop:8}}>{pauseReview.map(item => <button key={item.id} type="button" onClick={() => {setSearch(item.id);setCategoryFilter("all");setAvailabilityFilter("all");}}>{item.name}</button>)}</div>
        </div>
        <button type="button" onClick={() => {setPauseReview([]);setSearch("");}}>Concluir revisão</button>
      </section>
    )}
    {/* DFL-R94-MACRO-360 — orientacao contextual sem gravacao. */}
    {filteredProducts.length === 0 && <div className={styles.r94CatalogContext} role="status">
      <strong>{search.trim() ? "Busca no cardápio" : reviewFilter !== "all" ? "Revisão direcionada" : "Cardápio da loja"}</strong>
      <span>Nenhum produto neste resultado.</span>
      <button type="button" onClick={() => {setSearch("");setCategoryFilter("all");setAvailabilityFilter("all");setReviewFilter("all");}}>Mostrar todos</button>
    </div>}
    <div className={styles.productGroups}>
      {groupedProducts.map((group) => <details className={styles.productGroup} key={group.categoryId} open={Boolean(search || categoryFilter !== "all" || availabilityFilter !== "all" || reviewFilter !== "all" || openAllGroups)}>
        <summary><div><span>Categoria</span><strong>{group.label}</strong></div><b>{group.items.some(item=>item.disponivel===false)?`${group.items.filter(item=>item.disponivel!==false).length} de ${group.items.length} à venda`:`${group.items.length} produto${group.items.length===1?"":"s"}`}</b><ChevronDown size={16}/></summary>
        <ul className={styles.ad04List}>
          {group.items.map((product) => {
            const hasOld = typeof product.oldPrice === "number" && product.oldPrice > product.price;
            const menuOpen = rowMenuId === product.id;
            return <li className={styles.ad04Row} key={product.id} data-off={!product.disponivel}>
              <button type="button" className={styles.ad04Main} onClick={() => { setRowMenuId(null); openEditProduct(product); }} aria-label={`Editar ${product.name}`}>
                <span className={styles.ad04Thumb}><CatalogThumb product={product} alt="" sizes="68px" quality={72} /></span>
                <span className={styles.ad04Text}>
                  <strong>{product.name}</strong>
                  {Boolean(product.bundleItems?.length) && <span className={styles.ad04Inside}>{displayComposition(product, products).map((part) => `${part.quantity}× ${part.product?.name || part.label}${part.key.startsWith("name-") ? " (falta vincular)" : ""}`).join(" · ")}</span>}
                  <span className={styles.ad04Price}>{hasOld && <s aria-label="Preço anterior">{money(product.oldPrice as number)}</s>}<b>{money(product.price)}</b>{hasOld && <em>-{Math.round((((product.oldPrice as number) - product.price) / (product.oldPrice as number)) * 100)}%</em>}</span>
                  <span className={styles.ad04State} data-active={Boolean(product.disponivel)}>{product.disponivel ? "Disponível" : "Pausado"}</span>
                  {!product.disponivel && pauseNotes[product.id] && <span className={styles.pauseLine}>{pauseNoteLine(pauseNotes[product.id], new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }))}</span>}
                  {(product.isSuggestion || product.promoPlacement === "home_showcase") && <span className={styles.ad04Tags}>{product.isSuggestion && <i>Sugestão da casa</i>}{(product.promoPlacement === "home_showcase" || (product.promoPlacement == null && product.isSuggestion && hasOld)) && <i>Ofertas da Família</i>}</span>}
                </span>
              </button>
              <div className={styles.ad04MenuWrap}>
                <button type="button" className={styles.ad04MenuButton} aria-label={`Mais ações de ${product.name}`} aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setRowMenuId(menuOpen ? null : product.id)}><EllipsisVertical size={20} aria-hidden="true" /></button>
                {menuOpen && <>
                  <button type="button" className={styles.ad04MenuBackdrop} aria-label="Fechar menu" onClick={() => setRowMenuId(null)} />
                  <div className={styles.ad04Menu} role="menu" onKeyDown={(event) => { if (event.key === "Escape") setRowMenuId(null); }}>
                    <button type="button" role="menuitem" onClick={() => { setRowMenuId(null); openEditProduct(product); }}><Pencil size={16} aria-hidden="true"/>Editar</button>
                    <button type="button" role="menuitem" onClick={() => { setRowMenuId(null); toggleProduct(product); }} disabled={busy === `toggle-${product.id}`}>{product.disponivel ? <><Pause size={16} aria-hidden="true"/>Pausar</> : <><Play size={16} aria-hidden="true"/>Reativar</>}</button>
                    <button type="button" role="menuitem" className={styles.r89SimilarAction} onClick={() => { setRowMenuId(null); openSimilarProduct(product); }} title="Usar como base: cria um rascunho semelhante, sem copiar preço ou promoção"><Copy size={16} aria-hidden="true"/>Usar como base</button>
                  </div>
                </>}
              </div>
            </li>;
          })}
        </ul>
      </details>)}
      {!filteredProducts.length && <div className={styles.empty}><strong>Nenhum produto encontrado</strong><span>Altere os filtros ou crie um novo produto.</span></div>}
    </div>

    </>}
    {view === "categorias" && <>
    <section className={styles.categoryPanel}>
      <div className={styles.sectionBar}><div><strong>{categories.length} cadastradas</strong><small className={styles.sectionHint}>Organize as seções exibidas no cardápio.</small></div><button onClick={() => setCategoryDraft({ id: "", label: "", mode: "create" })}>+ Nova categoria</button></div>
      <div className={styles.categoryGrid}>{categories.map((category,index)=>{const count=productsInCategory(category.id).length;return <article key={category.id} className={styles.categoryCard} data-off={!category.active}><div className={styles.categoryMain}><div><strong>{category.label}</strong><span>{count} produto{count===1?"":"s"}</span></div><b>{category.active?"Visível":"Oculta"}</b></div><div className={styles.categoryActions}><button aria-label={`Subir ${category.label}`} disabled={index===0||busy.startsWith("category-order-")} onClick={()=>moveCategory(category,-1)}><ArrowUp size={18} aria-hidden="true"/></button><button aria-label={`Descer ${category.label}`} disabled={index===categories.length-1||busy.startsWith("category-order-")} onClick={()=>moveCategory(category,1)}><ArrowDown size={18} aria-hidden="true"/></button><button onClick={()=>setCategoryDraft({id:category.id,label:category.label,mode:"edit"})}>Renomear</button><button onClick={()=>toggleCategory(category)} disabled={busy===`category-toggle-${category.id}`}>{category.active?"Ocultar":"Reativar"}</button><button className={styles.dangerAction} data-confirm={categoryDeleteConfirm===category.id} onClick={()=>removeCategory(category)} disabled={busy===`category-delete-${category.id}`}>{categoryDeleteConfirm===category.id?"Confirmar":"Excluir"}</button></div></article>})}</div>
    </section>

    </>}
    {view === "adicionais" && <>
    <section className={styles.addonsPanel}>
      <div className={styles.sectionBar}><div><strong>{allAddons.length} cadastrados</strong></div><button onClick={openCreateAddon}>+ Novo adicional</button></div>
      <div className={styles.r91AddonTools} aria-label="Filtrar adicionais">
        <label className={styles.r91AddonSearch}>Buscar adicional
          <input type="search" value={addonSearch} onChange={(event) => setAddonSearch(event.target.value)} placeholder="Nome do adicional" autoComplete="off" />
        </label>
        <div className={styles.r292ChoiceField}><ChoicePicker label="Disponibilidade" value={addonFilter} onChange={setAddonFilter} options={[
          {value:"all",label:"Todos"},{value:"active",label:"Disponíveis"},{value:"paused",label:"Pausados"}
        ]}/></div>
        <div className={styles.r292ChoiceField}><ChoicePicker label="Organizar adicionais" value={addonSort} onChange={setAddonSort} options={[
          {value:"manual",label:"Ordem do catálogo"},{value:"name",label:"Nome (A–Z)"},
          {value:"priceAsc",label:"Menor preço"},{value:"priceDesc",label:"Maior preço"}
        ]}/></div>
        <div className={styles.r91AddonToolbarFooter}><span>{filteredAddons.length} de {allAddons.length} adicionais</span>
          {(addonSearch || addonFilter !== "all" || addonSort !== "manual") && <button type="button" onClick={() => { setAddonSearch(""); setAddonFilter("all"); setAddonSort("manual"); }}>Limpar filtros</button>}
        </div>
      </div>
      {/* DFL-R94-MACRO-360 — qualidade de adicionais do catalogo. */}
      <div className={styles.r94AddonContext} role="status"><strong>{filteredAddons.length} adicionais exibidos</strong><span>{allAddons.filter(item => item.disponivel === false).length} pausados · {allAddons.filter(item => !Number.isFinite(item.price) || item.price < 0).length} preços a revisar</span></div>
      <div className={styles.addonGrid}>
        {filteredAddons.map((addon) => <article key={addon.id} className={styles.addonCard} data-off={addon.disponivel === false}>
          <button className={styles.addonEdit} onClick={() => openEditAddon(addon)}><div><span>{addon.name}</span><small>{addon.id}</small></div><b>{money(addon.price)}</b></button>
          <button className={styles.addonToggle} onClick={() => toggleAddon(addon)} disabled={busy === `addon-toggle-${addon.id}`}>{addon.disponivel === false ? "Reativar" : "Pausar"}</button>
        </article>)}
      </div>
      {!filteredAddons.length && <div className={styles.r91AddonEmpty}>Nenhum adicional corresponde aos filtros. <button type="button" onClick={() => { setAddonSearch(""); setAddonFilter("all"); setAddonSort("manual"); }}>Mostrar todos</button></div>}
    </section>

    </>}
    {view === "ordem" && <CatalogOrganizerAdmin />}

    {/* DFL-R294-ADMIN-HIERARCHY: diagnosticos recolhidos sem eliminar ferramentas. */}
    <details className={styles.r294AdvancedTools}>
      <summary>
        <span className={styles.r294AdvancedCopy}><Wrench size={18} aria-hidden="true" /><strong>Ferramentas do catálogo</strong><small>Abertura, atalhos, auditorias e operações avançadas</small></span>
        <span className={styles.r294AdvancedBadge}>{productsWithBundleIssues.size ? `${productsWithBundleIssues.size} combos a conferir` : "Revisão opcional"}</span>
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <div className={styles.r294AdvancedContent}>
    {/* Resumo único (antes eram três blocos com os mesmos números). Cada número leva à lista certa. */}
    <section className={`${styles.toolSummary} ${styles.r93LaunchChecks} ${styles.r89CommandBar}`} aria-label="Resumo do catálogo">
      <button type="button" onClick={() => jumpToCatalog("produtos", "all")}><span>Produtos</span><strong>{products.length}</strong></button>
      <button type="button" onClick={() => jumpToCatalog("produtos", "active")}><span>Ativos</span><strong>{activeProducts}</strong></button>
      <button type="button" onClick={() => jumpToCatalog("produtos", "paused")}><span>Pausados</span><strong>{pausedProducts}</strong></button>
      <button type="button" onClick={() => setView("adicionais")}><span>Adicionais</span><strong>{activeAddons}</strong></button>
    </section>
    {/* DFL-R90-COMBO-AUDIT: alertas locais de vinculos; nenhuma correcao automatica. */}
    {bundleAudit.length > 0 && <section className={styles.r90BundleAudit} aria-label="Revisão dos vínculos dos combos">
      <div className={styles.r90BundleAuditHeader}>
        <div><strong>Combos para conferir</strong><small>{productsWithBundleIssues.size === 1 ? "1 combo precisa" : `${productsWithBundleIssues.size} combos precisam`} de uma olhada ({bundleAudit.length === 1 ? "1 ponto" : `${bundleAudit.length} pontos`}). Nada muda no cardápio até você salvar.</small></div>
        <button type="button" onClick={() => { jumpToCatalog("produtos"); setReviewFilter("bundle"); setOpenAllGroups(true); }}>Ver todos</button>
      </div>
      <div className={styles.r90BundleAuditList}>
        {bundleAudit.slice(0, 5).map((issue, index) => <button type="button" key={`${issue.productId}-${issue.kind}-${index}`} onClick={() => {
          const product = products.find((item) => item.id === issue.productId);
          if (product) openEditProduct(product);
        }}>
          <strong>{issue.productName}</strong><span>{issue.detail}</span><b>Conferir</b>
        </button>)}
      </div>
    </section>}
    <ToolFold title="Revisão e qualidade" hint={commercialIssueIds.size||bundleAudit.length?"Há itens para olhar":"Tudo certo por enquanto"}>
    <section className={styles.r91CommercialPanel} aria-label="Saúde comercial do catálogo">
      <div className={styles.r91CommercialHeader}>
        <div><span>Revisão comercial</span><strong>{plural(commercialOfferCount, "produto", "produtos")} com desconto válido</strong><small>{commercialIssueIds.size ? plural(commercialIssueIds.size, "produto merece conferência", "produtos merecem conferência") : "Nenhuma inconsistência comercial detectada pelos critérios básicos."}</small></div>
        {commercialIssueIds.size > 0 && <button type="button" onClick={() => { jumpToCatalog("produtos"); setReviewFilter("commercial"); setOpenAllGroups(true); }}>Conferir produtos</button>}
      </div>
      {commercialAudit.length > 0 && <div className={styles.r91CommercialIssues}>
        {commercialAudit.slice(0,4).map((item,index) => <button type="button" key={`${item.productId}-${item.kind}-${index}`} onClick={() => { const found=products.find((product)=>product.id===item.productId); if(found) openEditProduct(found); }}>
          <strong>{item.productName}</strong><span>{item.detail}</span><b>Editar</b>
        </button>)}
      </div>}
      <small>Diagnóstico informativo. A precificação é conferida ao cadastrar e ao salvar.</small>
    </section>
      <CatalogQualityPanel products={products} categories={categories} />
    </ToolFold>
    <CatalogBulkOperations products={products} categories={categories} source={source} />
    <CatalogLaunchCenter products={products} addons={allAddons} categories={categories} source={source} onEdit={openEditProduct} />
    <ToolFold title="Diagnóstico técnico" hint="Para suporte · copiar relatório e miniaturas">
      <CatalogConversionPulse products={products} categories={categories} source={source} />
      <CatalogThumbBackfill products={products} source={source} />
    </ToolFold>
      </div>
    </details>

    {categoryDraft && <div className={styles.overlay} onMouseDown={(event) => { if (event.target === event.currentTarget) setCategoryDraft(null); }}>
      <section ref={categorySheetRef} className={styles.smallEditor} role="dialog" aria-modal="true" aria-label={categoryDraft.mode === "create" ? "Nova categoria" : "Editar categoria"}><div className={styles.editorHead}><div><span>{categoryDraft.mode === "create" ? "Nova categoria" : "Editar categoria"}</span><h3>{categoryDraft.mode === "create" ? "Criar seção do cardápio" : categoryDraft.label}</h3></div><button onClick={() => setCategoryDraft(null)}><X size={18} aria-hidden="true"/></button></div>{categoryDraft.mode === "edit" && <div className={styles.idBox}><span>Código permanente do produto</span><strong>{categoryDraft.id}</strong></div>}<label>Nome<input autoFocus data-field="category-label" value={categoryDraft.label} onChange={(e) => setCategoryDraft({ ...categoryDraft, label: e.target.value })} placeholder="Ex.: Porções" /></label><p className={styles.categoryHint}>O ID é permanente: renomear não quebra os produtos vinculados.</p><div className={styles.editorActions}><button onClick={() => setCategoryDraft(null)}>Cancelar</button><button className={styles.save} onClick={saveCategory} disabled={busy.startsWith("category-")}>{busy.startsWith("category-") ? "Salvando..." : "Salvar categoria"}</button></div></section>
    </div>}

    {view === "produtos" && <div className={styles.standardizeBar}><button type="button" className={styles.standardizeButton} onClick={previewStandardization} disabled={busy==="standardize"||busy==="restore-backup"}>Padronizar catálogo</button><small>Antes de mudar os produtos, o sistema guarda uma cópia para você poder desfazer.</small>{catalogBackupId && <><small>Backup desta sessão: <strong>{catalogBackupId}</strong></small><button type="button" onClick={()=>setRestoreConfirm(true)} disabled={Boolean(busy)}>Restaurar último backup</button></>}</div>}

    {restoreConfirm && catalogBackupId && <div className={styles.overlay} onMouseDown={(event)=>{if(event.target===event.currentTarget&&busy!=="restore-backup")setRestoreConfirm(false);}}>
      <section className={styles.smallEditor}>
        <div className={styles.editorHead}><div><span>Restauração de segurança</span><h3>Voltar o catálogo ao backup?</h3></div><button onClick={()=>setRestoreConfirm(false)} disabled={busy==="restore-backup"}><X size={18} aria-hidden="true"/></button></div>
        <div className={styles.idBox}><span>Backup</span><strong>{catalogBackupId}</strong></div>
        <p className={styles.categoryHint}>Os produtos salvos nesse backup substituirão exatamente os documentos atuais. Campos criados depois também serão removidos.</p>
        <div className={styles.editorActions}><button onClick={()=>setRestoreConfirm(false)} disabled={busy==="restore-backup"}>Cancelar</button><button className={styles.save} onClick={restoreCatalogBackup} disabled={busy==="restore-backup"}>{busy==="restore-backup"?"Restaurando...":"Confirmar restauração"}</button></div>
      </section>
    </div>}

    {standardizePreview && <div className={styles.overlay} onMouseDown={(event)=>{if(event.target===event.currentTarget&&busy!=="standardize")setStandardizePreview(null);}}>
      <section className={`${styles.editor} ${styles.standardizeEditor}`}>
        <div className={styles.editorHead}><div><span>Padronização do catálogo</span><h3>Revisar antes de aplicar</h3></div><button onClick={()=>setStandardizePreview(null)} disabled={busy==="standardize"}><X size={18} aria-hidden="true"/></button></div>
        <div className={styles.standardizeSummary}><strong>{plural(standardizePreview.length, "produto", "produtos")}</strong><span>Nenhum preço de Turbine será inventado. O combo pode vincular o lanche-base; o preço especial continua pendente até ser configurado.</span></div>
        <div className={styles.standardizeList}>{standardizePreview.map(item=><article key={item.id}><div><strong>{item.name}</strong><small>{item.id}</small></div><p>{item.changes.join(" · ")}</p></article>)}</div>
        <div className={styles.editorActions}><button onClick={()=>setStandardizePreview(null)} disabled={busy==="standardize"}>Cancelar</button><button className={styles.save} onClick={applyStandardization} disabled={busy==="standardize"}>{busy==="standardize"?"Aplicando...":"Aplicar padronização"}</button></div>
      </section>
    </div>}

    {productDraft && productMode && <div className={styles.overlay} onMouseDown={(event) => { if (event.target === event.currentTarget) void closeProductEditor(); }}>
      <section ref={productSheetRef} className={styles.editor} data-product-step={productStep} role="dialog" aria-modal="true" aria-label={productMode === "create" ? "Novo produto" : "Editar produto"}>
        <div className={styles.editorHead}><div><span>{productMode === "create" ? "Novo produto" : "Editar produto"}</span><h3>{productMode === "create" ? "Cadastrar item" : productDraft.name}</h3>{JSON.stringify(productDraft) !== productBaseline.current && <small className={styles.draftStatus} role="status">Alterações não salvas</small>}</div><button type="button" aria-label="Fechar editor" onClick={() => { haptic("step"); void closeProductEditor(); }}><X size={18} aria-hidden="true"/></button></div>
        {/* DFL-R95-MACRO: orientacao de progresso sem ignorar validacoes. */}
        <div className={styles.r95EditorProgress} role="status" aria-live="polite">
          <span>{productStep === "essencial" ? "Nome, descrição, categoria e foto" : productStep === "conteudo" ? (productDraft.bundleItems.length ? "Ingredientes e componentes do combo" : "Ingredientes, retiradas e acompanhamento") : productStep === "venda" ? "Preço, ofertas e adicionais" : "Ajustes avançados e conferência"}</span>
        </div>
        <nav className={styles.editorSteps} aria-label="Etapas do produto">
          {([["essencial", "Essencial"], ["conteudo", "Conteúdo"], ["venda", "Venda"], ["opcoes", "Opções"]] as Array<[ProductEditorStep, string]>).map(([step, label]) => <button type="button" key={step} data-active={productStep === step} onClick={() => { haptic("step"); if (step === "opcoes") setAdvancedProduct(true); setProductStep(step); }}><span>{label}</span></button>)}
        </nav>
        <div className={styles.editorScroll}>
        <div className={styles.editorLivePreview} aria-label="Prévia do produto no cardápio">
          <button type="button" className={styles.livePreviewMedia} disabled={imageUploading}
            aria-label={productDraft.image.trim() ? "Trocar foto do produto" : "Selecionar foto do produto"}
            title="Toque para escolher a foto" onClick={() => productPhotoInputRef.current?.click()}>
            {productDraft.image.trim() ? <CatalogImage src={productDraft.image} alt="" sizes="92px" quality={65}/> : <span>Sem foto</span>}
            <span className={styles.r294PhotoHint} aria-hidden="true"><Pencil size={14} aria-hidden="true"/></span>
          </button>
          <div className={styles.livePreviewCopy}>
            <span>Como o cliente verá</span>
            <strong>{productDraft.name.trim() || "Nome do produto"}</strong>
            <small>{productDraft.description.trim() || "A descrição aparecerá aqui."}</small>
            <div>{promoMetrics(productDraft.price, productDraft.oldPrice) && <s>{money(promoMetrics(productDraft.price, productDraft.oldPrice)!.oldPrice)}</s>}
              <b>{parseMoneyInput(productDraft.price) === null ? "Preço não definido" : money(parseMoneyInput(productDraft.price)!)}</b>
              {!productDraft.disponivel && <em>Pausado</em>}
            </div>
          </div>
        </div>
        {/* DFL-R88-CATALOG-CHECK: apenas conferência local; API mantém validações. */}
        {!(Boolean(productDraft.name.trim()) && Boolean(productDraft.description.trim()) && Boolean(productDraft.image.trim()) && parseMoneyInput(productDraft.price) !== null && (parseMoneyInput(productDraft.price) ?? -1) >= 0) && <section className={styles.r88Readiness} aria-label="Conferência antes de salvar">
          <div className={styles.r88ReadinessHead}><strong>Conferência do cadastro</strong><span>{[
            Boolean(productDraft.name.trim()), Boolean(productDraft.description.trim()),
            Boolean(productDraft.image.trim()),
            parseMoneyInput(productDraft.price) !== null && (parseMoneyInput(productDraft.price) ?? -1) >= 0,
          ].filter(Boolean).length}/4 essenciais</span></div>
          <div className={styles.r88ReadinessItems}>
            {([
              ["Nome", Boolean(productDraft.name.trim()), "essencial"],
              ["Descrição", Boolean(productDraft.description.trim()), "essencial"],
              ["Foto", Boolean(productDraft.image.trim()), "essencial"],
              ["Preço", parseMoneyInput(productDraft.price) !== null && (parseMoneyInput(productDraft.price) ?? -1) >= 0, "venda"],
            ] as Array<[string, boolean, ProductEditorStep]>).map(([label, done, step]) => (
              <button type="button" key={label} data-ready={done} onClick={() => { haptic("step"); setProductStep(step); }}
                aria-label={`${label}: ${done ? "preenchido" : "pendente"}. Ir para etapa ${step}`}>
                <span aria-hidden="true">{done ? "✓" : "○"}</span>{label}
              </button>
            ))}
          </div>
          <small>Confira também as opções e a composição. O sistema confere tudo antes de salvar.</small>
        </section>}
        <div className={styles.editorIntro} data-editor-step="essencial"><details className={styles.r292Guide}><summary>Ingredientes ou produtos no combo?</summary><p>Preencha o essencial primeiro. Ingredientes descrevem o lanche; componentes vinculados são os produtos entregues no combo.</p></details></div>
        {productMode === "edit" && advancedProduct && <div className={styles.idBox} data-editor-step="opcoes"><span>Código permanente do produto</span><strong>{productDraft.id}</strong></div>}
        <div className={styles.form}>
          <label className={styles.full} data-editor-step="essencial">Nome<input data-field="product-name" value={productDraft.name} onChange={(e) => setProductDraft({ ...productDraft, name: e.target.value })} placeholder="Ex.: Burger Mineirin" /></label>
          <label className={styles.full} data-editor-step="essencial">Descrição curta<textarea data-field="product-description" value={productDraft.description} onChange={(e) => setProductDraft({ ...productDraft, description: e.target.value })} placeholder="Texto curto para o card" /></label>
          <div className={styles.formChoice} data-editor-step="essencial"><ChoicePicker label="Categoria" value={productDraft.category} onChange={(category) => setProductDraft({ ...productDraft, category })} options={categoryOptions} /></div>
          <div className={styles.photoUpload} data-editor-step="essencial">
              <label className={styles.photoButton} data-busy={imageUploading}>
                <input ref={productPhotoInputRef} type="file" accept="image/jpeg,image/png,image/webp" disabled={imageUploading} onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.currentTarget.value = "";
                  if (file) void uploadProductImage(file);
                }} />
                {imageUploading ? "Enviando foto..." : productDraft.image ? "Trocar foto" : "Selecionar foto"}
              </label>
              <div><strong>Foto do produto</strong><small>JPG, PNG ou WebP · até 5 MB. A foto é otimizada automaticamente.</small></div>
            </div>
          <label className={styles.full} data-editor-step="conteudo">Título dos detalhes<input value={productDraft.detailsTitle} onChange={(e) => setProductDraft({ ...productDraft, detailsTitle: e.target.value })} placeholder="Ex.: O que vem no Uai?" /></label>
          <label className={styles.full} data-editor-step="conteudo">Ingredientes / composição<textarea value={productDraft.detailsItems} onChange={(e) => setProductDraft({ ...productDraft, detailsItems: e.target.value })} placeholder={"Um item por linha\nPão\nHambúrguer\nBacon"} /></label>
          <div className={styles.full} data-editor-step="conteudo"><CatalogRemovalOptions detailsItems={productDraft.detailsItems} category={productDraft.category} hasBundle={productDraft.bundleItems.length>0} value={productDraft.removableIngredients} complete={productDraft.ingredientsComplete} noRemovals={productDraft.noRemovalsAllowed} onChange={(removableIngredients,noRemovalsAllowed)=>setProductDraft({...productDraft,removableIngredients,noRemovalsAllowed:removableIngredients.length?false:(noRemovalsAllowed??productDraft.noRemovalsAllowed)})} onCompleteChange={ingredientsComplete=>setProductDraft({...productDraft,ingredientsComplete})}/></div>
          <label className={styles.full} data-editor-step="conteudo">Acompanha<textarea value={productDraft.includedExtras} onChange={(e) => setProductDraft({ ...productDraft, includedExtras: e.target.value })} placeholder="Maionese temperada da casa, molho verde e ketchup sachê" /></label>
          {advancedProduct && <div className={`${styles.full} ${styles.commercialBlock}`} data-editor-step="opcoes">
            <div className={styles.commercialHead}><div><strong>Página para divulgação</strong><small>Link público para Google, Instagram e WhatsApp</small></div></div>
            <div className={styles.priceFields}>
              <label>Seção da URL<input value={productDraft.publicSection} onChange={(e) => setProductDraft({ ...productDraft, publicSection: slugify(e.target.value) })} placeholder={productDraft.showInOffers ? "ofertas-da-familia" : "lanches"} /></label>
              <label>Nome na URL<input value={productDraft.publicSlug} onChange={(e) => setProductDraft({ ...productDraft, publicSlug: slugify(e.target.value) })} placeholder={slugify(productDraft.name) || "nome-do-produto"} /></label>
            </div>
            <p className={styles.promoHint}>dafamilialanches.com.br/{productDraft.publicSection || (productDraft.showInOffers ? "ofertas-da-familia" : productDraft.category)}/{productDraft.publicSlug || slugify(productDraft.name) || "produto"}</p>
          </div>}
          <div className={styles.full} data-editor-step="conteudo">
            <ComboComponentsEditor selfId={productDraft.id} name={productDraft.name} description={productDraft.description} ingredients={productDraft.detailsItems} items={productDraft.bundleItems} products={products} categories={categories} onChange={(bundleItems)=>setProductDraft({...productDraft,bundleItems})} />
          </div>
          {advancedProduct && <div className={`${styles.full} ${styles.commercialBlock}`} data-editor-step="opcoes">
            <div className={styles.commercialHead}><div><strong>Oferta junto com o produto</strong><small>Sugerida ao cliente, com preço definido pela loja</small></div></div>
            <div className={styles.priceFields}>
              <div className={styles.r292ChoiceField}><ChoicePicker label="Produto adicional" value={productDraft.upsellProductId} onChange={(upsellProductId)=>setProductDraft({...productDraft,upsellProductId,upsellUnitPrice:upsellProductId===productDraft.upsellProductId?productDraft.upsellUnitPrice:""})} options={[
                {value:"",label:"Sem oferta"},...products.filter(candidate=>candidate.id!==productDraft.id&&candidate.disponivel!==false).map(candidate=>({value:candidate.id,label:`${candidate.name} · ${money(candidate.price)}`}))
              ]}/></div>
              <label>Preço especial<div className={styles.moneyInput}><span>R$</span><input inputMode="decimal" disabled={!productDraft.upsellProductId} value={productDraft.upsellUnitPrice} aria-label="Preço especial do upsell" onChange={(e)=>setProductDraft({...productDraft,upsellUnitPrice:moneyTyping(e.target.value)})} onBlur={(e)=>setProductDraft({...productDraft,upsellUnitPrice:moneyDraft(e.target.value)})} placeholder="0,00" /></div></label>
            </div><p className={styles.promoHint}>O preço especial nunca é calculado dividindo o combo e é conferido de novo ao fechar o pedido.</p>
          </div>}
          <section className={`${styles.full} ${styles.saleSection}`} data-editor-step="venda" aria-label="Preço">
            <h4>Preço de venda</h4>
            <div className={styles.priceFields}>
              <label>Atual<div className={styles.moneyInput}><span>R$</span><input inputMode="decimal" data-field="product-price" value={productDraft.price} onChange={(e) => setProductDraft({ ...productDraft, price: moneyTyping(e.target.value) })} onBlur={(e) => setProductDraft({ ...productDraft, price: moneyDraft(e.target.value) })} placeholder="0,00" /></div></label>
              <label>Anterior<div className={styles.moneyInput}><span>R$</span><input inputMode="decimal" value={productDraft.oldPrice} onChange={(e) => setProductDraft({ ...productDraft, oldPrice: moneyTyping(e.target.value) })} onBlur={(e) => setProductDraft({ ...productDraft, oldPrice: moneyDraft(e.target.value) })} placeholder="0,00" /></div></label>
            </div>
            {(() => { const promo=promoMetrics(productDraft.price,productDraft.oldPrice); return promo ? <div className={styles.saving} role="group" aria-label="Como aparecerá no cardápio"><small>Como aparecerá no cardápio</small><s>{money(promo.oldPrice)}</s><strong>{money(promo.price)}</strong><em>-{promo.percent}%</em></div> : <p className={styles.promoHint}>Preço anterior é opcional: maior que o atual, mostra a oferta no cardápio.</p>; })()}
          </section>

            {advancedProduct && <label className={styles.full} data-editor-step="opcoes">Endereço da foto (avançado)<input data-field="product-image" value={productDraft.image} onChange={(e) => setProductDraft({ ...productDraft, image: e.target.value, thumbImage: "" })} placeholder="/img/produto.png ou URL https://..." /><small>Normalmente você não precisa mexer aqui: use “Trocar foto” lá em cima. O endereço é preenchido sozinho.</small></label>}
        </div>
        {productDraft.image.trim() && <div className={styles.photoReady} data-editor-step="essencial" role="status">✓ Foto selecionada. Confira a prévia acima.</div>}
          <div className={styles.full} data-editor-step="venda"><OfferConference check={checkOffer({ name: productDraft.name, detailsItems: productDraft.detailsItems.split("\n").map((x) => x.trim()).filter(Boolean), id: productMode === "edit" ? productDraft.id : "", price: parseMoneyInput(productDraft.price), oldPrice: productDraft.oldPrice.trim() ? parseMoneyInput(productDraft.oldPrice) : null, disponivel: productDraft.disponivel, bundleItems: productDraft.bundleItems }, products)} previousPrice={parseMoneyInput(productDraft.oldPrice) || undefined} /></div>
        <section className={styles.saleSection} data-editor-step="venda" aria-label="Disponibilidade">
          <AdminSwitch label="Disponível" detail={productDraft.disponivel ? "À venda no cardápio" : "Produto pausado"} checked={productDraft.disponivel} onChange={(disponivel) => setProductDraft({ ...productDraft, disponivel })} />
          {productMode === "edit" && !productDraft.disponivel && <div className={styles.pauseFields}>
            <label><span>Motivo da pausa <small>· só você vê</small></span><input maxLength={140} value={productDraft.pauseReason ?? ""} onChange={(e) => setProductDraft({ ...productDraft, pauseReason: e.target.value })} placeholder="Ex.: acabou o pão" /></label>
            <div><span>Previsão de volta <small>· opcional</small></span><AdminDateField label="Previsão de volta" value={productDraft.pauseReturn ?? ""} onChange={(pauseReturn) => setProductDraft({ ...productDraft, pauseReturn })} /></div>
          </div>}
        </section>
        <section className={styles.saleSection} data-editor-step="venda" aria-label="Exibição no cardápio">
          <h4>Exibição no cardápio</h4>
          <AdminSwitch icon={<Star size={20} />} label="Sugestão da casa" detail="Destacar como recomendação" checked={productDraft.isSuggestion} onChange={(isSuggestion) => setProductDraft({ ...productDraft, isSuggestion })} />
          <AdminSwitch icon={<LayoutGrid size={20} />} label="Ofertas da Família" detail="Exibir na vitrine de ofertas" checked={productDraft.showInOffers} onChange={(showInOffers) => setProductDraft({ ...productDraft, showInOffers })} />
        </section>
        {productDraft.category !== "bebidas" && <div className={styles.addonPicker} data-editor-step="venda">
          <button type="button" className={styles.addonRow} aria-expanded={showAddonChoices} onClick={() => setShowAddonChoices(value => !value)}><SlidersHorizontal size={20} aria-hidden="true"/><span><b>Adicionais permitidos</b><small>{productDraft.addonIds === undefined ? "Todos os adicionais ativos" : `${productDraft.addonIds.length} selecionados`}</small></span><ChevronDown size={18} aria-hidden="true"/></button>
          {showAddonChoices && <><button type="button" className={styles.addonDisclosure} disabled={productDraft.addonIds === undefined} onClick={() => setProductDraft({ ...productDraft, addonIds: undefined })}>Permitir todos</button>
           <div className={styles.addonLimitsV86}>
             <div className={styles.addonPolicyInfo}><strong>Regras de escolha</strong><span>{addonPolicyHint({minAddonSelections:Number(productDraft.minAddonSelections),maxAddonSelections:Number(productDraft.maxAddonSelections)})}</span></div>
             <label>Mínimo de adicionais<AdminNumberField label="Mínimo de adicionais" max={20} value={productDraft.minAddonSelections} onChange={raw=>setProductDraft({...productDraft,minAddonSelections:raw})}/></label>
             <label>Máximo de adicionais<AdminNumberField label="Máximo de adicionais" max={20} value={productDraft.maxAddonSelections} onChange={raw=>setProductDraft({...productDraft,maxAddonSelections:raw})}/></label>
             <small>Sem alterar os produtos antigos: 0–20. Para exigir uma escolha, use mínimo 1. Configuração conferida novamente ao salvar.</small>
           </div>
           <AddonGroupsEditor value={productDraft.addonGroups} addons={addons} onChange={addonGroups=>setProductDraft({...productDraft,addonGroups})}/>
           {showAddonChoices && <div className={styles.checks}>{addons.map((addon) => { const checked = productDraft.addonIds === undefined || productDraft.addonIds.includes(addon.id); return <label key={addon.id}><input type="checkbox" checked={checked} onChange={() => { const base = productDraft.addonIds === undefined ? addons.map((item) => item.id) : productDraft.addonIds; setProductDraft({ ...productDraft, addonIds: checked ? base.filter((id) => id !== addon.id) : [...base, addon.id] }); }} /><span>{addon.name}</span><small>{money(addon.price)}</small></label>; })}</div>}</>}
        </div>}
        <button type="button" data-editor-step="opcoes" className={styles.advancedDisclosure} onClick={() => setAdvancedProduct(value => !value)}>{advancedProduct ? "Ocultar configurações avançadas" : "Configurações avançadas · link, oferta e caminho da foto"}</button>
        <details className={styles.r276ReviewDisclosure}>
          <summary>Revisão detalhada do cadastro <span>Expandir</span></summary>
        {/* DFL-R94-MACRO-360 — revisao comercial da configuracao local. */}
        <div className={styles.r94EditorSummary} role="status" aria-live="polite">
          <strong>Revisão antes de salvar</strong>
          <span>{productDraft.disponivel ? "Disponível" : "Pausado"} · {productDraft.showInOffers ? "Em ofertas" : "Sem destaque em ofertas"} · {productDraft.category === "bebidas" ? "Sem adicionais" : `${productDraft.addonIds === undefined ? "Todos" : productDraft.addonIds.length} adicionais permitidos`}</span>
          <span>{productDraft.bundleItems.length ? `${productDraft.bundleItems.length} componentes cadastrados no combo` : "Sem componentes de combo vinculados"}</span>
        </div>
        <div className={styles.r97Review} role="status" aria-live="polite"><strong>Revisão do cadastro</strong><span>{productDraft.disponivel ? "Será disponibilizado no cardápio" : "Permanecerá pausado"} · {productDraft.showInOffers ? "Em destaque nas ofertas" : "Sem destaque em ofertas"}</span><small>{plural(productDraft.bundleItems.length, "componente vinculado", "componentes vinculados")} · {productDraft.addonIds === undefined ? "Adicionais permitidos conforme regras atuais" : `${productDraft.addonIds.length} adicionais selecionados`}. O servidor validará tudo ao salvar.</small></div>
        </details>
        {/* DFL-R98-MACRO-FINAL: impacto da disponibilidade para produtos vinculados. */}
        {!productDraft.disponivel && products.some((item) => item.id !== productDraft.id && item.bundleItems?.some((component) => component.productId === productDraft.id)) &&
          <p className={styles.r98DependencyNotice} role="status">Atenção: este produto aparece na composição de {products.filter((item) => item.id !== productDraft.id && item.bundleItems?.some((component) => component.productId === productDraft.id)).length === 1 ? "1 combo" : `${products.filter((item) => item.id !== productDraft.id && item.bundleItems?.some((component) => component.productId === productDraft.id)).length} combos`}. Pausar pode afetar a oferta desses combos.</p>}
        </div>
        <div className={styles.editorActionsV86} data-step={productStep}>
          <button type="button" className={styles.backAction} onClick={() => { haptic("step"); if (productStep === "essencial") { void closeProductEditor(); } else setProductStep(productStep === "conteudo" ? "essencial" : productStep === "venda" ? "conteudo" : "venda"); }}>{productStep === "essencial" ? "Cancelar" : "Voltar"}</button>
          {productStep !== "opcoes" ? <button type="button" className={styles.nextAction} onClick={() => { haptic("step"); if (productStep === "venda") setAdvancedProduct(true); setProductStep(productStep === "essencial" ? "conteudo" : productStep === "conteudo" ? "venda" : "opcoes"); }}>Continuar</button> :
          <button type="button" className={styles.publishAction} onClick={() => void saveProduct()} disabled={busy.startsWith("product-") || imageUploading || saveProductBusy.current}>
            {busy.startsWith("product-") ? "Salvando..." : imageUploading ? "Aguarde a foto" : productMode === "create" ? "Criar produto" : "Salvar alterações"}
          </button>}
        </div>
      </section>
    </div>}

    {comboLabId && <ComboUnitPremiumLabAdmin key={comboLabId} comboId={comboLabId} products={products} addons={addons} onClose={() => setComboLabId(null)} />}

    {addonDraft && addonMode && <div className={styles.overlay} onMouseDown={(event) => { if (event.target === event.currentTarget) void closeAddonEditor(); }}>
      <section className={styles.smallEditor} ref={addonSheetRef} role="dialog" aria-modal="true" aria-label={addonMode === "create" ? "Novo adicional" : "Editar adicional"}>
        <div className={styles.editorHead}><div><span>{addonMode === "create" ? "Novo adicional" : "Editar adicional"}</span><h3>{addonMode === "create" ? "Cadastrar adicional" : addonDraft.name}</h3></div><button type="button" aria-label="Fechar editor do adicional" onClick={() => { void closeAddonEditor(); }}><X size={18} aria-hidden="true"/></button>{JSON.stringify(addonDraft) !== addonBaseline.current && <small className={styles.r91UnsavedAddon}>Alterações não salvas</small>}</div>
        {addonMode === "edit" && <div className={styles.idBox}><span>Código permanente do produto</span><strong>{addonDraft.id}</strong></div>}
        <label>Nome<input data-field="addon-name" value={addonDraft.name} onChange={(e) => setAddonDraft({ ...addonDraft, name: e.target.value })} /></label>
        <label>Preço<div className={styles.moneyInput}><span>R$</span><input inputMode="decimal" data-field="addon-price" value={addonDraft.price} onChange={(e) => setAddonDraft({ ...addonDraft, price: moneyTyping(e.target.value) })} onBlur={(e) => setAddonDraft({ ...addonDraft, price: moneyDraft(e.target.value) })} placeholder="0,00" /></div></label>
        {(() => { const near = addonPriceNeighbors({ id: addonDraft.id, name: addonDraft.name, price: parseMoneyInput(addonDraft.price) || null }, allAddons); return near.length ? <p role="note" style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: "#ffcc24" }}>Parecido no cardápio: {near.map((a) => `${a.name} por ${a.price.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`).join(" · ")}. Confira se a diferença é proposital.</p> : null; })()}
        <label>Ordem<input inputMode="numeric" value={addonDraft.sortOrder} onChange={(e) => setAddonDraft({ ...addonDraft, sortOrder: e.target.value })} placeholder="Opcional" /></label>
        <button className={styles.availability} data-on={addonDraft.disponivel} onClick={() => setAddonDraft({ ...addonDraft, disponivel: !addonDraft.disponivel })}><i />{addonDraft.disponivel ? "Disponível" : "Pausado"}</button>
        <div className={styles.editorActions}><button type="button" onClick={() => { void closeAddonEditor(); }}>Cancelar</button><button className={styles.save} onClick={saveAddon} disabled={busy.startsWith("addon-")}>{busy.startsWith("addon-") ? "Salvando..." : addonMode === "create" ? "Criar adicional" : "Salvar alterações"}</button></div>
      </section>
    </div>}
  </div>;
}
// DFL-R35-ADMIN-CONVERSION
