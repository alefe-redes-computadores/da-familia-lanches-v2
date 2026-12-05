import "server-only";
import { unstable_cache } from "next/cache";
import { adminDb } from "@/lib/integration/server/admin";
import { products as fallback } from "@/data/products";
import { mergeProducts,normalizeRemoteProductRecord } from "@/lib/catalog";
import { mergeCategories,normalizeRemoteCategoryRecord } from "@/lib/catalogCategories";
import type { Product } from "@/data/products";
import type { CatalogCategory } from "@/lib/catalogCategories";
const read=unstable_cache(async()=>{
 const snapshot=await adminDb.doc("public_materialized/catalog_v1").get();
 const data=snapshot.data();
 if(!snapshot.exists||!Array.isArray(data?.products)||!Array.isArray(data?.categories)||!Number.isFinite(Date.parse(data.generatedAt))||Date.now()-Date.parse(data.generatedAt)>3600_000)throw Error("CATALOG_STALE");
 const products=mergeProducts(data.products.map((r:{id:string;data:Record<string,unknown>})=>normalizeRemoteProductRecord(r.id,r.data)).filter((p:Product|null):p is Product=>Boolean(p)));
 const categories=mergeCategories(data.categories.map((r:{id:string;data:Record<string,unknown>})=>normalizeRemoteCategoryRecord(r.id,r.data)).filter((c:CatalogCategory|null):c is CatalogCategory=>Boolean(c)));
 const allowed=new Set(categories.filter(c=>c.active).map(c=>c.id));
 return products.filter(p=>p.disponivel!==false&&allowed.has(p.category));
},["seo-catalog-v1"],{revalidate:300,tags:["public-catalog"]});
export async function publicSeoCatalog(){try{return {products:await read(),verified:true};}catch{return {products:fallback.filter(p=>p.disponivel!==false),verified:false};}}
