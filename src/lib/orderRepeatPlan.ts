import {clientAddonQuantityEnabled} from "@/lib/addonQuantity";
import type {Product} from "@/data/products";
import type {Addon} from "@/data/addons";
import type {CartItem} from "@/store/cart.store";
import {getOrderItems,normalizeText} from "@/lib/orderCompat";
import {availableAddonsForProduct} from "@/lib/catalog";
import {inspectProductSelections} from "@/lib/catalogModifierGroups";
import {comboUnits,describeUnitChoices,normalizeUnitAdditions,normalizeUnitRemovals} from "@/lib/comboRemovals";
import type {CompatOrderItem} from "@/lib/orderCompat";
export const cartSignature=(items:readonly CartItem[])=>JSON.stringify(items);
const uniqueByName=<T extends {name:string}>(rows:readonly T[],name:string)=>{const matches=rows.filter(row=>normalizeText(row.name)===normalizeText(name));return matches.length===1?matches[0]:undefined};
/** As escolhas por lanche só se repetem se o combo de hoje for o mesmo e disser a mesma coisa; senão o cliente monta de novo.
 * Nada é redistribuído por conta própria. */
function unitChoicesOf(item:CompatOrderItem,product:Product,products:Product[],selections:Addon[]){
 const removals=item.unitRemovals??[],additions=item.unitAdditions??[];
 const units=comboUnits(product,products);
 if(units.length>1&&selections.length&&!product.addonGroups?.length&&clientAddonQuantityEnabled()&&additions.reduce((s,c)=>s+c.added.length,0)!==selections.length)return null;
 if(!removals.length&&!additions.length)return{};
 const same=[...removals,...additions].every(choice=>!choice.productId||units[choice.unit-1]?.productId===choice.productId);
 const unitRemovals=normalizeUnitRemovals(units,removals.map(({unit,removed})=>({unit,removed})));
 const unitAdditions=normalizeUnitAdditions(units,additions.map(({unit,added})=>({unit,added})),selections);
 if(!same||!unitRemovals||!unitAdditions||!item.observation.startsWith(describeUnitChoices(units,unitRemovals,unitAdditions,selections)))return null;
 return{...(unitRemovals.length?{unitRemovals}:{}),...(unitAdditions.length?{unitAdditions}:{})};
}
export function planOrderRepeat(order:unknown,products:Product[],addons:Addon[]){
 const source=getOrderItems(order),rows=new Map<string,CartItem>(),omitted:string[]=[],changed:string[]=[];
 for(const item of source){
  const product=item.id?products.find(p=>p.id===item.id):uniqueByName(products,item.name);
  if(!product||product.disponivel===false){omitted.push(item.name);continue}
  const allowed=availableAddonsForProduct(product,addons);
  const selections=item.selectedAddons.flatMap(a=>{const match=a.id.startsWith("legacy-")?uniqueByName(allowed,a.name):allowed.find(x=>x.id===a.id);return match?[match]:[]});
  if(!inspectProductSelections(product,selections.map(a=>a.id),{allowRepeat:clientAddonQuantityEnabled()}).valid){omitted.push(item.name);continue}
  const price=Number(product.price)+selections.reduce((s,a)=>s+Number(a.price),0);
  if(!Number.isFinite(price)||price<0){omitted.push(item.name);continue}
  const choices=unitChoicesOf(item,product,products,selections);
  if(!choices){omitted.push(item.name+" (monte de novo para escolher lanche por lanche)");continue}
  const cartId=product.id+"|"+selections.map(a=>a.id).sort().join("-")+"|"+item.observation.trim()+"|regular";
  const old=rows.get(cartId),quantity=Math.min(30,(old?.quantity??0)+item.quantity);
  if(selections.length!==item.selectedAddons.length||Math.round(price*100)!==Math.round(item.price*100)||quantity<(old?.quantity??0)+item.quantity)changed.push(item.name);
  rows.set(cartId,{...product,cartId,quantity,price,selectedAddons:selections,observation:item.observation,...choices});
 }
 const items=[...rows.values()],total=items.reduce((sum,i)=>sum+i.price*i.quantity,0);
 return{items,total,omitted,changed,signature:JSON.stringify([cartSignature(items),omitted,changed])};
}
export function repeatPlanDescription(plan:ReturnType<typeof planOrderRepeat>,cartCount:number){
 const details=[cartCount>0?"A sacola atual será substituída.":"Montaremos uma nova sacola com os itens disponíveis.",plan.omitted.length?"Não incluídos: "+plan.omitted.join(", ")+".":"",plan.changed.length?"Preço, opções ou quantidade alterados: "+plan.changed.join(", ")+".":"","Total dos itens: "+plan.total.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})+". Frete e benefícios serão conferidos no checkout."];
 return details.filter(Boolean).join(" ");
}
