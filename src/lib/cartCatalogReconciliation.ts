import { comboUnits, normalizeUnitAdditions, normalizeUnitRemovals } from "@/lib/comboRemovals";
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
      units: [item.unitRemovals ?? [], item.unitAdditions ?? []],
    })));

const brl=(value:number)=>`R$ ${value.toFixed(2).replace(".",",")}`;
const sorted=(list:readonly unknown[]|undefined)=>(list??[]).map(x=>typeof x==="string"?x.trim():JSON.stringify(x)).sort();

/** O que muda de verdade para quem compra. Texto, categoria, ordem de lista ou campo que o carrinho
 * antigo não guardava não pedem confirmação: são atualizados sozinhos. */
function customerChanges(item:CartItem,next:CartItem){
 const notes:string[]=[];
 const kept=new Set(next.selectedAddons.map(a=>a.id));
 const gone=(item.selectedAddons??[]).filter(a=>!kept.has(a.id)).map(a=>a.name);
 if(gone.length)notes.push(`${item.name}: ${gone.join(", ")} não está mais disponível.`);
 if(Math.round(item.price*100)!==Math.round(next.price*100))notes.push(`${item.name}: de ${brl(item.price)} para ${brl(next.price)}.`);
 const before=sorted(item.detailsItems),after=sorted(next.detailsItems);
 const bundleBefore=sorted(item.bundleItems),bundleAfter=sorted(next.bundleItems);
 if(before.length&&after.length&&before.join("|")!==after.join("|")){
  const left=before.filter(x=>!after.includes(x)),came=after.filter(x=>!before.includes(x));
  notes.push(`${item.name}: ${[left.length?`saiu ${left.join(", ")}`:"",came.length?`entrou ${came.join(", ")}`:""].filter(Boolean).join("; ")||"a composição mudou"}.`);
 } else if((bundleBefore.length&&bundleAfter.length&&bundleBefore.join("|")!==bundleAfter.join("|"))
   ||(item.includedExtras?.trim()&&next.includedExtras?.trim()&&item.includedExtras.trim()!==next.includedExtras.trim()))
  notes.push(`${item.name}: a composição mudou. Confira os detalhes do item.`);
 return notes;
}

/** Shared, pure review of the local cart against published catalog facts.
 * Never alters storage or promotes draft prices to contracted prices. */
export function reconcileCartCatalog(items:CartItem[],catalogIndex:ReadonlyMap<string,Product>,allAddons:Addon[]){
 if(!items.length)return null;
    const byId = catalogIndex;
    const changes: string[] = [];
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
      // As escolhas por lanche são do cliente: seguem na linha. Se o combo mudou e não cabem mais, ele precisa saber.
      const chose = Boolean(item.unitRemovals?.length || item.unitAdditions?.length);
      const units = chose ? comboUnits(product, [...byId.values()]) : [];
      const kept = new Set(selectedAddons.map((addon) => addon.id));
      const removals = chose ? normalizeUnitRemovals(units, item.unitRemovals ?? []) : null;
      const additions = chose ? normalizeUnitAdditions(units, (item.unitAdditions ?? []).map((choice) => ({ unit: choice.unit, added: choice.added.filter((id) => kept.has(id)) })), selectedAddons) : null;
      // Sem o combo inteiro no catálogo não dá para conferir: mantém como o cliente montou.
      const lost = chose && units.length > 0 && (!removals || !additions);
      if (lost) changes.push(`${item.name}: o combo mudou. Refaça as escolhas de cada lanche.`);
      const choices = !chose || lost ? {} : {
        ...(item.unitRemovals?.length ? { unitRemovals: removals ?? item.unitRemovals } : {}),
        ...(item.unitAdditions?.length ? { unitAdditions: additions ?? item.unitAdditions } : {}),
      };
      const updated = { ...product, ...choices, cartId: `${product.id}|${addonsId}|${observation}|${commercialKey}`,
        quantity: item.quantity, selectedAddons, observation,
        price: basePrice + selectedAddons.reduce((sum, addon) => sum + Number(addon.price), 0),
        ...(validUpsell ? { upsellSourceId: source!.id } : {}) };
      changes.push(...customerChanges(item, updated));
      return [updated];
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
    const total = (list: readonly CartItem[]) => list.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0);
    const units = (list: readonly CartItem[]) => list.reduce((sum, item) => sum + item.quantity, 0);
    if (removedNames.length) changes.unshift(`Saiu do pedido ou teve a quantidade ajustada: ${removedNames.join(", ")}.`);
    if (!changes.length && total(items) !== total(compacted)) changes.push("O valor de um item promocional mudou.");
    return { next: compacted, removedNames, originalSignature: cartCatalogSignature(items),
      changes: [...new Set(changes)], material: changes.length > 0 || units(items) !== units(compacted) };

}
export function confirmedCartSubtotal(items:CartItem[],products:readonly Product[],allAddons:Addon[],confirmed:boolean,allowRepeat:boolean):number|null{
 if(!confirmed||!inspectLegacyCartForUnitDraft(items).safe)return null;
 const index=new Map(products.map(p=>[p.id,p]));
 if(items.some(item=>{const product=index.get(item.id);return !product||product.disponivel!==true||!Number.isSafeInteger(item.quantity)||item.quantity<1||!Number.isFinite(item.price)||item.price<0||!inspectProductSelections(product,(item.selectedAddons??[]).map(a=>a.id),{allowRepeat}).valid;}))return null;
 if(reconcileCartCatalog(items,index,allAddons)?.material)return null;
 const cents=items.reduce((sum,item)=>sum+Math.round(item.price*100)*item.quantity,0);
 return Number.isSafeInteger(cents)?cents/100:null;
}
