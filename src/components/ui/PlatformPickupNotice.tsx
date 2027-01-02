"use client";
import { useId, useState } from "react";
import { ShoppingBag, Bike, ChevronDown, MapPin } from "lucide-react";
import { groupPlatforms } from "@/lib/officialChannels";
import { PlatformChannels } from "@/components/ui/PlatformChannels";
import { useOfficialChannels } from "@/hooks/useOfficialChannels";
import styles from "./PlatformPickupNotice.module.css";
export function PlatformPickupNotice({compact=false,initiallyCollapsed=false,isOpen,schedulingAvailable}:{compact?:boolean;initiallyCollapsed?:boolean;isOpen?:boolean;schedulingAvailable?:boolean}){
 const [expanded,setExpanded]=useState(!initiallyCollapsed);
 const partnersId=useId();
 const channels=useOfficialChannels();
 // Disponibilidade vem da Central de canais (Admin); o Site não verifica plataformas externas.
 const groups=groupPlatforms(channels).filter(group=>group.key==="99food"||group.key==="keeta");
 const summary=groups.map(group=>`${group.name} · ${group.stores.length} ${group.stores.length===1?"loja":"lojas"}`).join(" / ");
 return <section className={styles.notice} data-compact={compact} aria-label="Atendimento somente retirada no Site">
   <div className={styles.heading}><span className={styles.icon}><ShoppingBag size={22}/></span><div><span className={styles.eyebrow}>Atendimento especial</span><h2>Site somente para retirada</h2><p>{isOpen===true?"Aberto agora · peça sem taxa e retire no balcão.":isOpen===false?(schedulingAvailable===true?"Fechado agora · monte e agende sua retirada.":"Fechado agora · consulte os horários de retirada."):"Monte seu pedido normalmente e retire no balcão, sem taxa de entrega."}</p></div></div>
   {summary&&<div className={styles.divider}/>}
   {summary&&<button type="button" className={styles.disclosure} aria-expanded={expanded} aria-controls={partnersId} onClick={()=>setExpanded(v=>!v)}><Bike size={18}/><span><strong>Prefere receber em casa?</strong><small>{summary}</small></span><ChevronDown size={18} className={expanded?styles.rotated:""}/></button>}
   {summary&&expanded&&<div id={partnersId} className={styles.partners}><PlatformChannels groups={groups}/></div>}
   {!compact&&<div className={styles.foot}><MapPin size={14}/><span>Retirada no balcão · confira o horário de funcionamento</span></div>}
 </section>
}
