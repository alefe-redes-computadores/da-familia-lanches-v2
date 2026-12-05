"use client";
import { useId, useState } from "react";
import { ShoppingBag, Bike, ArrowUpRight, ChevronDown, MapPin } from "lucide-react";
import styles from "./PlatformPickupNotice.module.css";
const stores99=[
 {name:"Da Família Lanches",url:"https://oia.99app.com/dlp9/4K0zJq"},
 {name:"Da Família Lanches Premium",url:"https://oia.99app.com/dlp9/dR7KYG"},
];
export function PlatformPickupNotice({compact=false,initiallyCollapsed=false,isOpen,schedulingAvailable}:{compact?:boolean;initiallyCollapsed?:boolean;isOpen?:boolean;schedulingAvailable?:boolean}){
 const [expanded,setExpanded]=useState(!initiallyCollapsed);
 const partnersId=useId();
 return <section className={styles.notice} data-compact={compact} aria-label="Atendimento somente retirada no Site">
   <div className={styles.heading}><span className={styles.icon}><ShoppingBag size={22}/></span><div><span className={styles.eyebrow}>ATENDIMENTO ESPECIAL</span><h2>Site somente para retirada</h2><p>{isOpen===true?"Aberto agora · peça sem taxa e retire no balcão.":isOpen===false?(schedulingAvailable===true?"Fechado agora · monte e agende sua retirada.":"Fechado agora · consulte os horários de retirada."):"Monte seu pedido normalmente e retire no balcão, sem taxa de entrega."}</p></div></div>
   <div className={styles.divider}/>
   <button type="button" className={styles.disclosure} aria-expanded={expanded} aria-controls={partnersId} onClick={()=>setExpanded(v=>!v)}><Bike size={18}/><span><strong>Prefere receber em casa?</strong><small>99Food · 2 lojas / Keeta · 1 loja</small></span><ChevronDown size={18} className={expanded?styles.rotated:""}/></button>
   {expanded&&<div id={partnersId} className={styles.partners}>
     <div className={styles.partner}><div className={styles.partnerHeading}><span className={styles.brand99}>99<span>Food</span></span><small>2 lojas</small></div>{stores99.map(store=><a key={store.url} href={store.url} aria-label={`Pedir no 99Food: ${store.name}`} target="_blank" rel="noopener noreferrer"><span>{store.name}</span><ArrowUpRight size={16}/></a>)}</div>
     <div className={`${styles.partner} ${styles.keeta}`}><div className={styles.partnerHeading}><span className={styles.brandKeeta}>Keeta</span><small>Unidade Da Família</small></div><a href="https://url-eu.mykeeta.com/holO5cUz" aria-label="Pedir na Keeta: Da Família Lanches" target="_blank" rel="noopener noreferrer"><span>Da Família Lanches</span><ArrowUpRight size={16}/></a></div>
   </div>}
   {!compact&&<div className={styles.foot}><MapPin size={14}/><span>Retirada no balcão · confira o horário de funcionamento</span></div>}
 </section>
}
