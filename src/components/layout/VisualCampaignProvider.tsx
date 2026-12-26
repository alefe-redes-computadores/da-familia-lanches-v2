"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { brazilClock, brazilDate, chooseVisualCampaign, normalizeCampaignList, campaignForDisplay,campaignAppearance, type VisualCampaign } from "@/lib/visualCampaigns";

import { VisualCampaignContext, useVisualCampaign } from "@/components/layout/visualCampaignContext";
const DateContext=createContext("");
const SettledContext=createContext(false);
const CACHE_KEY="dfl-visual-campaigns-r103";
import { SITE_TITLE } from "@/lib/publicSiteIdentity";
const BASE_TITLE=SITE_TITLE;

function readCached(){
 try{
  const raw=sessionStorage.getItem(CACHE_KEY);
  if(!raw)return null;
  const data=JSON.parse(raw) as {until?:number;items?:unknown};
  return typeof data.until==="number"&&Number.isFinite(data.until)&&data.until>Date.now()&&data.until<=Date.now()+120000?{until:data.until,items:normalizeCampaignList(data.items)}:null;
 }catch{return null;}
}
function millisecondsToNextBrazilMidnight(){
 const today=brazilDate();
 const next=new Date(`${today}T12:00:00Z`);
 next.setUTCDate(next.getUTCDate()+1);
 const iso=next.toISOString().slice(0,10);
 return Math.max(500,Date.parse(`${iso}T03:00:02Z`)-Date.now());
}

export function VisualCampaignProvider({children}:{children:ReactNode}){
 const pathname=usePathname();
 // Nunca ativar campanha antes de ler a configuração real: evita exibir uma promoção pausada.
 const [items,setItems]=useState<VisualCampaign[]>([]);
 const [settled,setSettled]=useState(false);
 const [today,setToday]=useState(()=>brazilDate());
 // O relógio (São Paulo) só importa para campanhas com horário marcado.
 const [clock,setClock]=useState(()=>brazilClock());
 useEffect(()=>{const tick=window.setInterval(()=>setClock(brazilClock()),30000);return()=>window.clearInterval(tick)},[]);
 const active=useMemo(()=>campaignForDisplay(chooseVisualCampaign(items,today,clock)),[items,today,clock]);
 useEffect(()=>{
   let mounted=true;
   const cache=readCached();
   let validUntil=cache?.until??0;
   let expiryTimer:number|undefined;
   let inflight=false;
   const clearStale=()=>{if(mounted&&Date.now()>=validUntil)setItems([]);};
   const armExpiry=()=>{if(expiryTimer!==undefined)window.clearTimeout(expiryTimer);expiryTimer=window.setTimeout(clearStale,Math.max(0,validUntil-Date.now())+5);};
   if(cache){setItems(cache.items);armExpiry();setSettled(true);}
   const refresh=async()=>{
     if(!mounted||inflight)return;
     inflight=true;
     try{
       const response=await fetch("/api/public/visual-campaigns",{headers:{accept:"application/json"},cache:"no-store"});
       if(!response.ok)throw Error("CAMPAIGN_FETCH_UNAVAILABLE");
       const data=await response.json() as {items?:unknown};
       const list=normalizeCampaignList(data.items);
       if(!mounted)return;
       validUntil=Date.now()+120000;
       setItems(list);setSettled(true);armExpiry();
       try{sessionStorage.setItem(CACHE_KEY,JSON.stringify({until:validUntil,items:list}));}catch{/* valid response remains authoritative */}
     }catch{clearStale();setSettled(true);}finally{inflight=false;}
   };
   void refresh();
   const visible=()=>{if(document.visibilityState==="visible"){
     setToday(brazilDate());clearStale();void refresh();
   }};
   document.addEventListener("visibilitychange",visible);
   const timer=window.setInterval(()=>{if(document.visibilityState==="visible"){setToday(brazilDate());clearStale();void refresh();}},120000);
   return()=>{mounted=false;window.clearInterval(timer);if(expiryTimer!==undefined)window.clearTimeout(expiryTimer);document.removeEventListener("visibilitychange",visible)};
 },[]);
 useEffect(()=>{
   const timeout=window.setTimeout(()=>setToday(brazilDate()),millisecondsToNextBrazilMidnight());
   return()=>window.clearTimeout(timeout);
 },[today]);
 useEffect(()=>{
   const root=document.documentElement;
   const keys=["background","surface","text","muted","accent","accentText","button","buttonText","badge","badgeText"] as const;
   const scopes=["header","home","offers","catalog","checkout","footer"] as const;
   if(active){
     root.dataset.dflCampaign=active.id;
     root.dataset.dflCampaignAppearance=campaignAppearance(active);
     for(const key of keys)root.style.setProperty(`--dfl-campaign-${key}`,active.palette[key]);
   }else {delete root.dataset.dflCampaign;delete root.dataset.dflCampaignAppearance;}
   for(const scope of scopes){
     const attr=`dflCampaign${scope.charAt(0).toUpperCase()}${scope.slice(1)}` as keyof DOMStringMap;
     if(active?.scopes.includes(scope)&&campaignAppearance(active)!=="banner")root.dataset[attr]="true";else delete root.dataset[attr];
   }
   return()=>{
     delete root.dataset.dflCampaign;
     delete root.dataset.dflCampaignAppearance;
     for(const scope of scopes)delete root.dataset[`dflCampaign${scope.charAt(0).toUpperCase()}${scope.slice(1)}` as keyof DOMStringMap];
     for(const key of keys)root.style.removeProperty(`--dfl-campaign-${key}`);
   };
 },[active]);
 useEffect(()=>{
   if(pathname!=="/")return;
   // Apenas o título da Home; páginas de produto continuam com seus metadados.
   const title=campaignAppearance(active)==="banner"?BASE_TITLE:active?.seoTitle||BASE_TITLE;
   document.title=title;
   // Espelho apenas no navegador; a metadata SSR padrão segue preservada.
   const meta=document.head.querySelector<HTMLMetaElement>('meta[name="description"]');
   const oldDescription=meta?.content;
   if(meta&&active?.seoDescription&&campaignAppearance(active)!=="banner")meta.content=active.seoDescription;
   return()=>{if(document.title===title)document.title=BASE_TITLE;if(meta&&oldDescription!==undefined)meta.content=oldDescription};
 },[pathname,active]);
 return <SettledContext.Provider value={settled}><DateContext.Provider value={today}><VisualCampaignContext.Provider value={active}>{children}</VisualCampaignContext.Provider></DateContext.Provider></SettledContext.Provider>;
}
export { useVisualCampaign };

export type CampaignSeed = { items: VisualCampaign[]; today: string; clock: string };
/** Campanha lida pelo servidor junto com o cardápio: a vitrine já nasce no HTML, sem esperar o navegador consultar.
 * Assim que o provedor confirma a leitura do próprio navegador, é ele que vale. */
export function SeededVisualCampaign({ seed, children }: { seed: CampaignSeed | null; children: ReactNode }) {
  const active = useVisualCampaign(), settled = useContext(SettledContext), date = useContext(DateContext);
  const seeded = useMemo(() => seed ? campaignForDisplay(chooseVisualCampaign(normalizeCampaignList(seed.items), seed.today, seed.clock)) : null, [seed]);
  const useSeed = !settled && Boolean(seed);
  return <SettledContext.Provider value={settled || useSeed}><DateContext.Provider value={useSeed ? seed!.today : date}><VisualCampaignContext.Provider value={useSeed ? seeded : active}>{children}</VisualCampaignContext.Provider></DateContext.Provider></SettledContext.Provider>;
}
export function useVisualCampaignSettled(){return useContext(SettledContext);}
export function useVisualCampaignDate(){return useContext(DateContext)||brazilDate();}

export function campaignMatchesCatalogOffer(c:VisualCampaign, products:ReadonlyArray<{name:string;price:number;disponivel?:boolean}>):boolean{
 if(!c.requiredOfferName)return true;
 const clean=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const name=clean(c.requiredOfferName);
 return products.some(p=>p.disponivel!==false&&clean(p.name).includes(name)&&
   (c.requiredOfferPrice===null||Math.abs(p.price-c.requiredOfferPrice)<.005));
}
