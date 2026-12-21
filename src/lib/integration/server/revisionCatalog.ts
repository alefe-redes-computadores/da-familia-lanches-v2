import type {Firestore,Transaction} from "firebase-admin/firestore";
import {products,type Product} from "@/data/products";
import {ADDONS} from "@/data/addons";
import {remoteProduct,remoteAddon,stripUndefinedOrderFields} from "@/lib/orderCatalogAuthority";
import {snapshotOrderBundleComponents} from "@/lib/integration/orderEvents";
import {validAddonSelection} from "@/lib/catalogAddonPolicy";
import {inspectProductSelections,productGroupConfiguration} from "@/lib/catalogModifierGroups";
import {addonQuantityEnabled,addonUnitsHaveRepeats,groupAddonUnits,ADDON_QUANTITY_CONTRACT_VERSION} from "@/lib/addonQuantity";
type Raw=Record<string,unknown>;
export type RevisionAddition={id:string;quantity:number;observation:string;addonIds:string[]};
const validId=(v:unknown):v is string=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,120}$/.test(v);
export function parseRevisionAdditions(value:unknown):RevisionAddition[]{
 if(value===undefined)return [];
 if(!Array.isArray(value)||value.length>20)throw Error("REVISION_INVALID");
 return value.map(x=>{
  if(!x||Object.keys(x).some(k=>!["id","quantity","observation","addonIds"].includes(k))||!validId(x.id)||!Number.isInteger(x.quantity)||x.quantity<1||x.quantity>30||
     typeof x.observation!=="string"||x.observation.length>300||!Array.isArray(x.addonIds)||x.addonIds.length>20||!x.addonIds.every(validId))throw Error("REVISION_INVALID");
  if(!addonQuantityEnabled(process.env)&&new Set(x.addonIds).size!==x.addonIds.length)throw Error("REVISION_INVALID");
  return {id:x.id,quantity:x.quantity,observation:x.observation.trim(),addonIds:x.addonIds};
 });
}
export async function resolveRevisionAdditions(db:Firestore,tx:Transaction,lines:RevisionAddition[]):Promise<Raw[]>{
 if(!lines.length)return [];
 const fallback=new Map(products.map(p=>[p.id,p]));
 const addonFallback=new Map(ADDONS.map(p=>[p.id,p]));
 const ids=[...new Set(lines.map(l=>l.id))];
 const addonIds=[...new Set(lines.flatMap(l=>l.addonIds))];
 const [ps,as]=await Promise.all([Promise.all(ids.map(id=>tx.get(db.collection("CatalogoProdutos").doc(id)))),Promise.all(addonIds.map(id=>tx.get(db.collection("CatalogoAdicionais").doc(id))))]);
 const catalog=new Map<string,Product>();
 for(const s of ps){const p=s.exists?remoteProduct(s.id,s.data()!,fallback.get(s.id)):fallback.get(s.id);if(p)catalog.set(s.id,p);}
 const childIds=[...new Set([...catalog.values()].flatMap(p=>(p.bundleItems??[]).map(i=>i.productId)))].filter(id=>!catalog.has(id));
 for(const s of await Promise.all(childIds.map(id=>tx.get(db.collection("CatalogoProdutos").doc(id))))){const p=s.exists?remoteProduct(s.id,s.data()!,fallback.get(s.id)):fallback.get(s.id);if(p)catalog.set(s.id,p);}
 const addonById=new Map(as.map(s=>[s.id,s.exists?remoteAddon(s.id,s.data()!,addonFallback.get(s.id)):addonFallback.get(s.id)]));
 return lines.map(line=>{
  const p=catalog.get(line.id);
  if(!p||p.disponivel===false||!validAddonSelection(p,line.addonIds.length)||!productGroupConfiguration(p).valid||!inspectProductSelections(p,line.addonIds,{allowRepeat:addonQuantityEnabled(process.env)}).valid)throw Error("REVISION_CATALOG_REVIEW");
  const selectedAddons=line.addonIds.map(id=>{
   const a=addonById.get(id);
   if(!a||a.disponivel===false||p.category==="bebidas"||p.addonIds&&!p.addonIds.includes(id))throw Error("REVISION_CATALOG_REVIEW");
   return {id:a.id,name:a.name,price:a.price};
  });
  const composition=snapshotOrderBundleComponents(p,[...catalog.values()],line.quantity);
  if(composition.compositionMissingCount>0)throw Error("REVISION_COMPOSITION_REVIEW");
  const price=p.price+selectedAddons.reduce((n,a)=>n+a.price,0);
  return stripUndefinedOrderFields({...p,...composition,quantity:line.quantity,price,selectedAddons,observation:line.observation,
   ...(addonUnitsHaveRepeats(selectedAddons)?{addonSelections:groupAddonUnits(selectedAddons),addonContractVersion:ADDON_QUANTITY_CONTRACT_VERSION}:{}),
   pricingSnapshot:{type:"catalog",catalogUnitPrice:p.price,chargedBasePrice:p.price,upsellSourceId:null},
   cartId:p.id+"|"+selectedAddons.map(a=>a.id).sort().join("-")+"|"+line.observation+"|regular"}) as Raw;
 });
}
