"use client";
import { plural } from "@/lib/plural";
import {useState} from "react";
import {MessageCircle} from "lucide-react";
import {auth} from "@/lib/firebase";
import styles from "./OrderCard.module.css";
type Option={eventType:string;label:string;occurredAt:string};
export function SiteMessagingRecovery({orderId}:{orderId:string}){
 const [review,setReview]=useState<{reviewKey:string;stages:Option[]}|null>(null);
 const [selection,setSelection]=useState<string[]>([]),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const post=async(body:Record<string,unknown>)=>{
  const token=await auth.currentUser?.getIdToken();
  if(!token)throw Error("session");
  const res=await fetch("/api/admin/orders/messaging-recovery",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},body:JSON.stringify({orderId,...body}),cache:"no-store",signal:AbortSignal.timeout(15000)});
  const data=await res.json();if(data?.code==="OFF")throw Error("off");
  if(!res.ok||data?.ok!==true)throw Error("review");
  return data;
 };
 async function inspect(){
  setBusy(true);setMessage("");setReview(null);setSelection([]);setConsent(false);
  try{const data=await post({action:"review"});setReview(data);if(!data.stages.length)setMessage("Nenhuma etapa atual disponível para solicitação.");}
  catch(error){setMessage(error instanceof Error&&error.message==="off"?"O reenvio de avisos está desligado neste ambiente. Nenhum envio solicitado.":"Não foi possível conferir a elegibilidade. Nenhum envio solicitado.");}finally{setBusy(false);}
 }
 async function submit(){
  if(!review||!consent||!selection.length||busy)return;
  setBusy(true);setMessage("");
  try{const data=await post({action:"authorize",reviewKey:review.reviewKey,stages:selection,consentConfirmed:true});setReview(null);setSelection([]);setConsent(false);setMessage(plural(data.registered,"aviso registrado","avisos registrados")+". Entrega ainda não confirmada.");}
  catch{setReview(null);setMessage("A autorização ou etapa pode ter mudado. Confira novamente antes de solicitar.");}finally{setBusy(false);}
 }
 return <div onClick={e=>e.stopPropagation()}>
  <button type="button" className={styles.iconBtn} disabled={busy} onClick={()=>void inspect()}><MessageCircle size={14}/>Conferir avisos</button>
  {review&&review.stages.length>0&&<fieldset disabled={busy}><legend>Etapas disponíveis</legend>{review.stages.map(s=><label key={s.eventType} style={{display:"block",margin:"8px 0"}}><input type="checkbox" checked={selection.includes(s.eventType)} onChange={e=>setSelection(old=>e.target.checked?[...old,s.eventType]:old.filter(x=>x!==s.eventType))}/> {s.label}</label>)}<label style={{display:"block",margin:"8px 0"}}><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Confirmo autorização do cliente para avisos neste telefone.</label><button type="button" className={styles.iconBtn} disabled={busy||!consent||!selection.length} onClick={()=>void submit()}>Autorizar etapas selecionadas</button></fieldset>}
  {message&&<small role="status">{message}</small>}
 </div>;
}
