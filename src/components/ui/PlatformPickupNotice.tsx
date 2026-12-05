"use client";
import { useState } from "react";
import { ShoppingBag, Bike, ArrowUpRight, ChevronDown, MapPin } from "lucide-react";
import styles from "./PlatformPickupNotice.module.css";
const stores99=[
 {name:"Da Família Lanches",url:"https://oia.99app.com/dlp9/dR7KYG"},
 {name:"Da Família Lanches Premium",url:"https://oia.99app.com/dlp9/4K0zJq"},
];
export function PlatformPickupNotice({compact=false}:{compact?:boolean}){
 const [expanded,setExpanded]=useState(true);
 return <section className={styles.notice} data-compact={compact} aria-label="Atendimento somente retirada no Site">
   <div className={styles.heading}><span className={styles.icon}><ShoppingBag size={22}/></span><div><span className={styles.eyebrow}>ATENDIMENTO ESPECIAL</span><h2>Site somente para retirada</h2><p>Monte seu pedido normalmente e retire no balcão, sem taxa de entrega.</p></div></div>
   <div className={styles.divider}/>
   <button type="button" className={styles.disclosure} aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}><Bike size={18}/><span><strong>Prefere receber em casa?</strong><small>99Food · 2 lojas &nbsp; | &nbsp; Keeta · 1 loja</small></span><ChevronDown size={18} className={expanded?styles.rotated:""}/></button>
   {expanded&&<div className={styles.partners}>
     <div className={styles.partner}><div className={styles.partnerHeading}><span className={styles.brand99}>99<span>Food</span></span><small>2 lojas</small></div>{stores99.map(store=><a key={store.url} href={store.url} target="_blank" rel="noopener noreferrer"><span>{store.name}</span><ArrowUpRight size={16}/></a>)}</div>
     <div className={styles.partner}><div className={styles.partnerHeading}><span className={styles.brandKeeta}>Keeta</span><small>1 loja</small></div><a href="https://url-eu.mykeeta.com/holO5cUz" target="_blank" rel="noopener noreferrer"><span>Da Família Lanches</span><ArrowUpRight size={16}/></a></div>
   </div>}
   {!compact&&<div className={styles.foot}><MapPin size={14}/><span>Retirada no balcão · confira o horário de funcionamento</span></div>}
 </section>
}
