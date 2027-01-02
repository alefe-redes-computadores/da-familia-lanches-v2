import type { Product } from "@/data/products";
import type { StoreSettings } from "./storeSchedule";
import { BUSINESS_CONTACT } from "./businessContact";
import { DEFAULT_STORE_PROFILE, type StoreProfile } from "./storeProfile";
import { SITE_ORIGIN,SITE_COVER } from "./publicSiteIdentity";
import { productHref } from "./productRoutes";
const weekdays=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"] as const;
const keys=["sun","mon","tue","wed","thu","fri","sat"] as const;
export function restaurantSchema(products:readonly Product[]=[],settings?:Pick<StoreSettings,"schedule"|"exceptions">,profile:StoreProfile=DEFAULT_STORE_PROFILE){
 const items=products.filter(p=>p.disponivel!==false&&Number.isFinite(p.price)&&p.price>=0);
 const groups=new Map<string,Product[]>();for(const p of items){const a=groups.get(p.category)||[];a.push(p);groups.set(p.category,a);}
 return {"@context":"https://schema.org","@type":"Restaurant","@id":SITE_ORIGIN+"/#restaurant",name:profile.name,url:SITE_ORIGIN,...(profile.description?{description:profile.description}:{}),image:[SITE_ORIGIN+SITE_COVER],telephone:"+"+BUSINESS_CONTACT.whatsappNumber,servesCuisine:["Hambúrgueres","Lanches","Combos"],address:{"@type":"PostalAddress",...(profile.cep?{postalCode:profile.cep}:{}),streetAddress:`${profile.street} - ${profile.district}`,addressLocality:profile.city,addressRegion:profile.state,addressCountry:"BR"},sameAs:[BUSINESS_CONTACT.instagramUrl],menu:SITE_ORIGIN,
 ...(items.length?{priceRange:"R$ "+Math.min(...items.map(p=>p.price)).toFixed(2)+"–"+Math.max(...items.map(p=>p.price)).toFixed(2),hasMenu:{"@type":"Menu",name:"Cardápio Da Família",url:SITE_ORIGIN,hasMenuSection:Array.from(groups,([name,ps])=>({"@type":"MenuSection",name,hasMenuItem:ps.map(p=>({"@type":"MenuItem",name:p.name,description:p.description,url:SITE_ORIGIN+productHref(p),offers:{"@type":"Offer",price:p.price.toFixed(2),priceCurrency:"BRL"}}))}))}}:{}),
 ...(settings?{openingHoursSpecification:keys.flatMap((key,index)=>{const d=settings.schedule[key];return d.enabled?[{"@type":"OpeningHoursSpecification",dayOfWeek:"https://schema.org/"+weekdays[index],opens:d.open,closes:d.close}]:[];})}:{})};
}
export function jsonLd(value:unknown){return JSON.stringify(value).replace(/</g,"\\u003c");}
