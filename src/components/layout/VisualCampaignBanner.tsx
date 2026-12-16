"use client";

import { useState } from "react";
import { resilientMediaSource, cdnReadCandidates } from "@/lib/mediaReference";
import { legacyMediaBackup, mediaFallbacks } from "@/lib/legacyMediaReference";
import { ArrowRight, ChevronDown, ChevronUp, Gift, Sparkles, TreePine } from "lucide-react";
import { useVisualCampaign } from "@/components/layout/VisualCampaignProvider";
import { CATALOG_SEARCH_EVENT } from "@/lib/catalogSearch";
import styles from "./VisualCampaignBanner.module.css";

export function VisualCampaignBanner({show=true}:{show?:boolean}){
 const campaign=useVisualCampaign();
 // R77: visitante pode recolher arte sazonal; CTA e campanha permanecem acessiveis.
 const [collapsedCampaign,setCollapsedCampaign]=useState<string|null>(null);
 const [failedPair,setFailedPair]=useState({pair:"",step:0});
 if(!campaign||!show||(!campaign.bannerDesktop&&!campaign.bannerMobile&&campaign.id!=="natal-da-familia-2026"&&campaign.appearance!=="banner"))return null;
 const collapsed=collapsedCampaign===campaign.id;
 const christmas=campaign.id==="natal-da-familia-2026";
 const scrollBehavior=():ScrollBehavior=>window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
 const activate=()=>{
  if(campaign.destination==="none")return;
  if(campaign.destination==="url"){
    if(campaign.destinationUrl.startsWith("/")&&!campaign.destinationUrl.startsWith("//"))window.location.assign(campaign.destinationUrl);
    return;
  }
  if(campaign.destination==="combos"){
    window.dispatchEvent(new CustomEvent(CATALOG_SEARCH_EVENT,{detail:"combo"}));
    document.getElementById("dfl-family-catalog")?.scrollIntoView({behavior:scrollBehavior(),block:"start"});
    return;
  }
  if(campaign.destination==="offers"){
    if(document.getElementById("dfl-family-offers"))window.dispatchEvent(new Event("dfl:campaign-offers-open"));
    else document.getElementById("dfl-family-catalog")?.scrollIntoView({behavior:scrollBehavior(),block:"start"});
    return;
  }
  document.getElementById("dfl-family-catalog")?.scrollIntoView({behavior:scrollBehavior(),block:"start"});
 };
 // R84: CTA fiel ao destino real. Evita "rolar para ofertas" sem ação clara.
 const fallbackCta=campaign.destination==="combos"?"Ver combos":campaign.destination==="offers"?"Ver ofertas":campaign.destination==="url"?"Conhecer": "Ver cardápio";
 const ctaText=/^(rolar (para )?(as )?ofertas|role para ofertas)$/i.test((campaign.cta||"").trim())?"Ver ofertas":campaign.cta?.trim()||fallbackCta;
 const pair=campaign.id+"|"+campaign.bannerDesktop+"|"+campaign.bannerMobile;
 const desktopSource=campaign.bannerDesktop||campaign.bannerMobile;
 const desktopBackup=legacyMediaBackup(desktopSource);
 const mobileBackup=legacyMediaBackup(campaign.bannerMobile);
 const desktops=cdnReadCandidates(mediaFallbacks(resilientMediaSource(desktopBackup),desktopBackup,desktopSource),desktopBackup).filter(Boolean);
 const mobiles=cdnReadCandidates(mediaFallbacks(resilientMediaSource(mobileBackup),mobileBackup,campaign.bannerMobile),mobileBackup).filter(Boolean);
 const step=failedPair.pair===pair?failedPair.step:0;
 const desktop=desktops[Math.min(step,desktops.length-1)];
 const mobile=mobiles[Math.min(step,mobiles.length-1)];
 // A plain SSR <img> may fail before React has attached its error handler.
 // Check the already-completed request on mount as well as subsequent errors.
 // A keyed picture isolates attempts; the functional guard ignores duplicate events.
 const advance=()=>{
   if(step>=Math.max(desktops.length,mobiles.length))return;
   setFailedPair(previous=>(previous.pair===pair?previous.step:0)===step?{pair,step:step+1}:previous);
 };
 const exhausted=step>=Math.max(desktops.length,mobiles.length);
 const fallback=<div className={styles.festive} data-christmas={christmas?"true":"false"}>
   <div className={styles.festiveCopy}><span className={styles.eyebrow}>{christmas?<TreePine size={15}/>:<Sparkles size={15}/>} DA FAMÍLIA LANCHES</span><strong>{campaign.headline}</strong><p>{campaign.subtitle||campaign.slogan}</p></div>
   <div className={styles.festiveArt} aria-hidden="true">{christmas?<><TreePine className={styles.tree} strokeWidth={1.15}/><img className={styles.foodArt} src="/img/bitela.webp" alt="" loading="eager" decoding="async" onError={e=>{e.currentTarget.hidden=true}}/><Gift className={styles.gift} strokeWidth={1.45}/><Sparkles className={styles.stars} strokeWidth={1.35}/></>:<Sparkles strokeWidth={1.2}/>}</div>
 </div>;
 const image=exhausted?fallback:<picture key={pair+"|"+step}>
   {mobile&&<source media="(max-width: 620px)" srcSet={mobile}/>}
   <img src={desktop} ref={node=>{if(node?.complete&&node.currentSrc&&node.naturalWidth===0)advance()}} onError={advance} width={1536} height={512} alt={`${campaign.publicName}. ${campaign.subtitle}`} loading="eager" fetchPriority="high" decoding="async"/>
 </picture>;
 return <section className={styles.wrap} aria-label={campaign.publicName} data-dfl-campaign-banner="true" data-collapsed={collapsed?"true":"false"}>
   {!collapsed && (campaign.destination==="none"?<div className={styles.media}>{image}</div>:<button type="button" className={styles.media} onClick={activate} aria-label={`${ctaText}: ${campaign.publicName}`}>{image}</button>)}
   <div className={styles.caption}>
     <div><span><Sparkles size={15} aria-hidden="true"/>{campaign.slogan||campaign.publicName}</span></div>
     <div className={styles.captionActions}><button type="button" className={styles.collapseToggle} aria-expanded={!collapsed} aria-label={collapsed?"Mostrar arte":"Recolher arte"} onClick={()=>setCollapsedCampaign(collapsed?null:campaign.id)}>{collapsed?<ChevronDown size={17}/>:<ChevronUp size={17}/>}</button>{campaign.destination!=="none"&&<button type="button" onClick={activate}>{ctaText}<ArrowRight size={17}/></button>}</div>
   </div>
 </section>;
}
