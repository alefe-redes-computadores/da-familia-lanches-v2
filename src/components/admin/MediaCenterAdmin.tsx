"use client";
import { DflNotice } from "@/components/ui/DflNotice";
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
 const itemName=(key:string)=>(key.split("/")[1]||key).replace(/-[a-f0-9]{64}\.webp$/,"").replace(/\.webp$/,"");
 const itemState=(item:Item)=>item.retirementQueued?(item.references?{tone:"warn",label:"Retirada registrada · em uso"}:{tone:"warn",label:"Retirada registrada · revisar"}):item.review==="unreferenced-current"?{tone:"warn",label:"Revisar retenção"}:item.references?{tone:"ok",label:`Em uso · ${item.references}`}:{tone:"idle",label:"Preservar"};
 const copyState=(item:Item)=>!data?"":!data.r2Available||!data.githubAvailable?"Cópia: não consultada":item.r2Keys.length&&item.github?"Cópia de segurança ok":"Cópia de segurança faltando";
 const providers:Array<[string,boolean,string]>=data?[["Armazenamento principal",data.r2Available,data.r2Available?"consultado":"indisponível"],["Cópia de segurança",data.githubAvailable,data.githubAvailable?"consultada":"indisponível"],["Aposentadoria de arquivos",data.retirementComplete,data.retirementComplete?"consultada":"desativada ou parcial"]]:[];
 return <section className={styles.panel} aria-label="Central de mídia">
  <header className={styles.top}><div><span><ShieldCheck size={16}/> Mídia pública</span><h3>Biblioteca de imagens</h3><p>Onde cada imagem está guardada, onde é usada e o que vale revisar.</p></div><button type="button" className={styles.refresh} disabled={busy} onClick={()=>void load()} aria-label="Atualizar inventário"><RefreshCw size={18} className={busy?styles.spin:undefined}/><b>{busy?"Consultando…":"Atualizar"}</b></button></header>
  {error&&<DflNotice surface="dark" tone="error">{error}</DflNotice>}
  {data&&stats&&<>
   <div className={styles.metrics}><div><strong>{data.items.length}</strong><small>Imagens</small></div><div><strong>{stats.both}</strong><small>Com cópia de segurança</small></div><div data-warn={stats.review>0}><strong>{stats.review}</strong><small>Para revisar</small></div></div>
   <ul className={styles.provider} aria-label="Proteção de arquivos">{providers.map(([name,ok,label])=><li key={name} data-ok={ok}><i aria-hidden="true"/><span>{name}</span><b>{label}</b></li>)}</ul>
   <details className={styles.note} data-dfl-fold=""><summary><div><span>{data.complete?"inventário completo":"inventário parcial"}</span><strong>Como ler esta lista</strong></div></summary><p>{data.complete?"Inventário atual completo nos provedores e nas coleções consultadas.":"Inventário parcial: não é possível afirmar ausência de cópias ou vínculos."} Estar guardada não prova que a cópia é idêntica. Pedidos antigos e backups podem usar a imagem; nada é apagado automaticamente.</p></details>
   <label className={styles.search}><Search size={18}/><input placeholder="Buscar nome ou chave" aria-label="Buscar imagem" value={query} onChange={e=>{setQuery(e.target.value);setLimit(24)}}/></label>
   <div className={styles.filters}>{[["all","Todas"],["review","Revisar"],["missing","Sem cópia"]].map(([key,label])=><button type="button" key={key} aria-pressed={filter===key} onClick={()=>{setFilter(key);setLimit(24)}}>{label}</button>)}</div>
   {!items.length&&<p className={styles.empty}>Nenhuma imagem corresponde aos filtros.</p>}
   <div className={styles.grid}>{items.slice(0,limit).map(item=>{const st=itemState(item);return <article key={item.key} className={styles.item}><div className={styles.thumb}>{item.github||item.r2Keys.length?<CatalogImage src={raw+item.key} alt="" sizes="180px"/>:<ImageIcon size={28}/>}</div><div className={styles.itemText}><strong title={item.key}>{itemName(item.key)}</strong><span className={styles.chip} data-tone={st.tone}>{st.label}</span><small data-bad={copyState(item).endsWith("faltando")}>{copyState(item)}</small></div></article>})}</div>
   {items.length>limit&&<button type="button" className={styles.more} onClick={()=>setLimit(n=>n+24)}>Mostrar mais ({items.length-limit})</button>}
  </>}
 </section>
}
