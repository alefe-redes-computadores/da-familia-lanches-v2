"use client";
import {useRef,useState,useEffect} from "react";
import {Activity,Server,ShoppingBag,MessageCircle,Database,RefreshCw,ArrowLeftRight,ShieldCheck,Clock3,AlertTriangle,CheckCircle2,XCircle,HelpCircle,MinusCircle} from "lucide-react";
import {auth} from "@/lib/firebase";
import {normalizeSnapshot,normalizeHistory,scopes,type Snapshot,type Scope,type IncidentEntry} from "@/lib/health/liveHealth";
import styles from "./LiveHealth.module.css";
const labels={server:"Servidor",orders:"Recebimento de pedidos",whatsapp:"WhatsApp · sessão",database:"Banco de dados",workers:"Workers · execução",sync:"Site ↔ Entregas",backups:"Proteção dos dados"} satisfies Record<Scope,string>;
const icons={server:Server,orders:ShoppingBag,whatsapp:MessageCircle,database:Database,workers:RefreshCw,sync:ArrowLeftRight,backups:ShieldCheck};
const presentation={operational:["Operacional",CheckCircle2],checking:["Verificando",Clock3],degraded:["Degradado",AlertTriangle],unavailable:["Indisponível",XCircle],recovering:["Em recuperação",RefreshCw],unknown:["Sem evidência recente",HelpCircle],disabled:["Desativado",MinusCircle]} as const;
export function LiveHealthAdmin(){
 const [raw,setRaw]=useState<Snapshot|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false),[now,setNow]=useState(()=>Date.now());
 const [history,setHistory]=useState<IncidentEntry[]>([]);
 const active=useRef(false);
 useEffect(()=>{const t=window.setInterval(()=>setNow(Date.now()),30_000);return()=>window.clearInterval(t);},[]);
 const snapshot=normalizeSnapshot(error?null:raw,now);
 async function refresh(){
  if(active.current)return;active.current=true;setBusy(true);setError(false);
  const c=new AbortController(),timer=window.setTimeout(()=>c.abort(),6000);
  try{
   const user=auth.currentUser;if(!user)throw Error();
   const token=await user.getIdToken();
   const r=await fetch("/api/admin/live-health",{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:c.signal});
   const v=await r.json().catch(()=>null);
   if(!r.ok||v?.ok!==true)throw Error();
   const at=Date.now();setRaw(normalizeSnapshot(v.snapshot,at));setHistory(normalizeHistory(v.history,at));setNow(at);
  }catch{setError(true);setNow(Date.now());}
  finally{window.clearTimeout(timer);active.current=false;setBusy(false);}
 }
 const server=snapshot.services.server,backup=snapshot.services.backups;
 const last=Math.max(0,...scopes.map(s=>snapshot.services[s].observedAt??0));
 const incident=scopes.some(s=>snapshot.services[s].incidentOpen);
 return <section className={styles.panel} aria-label="Saúde dos serviços"><div className={styles.heading}><Activity size={23} aria-hidden="true"/><div><strong>Saúde dos serviços</strong><small>Infraestrutura, operação e comunicação</small></div><button type="button" onClick={()=>void refresh()} disabled={busy} aria-label="Atualizar saúde" aria-busy={busy}><RefreshCw size={19} className={busy?styles.spin:undefined}/></button></div>
 <div className={styles.summary} data-state={server.state}><strong>{server.state==="operational"?"Servidor disponível":server.state==="unavailable"?"Servidor indisponível":"Disponibilidade do servidor: "+presentation[server.state][0]}</strong><p>{incident?"Há serviços que requerem atenção. Os estados são independentes.":"O servidor é aferido por heartbeat recente; isso não comprova acesso por todos os canais. Cada serviço possui evidência própria."}</p></div>
 <div className={styles.rows}>{scopes.map(scope=>{const s=snapshot.services[scope],Icon=icons[scope],[label,StatusIcon]=presentation[s.state];return <div className={styles.row} key={scope}><Icon size={18} aria-hidden="true"/><div><strong>{labels[scope]}</strong>{s.observedAt!==null&&<small>{new Date(s.observedAt).toLocaleString("pt-BR")}</small>}</div><span data-state={s.state}><StatusIcon size={15}/>{label}</span></div>;})}</div>
 {backup.incidentOpen&&<div className={styles.notice}><ShieldCheck size={19}/><div><strong>Proteção dos dados requer atenção</strong><p>A falha de backup não comprova indisponibilidade de pedidos ou do WhatsApp.</p></div></div>}
 <details className={styles.history}><summary>Histórico de incidentes</summary>{history.length?<ol>{[...history].reverse().map((e,i)=><li key={e.scope+":"+e.at+":"+i}><strong>{labels[e.scope]} · {e.kind==="opened"?"Incidente confirmado":"Recuperação confirmada"}</strong><time dateTime={new Date(e.at).toISOString()}>{new Date(e.at).toLocaleString("pt-BR")}</time></li>)}</ol>:<p>Nenhum incidente retornado nesta consulta. Isso não comprova ausência de incidentes anteriores.</p>}{error&&<small>Histórico da última consulta válida.</small>}</details>
 <small role="status">{busy?"Consultando…":error?"Consulta indisponível. Última evidência não foi confirmada nesta consulta.":last?"Última evidência: "+new Date(last).toLocaleString("pt-BR"):"Consulte a autoridade de saúde para verificar os serviços."}</small></section>;
}
