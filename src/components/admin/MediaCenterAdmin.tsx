"use client";
import { useEffect,useMemo,useState } from "react";
import { auth } from "@/lib/firebase";
import { CatalogImage } from "@/components/ui/CatalogImage";
import { RefreshCw,Search,ShieldCheck,Image as ImageIcon } from "lucide-react";
import styles from "./MediaCenterAdmin.module.css";
type Item={key:string;r2Keys:string[];github:boolean;references:number;review:string;retirementQueued:boolean};
type Inventory={complete:boolean;r2Available:boolean;githubAvailable:boolean;referenceComplete:boolean;retirementComplete:boolean;items:Item[]};
const raw="https://raw.githubusercontent.com/alefe-redes-computadores/da-familia-lanches-v2/dfl-media-storage-v1/public/img/";
export function MediaCenterAdmin(){
 const [data,setData]=useState<Inventory|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[query,setQuery]=useState(""),[filter,setFilter]=useState("all"),[limit,setLimit]=useState(24);
 const load=async()=>{setBusy(true);setError("");try{await auth.authStateReady();const user=auth.currentUser;if(!user)throw Error();const response=await fetch("/api/admin/media",{headers:{Authorization:"Bearer "+await user.getIdToken()},cache:"no-store"});const payload=await response.json();if(!response.ok||!payload.ok||!Array.isArray(payload.items))throw Error();setData(payload)}catch{setData(null);setError("Não foi possível consultar os provedores. Tente novamente.")}finally{setBusy(false)}};
 useEffect(()=>{void load()},[]);
 const items=useMemo(()=>data?.items.filter(item=>item.key.toLowerCase().includes(query.trim().toLowerCase())&&(filter==="all"||filter==="review"&&(item.review==="unreferenced-current"||item.retirementQueued)||filter==="missing"&&(!item.r2Keys.length||!item.github)))||[],[data,query,filter]);
 const stats=data?{both:data.items.filter(x=>x.github&&x.r2Keys.length).length,review:data.items.filter(x=>x.review==="unreferenced-current"||x.retirementQueued).length}:null;
 return <section className={styles.panel} aria-label="Central de mídia">
  <div className={styles.top}><div><span><ShieldCheck size={17}/> Mídia pública</span><h3>Biblioteca de imagens</h3><p>Onde cada imagem está guardada, onde é usada e o que vale revisar.</p></div><button type="button" disabled={busy} onClick={()=>void load()}><RefreshCw size={17}/> {busy?"Consultando…":"Atualizar"}</button></div>
  {error&&<p role="alert" className={styles.notice}>{error}</p>}
  {data&&stats&&<>
   <div className={styles.metrics}><div><small>Imagens</small><strong>{data.items.length}</strong></div><div><small>Com cópia de segurança</small><strong>{stats.both}</strong></div><div><small>Para revisar</small><strong>{stats.review}</strong></div></div>
   <details className={styles.notice}><summary style={{cursor:"pointer",fontWeight:800,minHeight:36,display:"flex",alignItems:"center"}}>{data.complete?"Inventário completo. Toque para ver os limites da leitura.":"Inventário parcial: não é possível afirmar ausência de cópias ou vínculos."}</summary><p>{data.complete?"Inventário atual completo nos provedores e nas coleções consultadas.":"Inventário parcial: não é possível afirmar ausência de cópias ou vínculos."} Estar guardada não prova que a cópia é idêntica. Pedidos antigos e backups podem usar a imagem; nada é apagado automaticamente.</p></details>
   <div className={styles.provider}><span>Armazenamento principal: {data.r2Available?"consultado":"indisponível"}</span><span>Cópia de segurança: {data.githubAvailable?"consultado":"indisponível"}</span><span>Aposentadoria de arquivos: {data.retirementComplete?"consultada":"desativada ou parcial"}</span></div>
   <label className={styles.search}><Search size={18}/><input placeholder="Buscar nome ou chave" value={query} onChange={e=>{setQuery(e.target.value);setLimit(24)}}/></label>
   <div className={styles.filters}>{[["all","Todas"],["review","Revisar"],["missing","Cópias ausentes ou desconhecidas"]].map(([key,label])=><button type="button" key={key} aria-pressed={filter===key} onClick={()=>{setFilter(key);setLimit(24)}}>{label}</button>)}</div>
   {!items.length&&<p>Nenhuma imagem corresponde aos filtros.</p>}
   <div className={styles.grid}>{items.slice(0,limit).map(item=><article key={item.key} className={styles.item}><div className={styles.thumb}>{item.github||item.r2Keys.length?<CatalogImage src={raw+item.key} alt="" sizes="100px"/>:<ImageIcon size={25}/>}</div><div><strong title={item.key}>{item.key.split("/")[1].replace(/-[a-f0-9]{64}\.webp$/,"")}</strong><small>{item.r2Keys.map(k=>k.split("/")[0]).join(", ")||item.key.split("/")[0]} · {item.references} vínculo(s) atual(is)</small><small>R2: {data.r2Available?(item.r2Keys.length?"presente":"não listado"):"?"} · GitHub: {data.githubAvailable?(item.github?"presente":"não listado"):"?"}</small><small>{item.retirementQueued?(item.references?"Retirada registrada · ainda em uso":"Retirada registrada · revisar retenção"):item.review==="unreferenced-current"?"Revisar retenção (não excluir)":"Preservar"}</small></div></article>)}</div>
   {items.length>limit&&<button type="button" onClick={()=>setLimit(n=>n+24)}>Mostrar mais ({items.length-limit})</button>}
  </>}
 </section>
}
