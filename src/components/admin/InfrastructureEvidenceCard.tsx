"use client";
import { DflNotice } from "@/components/ui/DflNotice";
import {useState} from "react";
import {Activity,RefreshCw,CheckCircle2,Clock3,AlertTriangle,HelpCircle,Settings2,MinusCircle} from "lucide-react";
import {auth} from "@/lib/firebase";
import styles from "./InfrastructureEvidenceCard.module.css";
import {LiveHealthAdmin} from "@/components/health/LiveHealthAdmin";
type Row={id:string;label:string;state:"verified"|"stale"|"unknown"|"configured"|"disabled"|"review";detail:string;observedAt?:string};
type Snapshot={ok:true;checkedAt:string;rows:Row[];providerHealthVerified:false};
const states={verified:{label:"Leitura confirmada",icon:CheckCircle2},stale:{label:"Desatualizado",icon:Clock3},unknown:{label:"Sem evidência",icon:HelpCircle},configured:{label:"Configurado",icon:Settings2},disabled:{label:"Inativo / incompleto",icon:MinusCircle},review:{label:"Requer revisão",icon:AlertTriangle}};
const format=(v:string)=>new Date(v).toLocaleString("pt-BR");
export function InfrastructureEvidenceCard(){
 const [data,setData]=useState<Snapshot|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function inspect(){
  if(busy)return;setBusy(true);setError("");
  const c=new AbortController(),timer=window.setTimeout(()=>c.abort(),10000);
  try{
   const user=auth.currentUser;if(!user)throw Error("Entre novamente no Admin.");
   const token=await user.getIdToken();
   const r=await fetch("/api/admin/infrastructure-health",{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:c.signal});
   const value=await r.json().catch(()=>null) as Snapshot|null;
   if(!r.ok||value?.ok!==true||!Array.isArray(value.rows)||value.providerHealthVerified!==false)throw Error("Não foi possível consultar a infraestrutura.");
   setData(value);
  }catch(e){setError(e instanceof Error&&e.name==="AbortError"?"Consulta expirou. O último registro foi preservado.":e instanceof Error?e.message:"Consulta indisponível.");}
  finally{window.clearTimeout(timer);setBusy(false);}
 }
 return <details className={styles.root} data-infrastructure-evidence>
  <summary><Activity size={18}/><span><strong>Infraestrutura e continuidade</strong><small>Evidências, canais e limites</small></span></summary>
  <div className={styles.body}>
   <LiveHealthAdmin/>
   <p>Consulta sob demanda, sem executar backups, disparos, deploys ou testes de pagamento.</p>
   <button type="button" className={styles.refresh} onClick={()=>void inspect()} disabled={busy} aria-busy={busy}><RefreshCw size={16}/>{busy?"Consultando…":data?"Atualizar evidências":"Consultar infraestrutura"}</button>
   {error&&<DflNotice surface="dark" tone="error">{error}</DflNotice>}
   {data&&<><p role="status">Última consulta: {format(data.checkedAt)}{error?" · dados anteriores, não atualizados":""}</p><div className={styles.rows}>{data.rows.map(row=>{const state=states[row.state]??states.unknown,Icon=state.icon;return <article key={row.id} className={styles.row}><strong>{row.label}</strong><span className={styles.state} data-state={row.state}><Icon size={15}/>{state.label}</span><p>{row.detail}</p>{row.observedAt&&<small>Registro: {format(row.observedAt)}</small>}</article>;})}</div><p>Configuração não comprova funcionamento do provedor. A restauração integral e a entrega física continuam exigindo evidência própria.</p></>}
  </div>
 </details>;
}
