import type {Product} from "@/data/products";
import type {Addon} from "@/data/addons";
type Raw=Record<string,unknown>;
const text = (value: unknown, max = 300) => String(value ?? "").trim().slice(0, max);
const object = (value: unknown): Raw => value && typeof value === "object" && !Array.isArray(value) ? value as Raw : {};
const finiteMoney = (value: unknown): number | null => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};
const bool = (value: unknown, fallback = true) => typeof value === "boolean" ? value : fallback;
export function remoteProduct(id: string, raw: Raw, fallback?: Product): Product | null {
  const price = finiteMoney(raw.price ?? raw.preco ?? fallback?.price);
  const name = text(raw.name ?? raw.nome ?? fallback?.name, 120);
  const description = text(raw.description ?? raw.descricao ?? fallback?.description, 800);
  const image = text(raw.image ?? raw.imagem ?? fallback?.image, 500);
  const category = text(raw.category ?? raw.categoria ?? fallback?.category, 80);
  if (!id || !name || price === null || !category) return null;
  const ids = raw.addonIds ?? raw.adicionaisIds;
  const addonIds = Array.isArray(ids) ? ids.map((v) => text(v, 100)).filter(Boolean) : fallback?.addonIds;
  const upsellProductId=text(raw.upsellProductId ?? raw.upsellProdutoId ?? fallback?.upsellProductId,120)||undefined;
  const upsellUnitPrice=finiteMoney(raw.upsellUnitPrice ?? raw.precoUpsell ?? fallback?.upsellUnitPrice);
  const detailsTitle=text(raw.detailsTitle ?? fallback?.detailsTitle,180)||undefined;
  const detailRaw=raw.detailsItems; const detailsItems=Array.isArray(detailRaw)?detailRaw.map(v=>text(v,180)).filter(Boolean):fallback?.detailsItems;
  const bundleRaw=raw.bundleItems ?? raw.itensCombo; const bundleItems=Array.isArray(bundleRaw)?bundleRaw.flatMap(v=>{const x=object(v),productId=text(x.productId??x.id,120);return productId?[{productId,quantity:Math.max(1,Math.trunc(Number(x.quantity??x.qtd)||1)),...(text(x.note,180)?{note:text(x.note,180)}:{})}]:[]}):fallback?.bundleItems;
  const includedExtras=text(raw.includedExtras ?? fallback?.includedExtras,600)||undefined;
  return { ...(fallback ?? { id, name, description, image, category, price, disponivel: true }), id, name, description, image, category, price,
    disponivel: bool(raw.disponivel ?? raw.available, fallback?.disponivel ?? true), ...(addonIds ? { addonIds } : {}),
    minAddonSelections: raw.minAddonSelections == null ? fallback?.minAddonSelections : Number(raw.minAddonSelections),
    maxAddonSelections: raw.maxAddonSelections == null ? fallback?.maxAddonSelections : Number(raw.maxAddonSelections),
    addonGroups: (raw.addonGroups === undefined ? fallback?.addonGroups : raw.addonGroups) as Product["addonGroups"],
    ...(detailsTitle?{detailsTitle}:{}), ...(detailsItems?{detailsItems}:{}), ...(bundleItems?{bundleItems}:{}), ...(includedExtras?{includedExtras}:{}), ...(upsellProductId?{upsellProductId}:{}), ...(upsellUnitPrice!==null?{upsellUnitPrice}:{}) };
}
export function remoteAddon(id: string, raw: Raw, fallback?: Addon): Addon | null {
  const price = finiteMoney(raw.price ?? raw.preco ?? fallback?.price);
  const name = text(raw.name ?? raw.nome ?? fallback?.name, 120);
  if (!id || !name || price === null) return null;
  return { id, name, price, disponivel: bool(raw.disponivel ?? raw.available, fallback?.disponivel ?? true) };
}
export function stripUndefinedOrderFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripUndefinedOrderFields);
  if (value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value)
      .filter(([, field]) => field !== undefined)
      .map(([key, field]) => [key, stripUndefinedOrderFields(field)]));
  }
  return value;
}

