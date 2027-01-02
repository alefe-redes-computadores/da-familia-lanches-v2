import type { MetadataRoute } from "next";
import { publicSeoCatalog } from "@/lib/integration/server/publicSeoCatalog";
import { productHref } from "@/lib/productRoutes";
import { SITE_ORIGIN } from "@/lib/publicSiteIdentity";
export const dynamic="force-dynamic";
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
 const {products,verified}=await publicSeoCatalog();
 const urls=new Set([SITE_ORIGIN,SITE_ORIGIN+"/privacidade",SITE_ORIGIN+"/termos",SITE_ORIGIN+"/nossa-familia",...(verified?products.map(p=>SITE_ORIGIN+productHref(p)):[])]);
 return Array.from(urls,url=>({url,changeFrequency:url===SITE_ORIGIN?"daily":"weekly",priority:url===SITE_ORIGIN?1:0.7}));
}
