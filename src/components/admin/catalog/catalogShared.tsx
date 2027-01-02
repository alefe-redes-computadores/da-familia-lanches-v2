/** Tipos, conversões e peças puras do Cardápio do Admin. */
import { type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { type ProductCategory, type Product } from "@/data/products";
import { type Addon } from "@/data/addons";
import styles from "@/components/admin/CatalogAdmin.module.css";
import { productPublicSlug, productPublicSection } from "@/lib/productRoutes";
import { type AddonChoiceGroup } from "@/lib/catalogModifierGroups";
import { type CatalogRemovableIngredient } from "@/lib/catalogRemovableIngredients";

export type ProductDraft = {
  pauseReason?: string;
  pauseReturn?: string;
  offerReason?: string;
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
export type AddonDraft = {
  id: string;
  name: string;
  price: string;
  disponivel: boolean;
  sortOrder: string;
};
export type CatalogView = "produtos" | "categorias" | "adicionais" | "ordem";
export type ProductEditorStep = "essencial" | "conteudo" | "venda" | "opcoes";
export function slugify(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
}
export function nextId(name: string, used: Set<string>) {
  const base = slugify(name) || "produto";
  if (!used.has(base)) return base;
  let index = 2;
  while (used.has(`${base}-${index}`)) index += 1;
  return `${base}-${index}`;
}
export const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export function parseMoneyInput(value: string) {
  const cleaned = value.replace(/[^\d,.-]/g, "").trim();
  if (!cleaned) return null;
  const normalized = cleaned.includes(",") ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned;
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}
export function moneyDraft(value: string) {
  const number = parseMoneyInput(value);
  return number == null ? "" : number.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
export function moneyTyping(value: string) {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  return (Number(digits) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
export function promoMetrics(priceText: string, oldPriceText: string) {
  const price = parseMoneyInput(priceText);
  const oldPrice = parseMoneyInput(oldPriceText);
  if (price == null || oldPrice == null || oldPrice <= price || oldPrice <= 0) return null;
  const saving = oldPrice - price;
  return { price, oldPrice, saving, percent: Math.round((saving / oldPrice) * 100) };
}
export const draftFromProduct = (product: Product): ProductDraft => ({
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
export const draftFromAddon = (addon: Addon): AddonDraft => ({
  id: addon.id,
  name: addon.name,
  price: String(addon.price),
  disponivel: addon.disponivel !== false,
  sortOrder: addon.sortOrder == null ? "" : String(addon.sortOrder),
});
export function ToolFold({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return <details className={styles.toolFold}>
    <summary><span><strong>{title}</strong>{hint && <small>{hint}</small>}</span><ChevronDown size={18} aria-hidden="true" /></summary>
    <div className={styles.toolFoldBody}>{children}</div>
  </details>;
}
