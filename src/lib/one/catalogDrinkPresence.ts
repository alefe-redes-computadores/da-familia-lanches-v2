import type { Product } from "@/data/products";
import type { CartItem } from "@/store/cart.store";
import { bundleEvidence } from "@/lib/one/bundleEvidence";
import { drinksMentioned } from "@/lib/comboDrinkCheck";

export type DrinkPresence = "confirmed" | "absent" | "uncertain";
const norm=(v:unknown)=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const drinkRx=/\b(bebidas?|refrigerantes?|refri|kuat|coca|guarana|suco|agua|fanta|sprite|pepsi|del\s*valle|schweppes)\b/;
const foodRx=/\b(combo|lanche|sanduiche|hamburguer|burger|lanches|tradicionais|artesanais|porcoes|promocoes|combos)\b/;
export function isCatalogDrink(p:Product):boolean {
 if(p.bundleItems?.length)return false;
 if(/\b(bebidas?|refrigerantes?|sucos?|aguas?|drinks?)\b/.test(norm(p.category)))return true;
 return !foodRx.test(norm(p.category+" "+p.name))&&drinkRx.test(norm(p.name));
}
// A legacy commercial mention may suppress an intrusive suggestion, but never establishes
// an operational component. Explicit absence cannot be confused with advertised inclusion.
function mentionsDrink(p:Product):boolean {
 const text=norm([p.name,...(p.detailsItems??[]),p.includedExtras??"",p.description??""].join(" , ")).replace(/\b(?:sem|nao acompanha|nao inclui)\s+(?:(?:um|uma|o|a)\s+)?(?:bebidas?|refrigerantes?|refri|coca|fanta|kuat|guarana|sprite|del\s*valle|pepsi|schweppes|suco|agua)(?:\s*\d+(?:[.,]\d+)?\s*(?:ml|l))?\b/g,"");
 return drinksMentioned(p).length>0||drinkRx.test(text);
}
export function catalogDrinkPresence(roots:readonly Product[],byId:ReadonlyMap<string,Product>):DrinkPresence {
 let uncertain=false;
 for(const root of roots){
  const owner=byId.get(root.id);
  if(!owner){uncertain=true;continue;}
  if(isCatalogDrink(owner))return "confirmed";
  const evidence=bundleEvidence(owner,byId);
  if(!evidence.complete)uncertain=true;
  // Text-only combo without registered components: reject the absence claim.
  if(!owner.bundleItems?.length&&/\b(combo|promocoes|combos)\b/.test(norm(owner.category+" "+owner.name)))uncertain=true;
  for(const id of evidence.ids){
    const child=byId.get(id);
    if(child&&isCatalogDrink(child)&&child.disponivel!==false)return "confirmed";
    if(child&&mentionsDrink(child))uncertain=true;
  }
  if(mentionsDrink(owner))uncertain=true;
 }
 return uncertain?"uncertain":"absent";
}
export function cartContainsCatalogDrink(roots:readonly CartItem[],byId:ReadonlyMap<string,Product>):DrinkPresence {
 return catalogDrinkPresence(roots,byId);
}
