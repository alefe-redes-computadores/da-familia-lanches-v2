"use client";
import { useEffect,useMemo,useState } from "react";
import { auth } from "@/lib/firebase";
import { CatalogImage } from "@/components/ui/CatalogImage";
import { RefreshCw,Search,Image as ImageIcon } from "lucide-react";
import { BaoNote } from "@/components/ui/BaoNote";
import { baoMedia } from "@/lib/baoDomains";
import styles from "./MediaCenterAdmin.module.css";
type Item={key:string;r2Keys:string[];github:boolean;references:number;review:string;retirementQueued:boolean};
type Inventory={complete:boolean;r2Available:boolean;githubAvailable:boolean;referenceComplete:boolean;retirementComplete:boolean;items:Item[]};
const raw="https://raw.githubusercontent.com/alefe-redes-computadores/da-familia-lanches-v2/dfl-media-storage-v1/public/img/";
export function MediaCenterAdmin(){
 const [data,setData]=useState<Inventory|null>(null),[error,setError]=useState(false),[busy,setBusy]=useState(false),[query,setQuery]=useState(""),[filter,setFilter]=useState("all"),[limit,setLimit]=useState(24);
 const load=async()=>{setBusy(true);setError(false);try{await auth.authStateReady();const user=auth.currentUser;if(!user)throw Error();const response=await fetch("/api/admin/media",{headers:{Authorization:"Bearer "+await user.getIdToken()},cache:"no-store"});const payload=await response.json();if(!response.ok||!payload.ok||!Array.isArray(payload.items))throw Error();setData(payload)}catch{setData(null);setError(true)}finally{setBusy(false)}};
 useEffect(()=>{void load()},[]);
 const items=useMemo(()=>data?.items.filter(item=>item.key.toLowerCase().includes(query.trim().toLowerCase())&&(filter==="all"||filter==="review"&&(item.review==="unreferenced-current"||item.retirementQueued)||filter==="missing"&&(!item.r2Keys.length||!item.github)))||[],[data,query,filter]);
 const stats=data?{both:data.items.filter(x=>x.github&&x.r2Keys.length).length,review:data.items.filter(x=>x.review==="unreferenced-current"||x.retirementQueued).length}:null;
 const itemName=(key:string)=>(key.split("/")[1]||key).replace(/-[a-f0-9]{64}\.webp$/,"").replace(/\.webp$/,"");
 const itemState=(item:Item)=>item.retirementQueued?(item.references?{tone:"warn",label:"Retirada registrada · em uso"}:{tone:"warn",label:"Retirada registrada · revisar"}):item.review==="unreferenced-current"?{tone:"warn",label:"Revisar retenção"}:item.references?{tone:"ok",label:`Em uso · ${item.references}`}:{tone:"idle",label:"Preservar"};
 const copyState=(item:Item)=>!data?"":!data.r2Available||!data.githubAvailable?"Cópia: não consultada":item.r2Keys.length&&item.github?"Cópia de segurança ok":"Cópia de segurança faltando";
 const unknown=!!data&&!data.r2Available&&!data.githubAvailable;
 const finding=baoMedia(error?{failed:true,r2Available:false,githubAvailable:false,review:0}:data?{failed:false,r2Available:data.r2Available,githubAvailable:data.githubAvailable,review:stats?.review||0}:null);
 const act=()=>{if(finding?.action==="Ver para revisar"){setFilter("review");setLimit(24)}else void load()};
 const providers:Array<[string,boolean,string]>=data?[["Armazenamento principal",data.r2Available,data.r2Available?"consultado":"indisponível"],["Cópia de segurança",data.githubAvailable,data.githubAvailable?"consultada":"indisponível"],["Aposentadoria de arquivos",data.retirementComplete,data.retirementComplete?"consultada":"desativada ou parcial"]]:[];
 return <section className={styles.panel} aria-label="Central de mídia">
  <header className={styles.top}><p>Onde cada imagem está guardada, onde é usada e o que vale revisar.</p><button type="button" className={styles.refresh} disabled={busy} onClick={()=>void load()} aria-label="Atualizar inventário"><RefreshCw size={18} className={busy?styles.spin:undefined}/><b>{busy?"Consultando…":"Atualizar"}</b></button></header>
  {finding&&<BaoNote headline={finding.title} tag={finding.tag} action={finding.action?{label:finding.action,onClick:act,disabled:busy}:undefined}><p>{finding.text}</p></BaoNote>}
  {data&&stats&&<>
   <div className={styles.metrics} aria-label={unknown?"Inventário ainda não verificado":undefined}><div><strong>{unknown?"—":data.items.length}</strong><small>Imagens</small></div><div><strong>{data.r2Available&&data.githubAvailable?stats.both:"—"}</strong><small>Com cópia de segurança</small></div><div data-warn={stats.review>0}><strong>{unknown?"—":stats.review}</strong><small>Para revisar</small></div></div>
   {!unknown&&<ul className={styles.provider} aria-label="Proteção de arquivos">{providers.map(([name,ok,label])=><li key={name} data-ok={ok}><i aria-hidden="true"/><span>{name}</span><b>{label}</b></li>)}</ul>}
   <details className={styles.note} data-dfl-fold=""><summary><div><strong>Como ler esta lista</strong><span>{data.complete?"inventário completo":"inventário parcial"}</span></div></summary><p>{data.complete?"Inventário atual completo nos provedores e nas coleções consultadas.":"Inventário parcial: não é possível afirmar ausência de cópias ou vínculos."} Estar guardada não prova que a cópia é idêntica. Pedidos antigos e backups podem usar a imagem; nada é apagado automaticamente.</p></details>
   {!unknown&&<label className={styles.search}><Search size={18}/><input placeholder="Buscar nome ou chave" aria-label="Buscar imagem" value={query} onChange={e=>{setQuery(e.target.value);setLimit(24)}}/></label>}
   {!unknown&&<div className={styles.filters}>{[["all","Todas"],["review","Revisar"],["missing","Sem cópia"]].map(([key,label])=><button type="button" key={key} aria-pressed={filter===key} onClick={()=>{setFilter(key);setLimit(24)}}>{label}</button>)}</div>}
   {!unknown&&!items.length&&<p className={styles.empty}>Nenhuma imagem corresponde aos filtros.</p>}
   <div className={styles.grid}>{items.slice(0,limit).map(item=>{const st=itemState(item);return <article key={item.key} className={styles.item}><div className={styles.thumb}>{item.github||item.r2Keys.length?<CatalogImage src={raw+item.key} alt="" sizes="180px"/>:<ImageIcon size={28}/>}</div><div className={styles.itemText}><strong title={item.key}>{itemName(item.key)}</strong><span className={styles.chip} data-tone={st.tone}>{st.label}</span><small data-bad={copyState(item).endsWith("faltando")}>{copyState(item)}</small></div></article>})}</div>
   {items.length>limit&&<button type="button" className={styles.more} onClick={()=>setLimit(n=>n+24)}>Mostrar mais ({items.length-limit})</button>}
  </>}
 </section>
}
