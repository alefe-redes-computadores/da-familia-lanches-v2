import type { DocumentData, QueryDocumentSnapshot } from "firebase/firestore";
import { validThumbImage } from "@/lib/catalogThumb";
import { products as fallbackProducts, type Product, type ProductCategory } from "@/data/products";
import { ADDONS as fallbackAddons, type Addon } from "@/data/addons";
import { parseAddonGroups } from "@/lib/catalogModifierGroups";
import { safeRemoteRemovableIngredients } from "@/lib/catalogRemovableIngredients";

export const CATALOG_PRODUCTS_COLLECTION = "CatalogoProdutos";
export const CATALOG_ADDONS_COLLECTION = "CatalogoAdicionais";

export type CatalogSource = "fallback" | "hybrid";



function finiteMoney(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function finiteOrder(value: unknown): number | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function text(value: unknown): string {
  return String(value ?? "").trim();
}

export function optimizeLegacyCatalogImage(value: unknown): string {
  const source = text(value);
  if (!/^\/img\/[a-zA-Z0-9._-]+\.(?:png|jpe?g)$/i.test(source)) return source;
  return source.replace(/\.(?:png|jpe?g)$/i, ".webp");
}

function booleanOrUndefined(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function stringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return Array.from(new Set(value.map((item) => text(item)).filter(Boolean)));
}

function bundleItems(value: unknown): Product["bundleItems"] {
  if (!Array.isArray(value)) return undefined;
  const items = value.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const raw = item as Record<string, unknown>;
    const productId = text(raw.productId ?? raw.product_id);
    if (!productId) return [];
    const quantity = Math.max(1, Math.trunc(Number(raw.quantity ?? raw.quantidade) || 1));
    const note = text(raw.note ?? raw.observacao);
    return [{ productId, quantity, ...(note ? { note } : {}) }];
  });
  return items.length ? items : undefined;
}

export function normalizeRemoteProductRecord(snapshotId: string, raw: DocumentData): Product | null {
  const id = text(raw.id) || snapshotId;
  const name = text(raw.name ?? raw.nome);
  const description = text(raw.description ?? raw.descricao);
  const image = optimizeLegacyCatalogImage(raw.image ?? raw.imagem);
  const thumbImage = validThumbImage(raw.thumbImage ?? raw.miniatura);
  const category = text(raw.category ?? raw.categoria) as ProductCategory;
  const price = finiteMoney(raw.price ?? raw.preco);

  if (!id || !name || !description || !image || !category || price === null) {
    console.warn("[catalog] Produto remoto ignorado por dados invalidos:", snapshotId);
    return null;
  }

  const oldPrice = finiteMoney(raw.oldPrice ?? raw.precoAnterior);
  const suggestion = booleanOrUndefined(raw.isSuggestion ?? raw.sugestao);
  const sortOrder = finiteOrder(raw.sortOrder ?? raw.ordem);
  const addonIds = stringArray(raw.addonIds ?? raw.adicionaisIds);
  const minAddonSelections = finiteOrder(raw.minAddonSelections);
  const maxAddonSelections = finiteOrder(raw.maxAddonSelections);
  const addonGroups = parseAddonGroups(raw.addonGroups);
  const detailsTitle = text(raw.detailsTitle ?? raw.tituloDetalhes) || undefined;
  const detailsItems = stringArray(raw.detailsItems ?? raw.itensDetalhes);
  const includedExtras = text(raw.includedExtras ?? raw.acompanha) || undefined;
  const normalizedBundleItems = bundleItems(raw.bundleItems ?? raw.itensCombo);
  const removableIngredients = safeRemoteRemovableIngredients(raw.removableIngredients,detailsItems,category,normalizedBundleItems);
  // Declarações do dono só valem com lista de ingredientes e fora de bebida/combo; qualquer inconsistência vira "não declarado".
  const listed = Boolean(detailsItems?.length) && category !== "bebidas" && !normalizedBundleItems?.length;
  const ingredientsComplete = raw.ingredientsComplete === true && listed;
  const noRemovalsAllowed = raw.noRemovalsAllowed === true && listed && !removableIngredients.length;
  const publicSlug = text(raw.publicSlug ?? raw.slugPublico) || undefined;
  const publicSection = text(raw.publicSection ?? raw.secaoPublica) || undefined;
  const upsellProductId = text(raw.upsellProductId ?? raw.upsellProdutoId) || undefined;
  const upsellUnitPrice = finiteMoney(raw.upsellUnitPrice ?? raw.precoUpsell);

  return {
    id,
    name,
    description,
    price,
    ...(oldPrice !== null ? { oldPrice } : {}),
    image,
    ...(thumbImage ? { thumbImage } : {}),
    category,
    disponivel: booleanOrUndefined(raw.disponivel ?? raw.available) ?? true,
    ...(suggestion !== undefined ? { isSuggestion: suggestion } : {}),
    ...(sortOrder !== undefined ? { sortOrder } : {}),
    ...(addonIds !== undefined ? { addonIds } : {}),
    ...(minAddonSelections !== undefined ? { minAddonSelections } : {}),
    ...(maxAddonSelections !== undefined ? { maxAddonSelections } : {}),
    ...(addonGroups.groups.length ? { addonGroups: addonGroups.groups } : {}),
    ...(detailsTitle ? { detailsTitle } : {}),
    ...(detailsItems !== undefined ? { detailsItems } : {}),
    ...(removableIngredients.length ? { removableIngredients } : {}),
    ...(ingredientsComplete ? { ingredientsComplete } : {}),
    ...(noRemovalsAllowed ? { noRemovalsAllowed } : {}),
    ...(includedExtras ? { includedExtras } : {}),
    ...(normalizedBundleItems ? { bundleItems: normalizedBundleItems } : {}),
    ...(publicSlug ? { publicSlug } : {}),
    ...(publicSection ? { publicSection } : {}),
    ...(upsellProductId ? { upsellProductId } : {}),
    ...(upsellUnitPrice !== null ? { upsellUnitPrice } : {}),
  };
}

export function normalizeRemoteProduct(snapshot: QueryDocumentSnapshot<DocumentData>): Product | null {
  return normalizeRemoteProductRecord(snapshot.id, snapshot.data());
}

export function normalizeRemoteAddonRecord(snapshotId: string, raw: DocumentData): Addon | null {
  const id = text(raw.id) || snapshotId;
  const name = text(raw.name ?? raw.nome);
  const price = finiteMoney(raw.price ?? raw.preco);

  if (!id || !name || price === null) {
    console.warn("[catalog] Adicional remoto ignorado por dados invalidos:", snapshotId);
    return null;
  }

  const sortOrder = finiteOrder(raw.sortOrder ?? raw.ordem);

  return {
    id,
    name,
    price,
    disponivel: booleanOrUndefined(raw.disponivel ?? raw.available) ?? true,
    ...(sortOrder !== undefined ? { sortOrder } : {}),
  };
}

export function normalizeRemoteAddon(snapshot: QueryDocumentSnapshot<DocumentData>): Addon | null {
  return normalizeRemoteAddonRecord(snapshot.id, snapshot.data());
}

export function mergeProducts(remote: Product[]): Product[] {
  if (!remote.length) return fallbackProducts;

  const byId = new Map(fallbackProducts.map((product) => [product.id, product]));
  for (const product of remote) {
    const fallback = byId.get(product.id);
    byId.set(product.id, fallback ? { ...fallback, ...product } : product);
  }
  return Array.from(byId.values());
}

export function mergeAllAddons(remote: Addon[]): Addon[] {
  if (!remote.length) return fallbackAddons;

  const byId = new Map(fallbackAddons.map((addon) => [addon.id, addon]));
  for (const addon of remote) {
    const fallback = byId.get(addon.id);
    byId.set(addon.id, fallback ? { ...fallback, ...addon } : addon);
  }

  return Array.from(byId.values())
    .sort((a, b) => (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER));
}

export function mergeAddons(remote: Addon[]): Addon[] {
  return mergeAllAddons(remote).filter((addon) => addon.disponivel !== false);
}

export function availableAddonsForProduct(product: Product, addons: Addon[]): Addon[] {
  if (product.category === "bebidas") return [];
  if (product.addonIds === undefined) return addons.filter((addon) => addon.disponivel !== false);

  const allowed = new Set(product.addonIds);
  return addons.filter((addon) => addon.disponivel !== false && allowed.has(addon.id));
}

export function compareCatalogProducts(a: Product, b: Product): number {
  if (a.disponivel !== b.disponivel) return a.disponivel ? -1 : 1;
  // Destaque visual não pode furar a sequência comercial salva.
  if (a.sortOrder !== undefined || b.sortOrder !== undefined) {
    const order = (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER);
    if (order !== 0) return order;
  }
  return a.price - b.price || a.name.localeCompare(b.name, "pt-BR");
}
