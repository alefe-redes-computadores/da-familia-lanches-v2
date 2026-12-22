"use client";
import { useId, useState } from "react";
import { ShoppingBag, Bike, ArrowUpRight, ChevronDown, MapPin } from "lucide-react";
import { channelById, channelState, type ChannelId } from "@/lib/officialChannels";
import { useOfficialChannels } from "@/hooks/useOfficialChannels";
import { sendCampaignEvent } from "@/lib/commercialLinks";
import { channelCode } from "@/lib/channelRoutes";
import styles from "./PlatformPickupNotice.module.css";
const stores99:Array<{id:ChannelId;name:string}>=[
 {id:"food99-normal",name:"Da Família Lanches"},
 {id:"food99-premium",name:"Da Família Lanches Premium"},
];
export function PlatformPickupNotice({compact=false,initiallyCollapsed=false,isOpen,schedulingAvailable}:{compact?:boolean;initiallyCollapsed?:boolean;isOpen?:boolean;schedulingAvailable?:boolean}){
 const [expanded,setExpanded]=useState(!initiallyCollapsed);
 const partnersId=useId();
 const channels=useOfficialChannels();
 // Disponibilidade vem da Central de canais (Admin); o Site não verifica plataformas externas.
 const view=(id:ChannelId)=>{const c=channelById(channels,id);if(!c?.url||channelState(c)==="disabled")return null;return {url:c.url,paused:channelState(c)==="unavailable",note:c.note};};
 const stores99Visible=stores99.flatMap(store=>{const v=view(store.id);return v?[{...store,...v}]:[];});
 const keeta=view("keeta");
 const summary=[stores99Visible.length?`99Food · ${stores99Visible.length} ${stores99Visible.length===1?"loja":"lojas"}`:"",keeta?"Keeta · 1 loja":""].filter(Boolean).join(" / ");
 return <section className={styles.notice} data-compact={compact} aria-label="Atendimento somente retirada no Site">
   <div className={styles.heading}><span className={styles.icon}><ShoppingBag size={22}/></span><div><span className={styles.eyebrow}>Atendimento especial</span><h2>Site somente para retirada</h2><p>{isOpen===true?"Aberto agora · peça sem taxa e retire no balcão.":isOpen===false?(schedulingAvailable===true?"Fechado agora · monte e agende sua retirada.":"Fechado agora · consulte os horários de retirada."):"Monte seu pedido normalmente e retire no balcão, sem taxa de entrega."}</p></div></div>
   {summary&&<div className={styles.divider}/>}
   {summary&&<button type="button" className={styles.disclosure} aria-expanded={expanded} aria-controls={partnersId} onClick={()=>setExpanded(v=>!v)}><Bike size={18}/><span><strong>Prefere receber em casa?</strong><small>{summary}</small></span><ChevronDown size={18} className={expanded?styles.rotated:""}/></button>}
   {summary&&expanded&&<div id={partnersId} className={styles.partners}>
     {stores99Visible.length>0&&<div className={styles.partner}><div className={styles.partnerHeading}><span className={styles.brand99}>99<span>Food</span></span><small>{stores99Visible.length} {stores99Visible.length===1?"loja":"lojas"}</small></div>{stores99Visible.map(store=>store.paused
       ?<span key={store.id} className={styles.paused} aria-disabled="true"><span>{store.name}</span><small>{store.note||"Indisponível por enquanto"}</small></span>
       :<a key={store.id} href={store.url} onClick={()=>sendCampaignEvent(channelCode(store.id),"view")} aria-label={`Pedir no 99Food: ${store.name}`} target="_blank" rel="noopener noreferrer"><span>{store.name}</span><ArrowUpRight size={16}/></a>)}</div>}
     {keeta&&<div className={`${styles.partner} ${styles.keeta}`}><div className={styles.partnerHeading}><span className={styles.brandKeeta}>Keeta</span><small>Unidade Da Família</small></div>{keeta.paused
       ?<span className={styles.paused} aria-disabled="true"><span>Da Família Lanches</span><small>{keeta.note||"Indisponível por enquanto"}</small></span>
       :<a href={keeta.url} onClick={()=>sendCampaignEvent(channelCode("keeta"),"view")} aria-label="Pedir na Keeta: Da Família Lanches" target="_blank" rel="noopener noreferrer"><span>Da Família Lanches</span><ArrowUpRight size={16}/></a>}</div>}
   </div>}
   {!compact&&<div className={styles.foot}><MapPin size={14}/><span>Retirada no balcão · confira o horário de funcionamento</span></div>}
 </section>
}
