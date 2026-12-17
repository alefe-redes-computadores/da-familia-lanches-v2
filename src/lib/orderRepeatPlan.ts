import {clientAddonQuantityEnabled} from "@/lib/addonQuantity";
import type {Product} from "@/data/products";
import type {Addon} from "@/data/addons";
import type {CartItem} from "@/store/cart.store";
import {getOrderItems,normalizeText} from "@/lib/orderCompat";
import {availableAddonsForProduct} from "@/lib/catalog";
import {inspectProductSelections} from "@/lib/catalogModifierGroups";
export const cartSignature=(items:readonly CartItem[])=>JSON.stringify(items);
const uniqueByName=<T extends {name:string}>(rows:readonly T[],name:string)=>{const matches=rows.filter(row=>normalizeText(row.name)===normalizeText(name));return matches.length===1?matches[0]:undefined};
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
  const cartId=product.id+"|"+selections.map(a=>a.id).sort().join("-")+"|"+item.observation.trim()+"|regular";
  const old=rows.get(cartId),quantity=Math.min(30,(old?.quantity??0)+item.quantity);
  if(selections.length!==item.selectedAddons.length||Math.round(price*100)!==Math.round(item.price*100)||quantity<(old?.quantity??0)+item.quantity)changed.push(item.name);
  rows.set(cartId,{...product,cartId,quantity,price,selectedAddons:selections,observation:item.observation});
 }
 const items=[...rows.values()],total=items.reduce((sum,i)=>sum+i.price*i.quantity,0);
 return{items,total,omitted,changed,signature:JSON.stringify([cartSignature(items),omitted,changed])};
}
export function repeatPlanDescription(plan:ReturnType<typeof planOrderRepeat>,cartCount:number){
 const details=[cartCount>0?"O carrinho atual será substituído.":"Montaremos um novo carrinho com os itens disponíveis.",plan.omitted.length?"Não incluídos: "+plan.omitted.join(", ")+".":"",plan.changed.length?"Preço, opções ou quantidade alterados: "+plan.changed.join(", ")+".":"","Total dos itens: "+plan.total.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})+". Frete e benefícios serão conferidos no checkout."];
 return details.filter(Boolean).join(" ");
}
