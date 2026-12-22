import type {CartItem} from "@/store/cart.store";
import type {Product} from "@/data/products";
import type {Addon} from "@/data/addons";
import {availableAddonsForProduct} from "@/lib/catalog";
import {allocateUpsellLines} from "@/lib/upsellEntitlement";
import {inspectProductSelections} from "@/lib/catalogModifierGroups";
import {inspectLegacyCartForUnitDraft} from "@/lib/comboUnitCartDraft";

export const cartCatalogSignature = (entries:readonly CartItem[]) => JSON.stringify(entries.map((item) => ({
      id: item.id, cartId: item.cartId, name: item.name, quantity: item.quantity, price: item.price,
      commercial:[item.category,item.description,item.detailsTitle,item.detailsItems,item.includedExtras,item.bundleItems,item.removableIngredients],
      upsellSourceId: item.upsellSourceId ?? "", observation: item.observation ?? "",
      addons: (item.selectedAddons ?? []).map((addon) => [addon.id, addon.name, addon.price]),
    })));

/** Shared, pure review of the local cart against published catalog facts.
 * Never alters storage or promotes draft prices to contracted prices. */
export function reconcileCartCatalog(items:CartItem[],catalogIndex:ReadonlyMap<string,Product>,allAddons:Addon[]){
 if(!items.length)return null;
    const byId = catalogIndex;
    const next = items.flatMap((item) => {
      const product = byId.get(item.id);
      if (!product || product.disponivel === false) return [];
      const allowed = new Map(availableAddonsForProduct(product, allAddons).map((addon) => [addon.id, addon]));
      const selectedAddons = (item.selectedAddons ?? []).flatMap((addon) => {
        const current = allowed.get(addon.id);
        return !current || current.disponivel === false ? [] : [current];
      });
      const addonsId = selectedAddons.map((addon) => addon.id).sort().join("-");
      const observation = (item.observation ?? "").trim();
      const source = item.upsellSourceId ? byId.get(item.upsellSourceId) : undefined;
      const validUpsell = Boolean(source && source.disponivel !== false && source.upsellProductId === product.id &&
        source.upsellUnitPrice != null && source.upsellUnitPrice >= 0 && source.upsellUnitPrice < product.price);
      const basePrice = validUpsell ? Number(source!.upsellUnitPrice) : Number(product.price);
      const commercialKey = validUpsell ? `upsell:${source!.id}` : "regular";
      return [{ ...product, cartId: `${product.id}|${addonsId}|${observation}|${commercialKey}`,
        quantity: item.quantity, selectedAddons, observation,
        price: basePrice + selectedAddons.reduce((sum, addon) => sum + Number(addon.price), 0),
        ...(validUpsell ? { upsellSourceId: source!.id } : {}) }];
    });
    const compactedRaw = Array.from(next.reduce((map, item) => {
      const previous = map.get(item.cartId);
      map.set(item.cartId, previous ? { ...item, quantity: Math.min(30,previous.quantity + item.quantity) } : item);
      return map;
    }, new Map<string, (typeof next)[number]>()).values());
    const compacted = allocateUpsellLines(compactedRaw);
    if (cartCatalogSignature(items) === cartCatalogSignature(compacted)) return null;
    const removedNames = [...new Set(items.filter((item) => {
      const oldQuantity = items.filter((old) => old.id === item.id && old.upsellSourceId === item.upsellSourceId)
        .reduce((sum, old) => sum + old.quantity, 0);
      const newQuantity = compacted.filter((updated) => updated.id === item.id && updated.upsellSourceId === item.upsellSourceId)
        .reduce((sum, updated) => sum + updated.quantity, 0);
      return newQuantity < oldQuantity;
    }).map((item) => item.name))];
    return { next: compacted, removedNames, originalSignature: cartCatalogSignature(items) };

}
export function confirmedCartSubtotal(items:CartItem[],products:readonly Product[],allAddons:Addon[],confirmed:boolean,allowRepeat:boolean):number|null{
 if(!confirmed||!inspectLegacyCartForUnitDraft(items).safe)return null;
 const index=new Map(products.map(p=>[p.id,p]));
 if(items.some(item=>{const product=index.get(item.id);return !product||product.disponivel!==true||!Number.isSafeInteger(item.quantity)||item.quantity<1||!Number.isFinite(item.price)||item.price<0||!inspectProductSelections(product,(item.selectedAddons??[]).map(a=>a.id),{allowRepeat}).valid;}))return null;
 if(reconcileCartCatalog(items,index,allAddons))return null;
 const cents=items.reduce((sum,item)=>sum+Math.round(item.price*100)*item.quantity,0);
 return Number.isSafeInteger(cents)?cents/100:null;
}
