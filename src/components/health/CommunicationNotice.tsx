"use client";
import {useEffect,useState} from "react";
import {MessageCircle} from "lucide-react";
import type {PublicNotice} from "@/lib/health/liveHealth";
import styles from "./LiveHealth.module.css";
const none:PublicNotice={notice:"none",validUntil:null};
let shared:{value:PublicNotice;readAt:number}|null=null;
let pending:Promise<PublicNotice>|null=null;
function readNotice():Promise<PublicNotice>{
 const now=Date.now();
 if(shared&&now-shared.readAt>=0&&now-shared.readAt<30_000&&(!shared.value.validUntil||shared.value.validUntil>now))return Promise.resolve(shared.value);
 if(pending)return pending;
 const task=(async()=>{
  const c=new AbortController(),timer=setTimeout(()=>c.abort(),3500);
  try{
   const res=await fetch("/api/public/communication-health",{cache:"no-store",signal:c.signal});
   const raw=await res.json().catch(()=>null),t=Date.now();
   const value:PublicNotice=res.ok&&raw?.notice==="delayed"&&Number.isSafeInteger(raw.validUntil)&&raw.validUntil>t&&raw.validUntil<=t+600_000?{notice:"delayed",validUntil:raw.validUntil}:none;
   shared={value,readAt:t};return value;
  }catch{return none;}finally{clearTimeout(timer);}
 })().finally(()=>{if(pending===task)pending=null;});
 pending=task;return task;
}
export function CommunicationNotice({context,enabled=true}:{context:"checkout"|"success"|"tracking"|"admin";enabled?:boolean}){
 const [value,setValue]=useState<PublicNotice>(none);
 useEffect(()=>{
  if(!enabled||process.env.NEXT_PUBLIC_DFL_LIVE_HEALTH_ENABLED!=="true")return;
  let disposed=false;let expiry:ReturnType<typeof setTimeout>|undefined;
  const refresh=()=>{void readNotice().then(v=>{
   if(disposed)return;
   setValue(v);if(expiry!==undefined)clearTimeout(expiry);
   if(v.validUntil!==null)expiry=setTimeout(()=>setValue(none),Math.max(0,v.validUntil-Date.now()));
  });};
  refresh();
  const onVisible=()=>{if(document.visibilityState==="visible")refresh();};
  document.addEventListener("visibilitychange",onVisible);
  return()=>{disposed=true;if(expiry!==undefined)clearTimeout(expiry);document.removeEventListener("visibilitychange",onVisible);};
 },[enabled]);
 if(!enabled||process.env.NEXT_PUBLIC_DFL_LIVE_HEALTH_ENABLED!=="true"||value.notice!=="delayed"||value.validUntil===null||value.validUntil<=Date.now())return null;
 return <aside className={styles.notice} role="status" aria-live="polite"><MessageCircle size={19} aria-hidden="true"/><div><strong>{context==="admin"?"Comunicação temporariamente degradada":"Avisos pelo WhatsApp"}</strong><p>{context==="checkout"?"Os avisos pelo WhatsApp podem demorar mais que o normal. Você pode finalizar seu pedido e acompanhar as atualizações pelo site.":context==="admin"?"O canal está em recuperação ou indisponível. Confira o estado individual de cada aviso; não reenvie mensagens sem reconciliação.":"Os avisos pelo WhatsApp podem demorar um pouco mais. Continue acompanhando o pedido por aqui."}</p>{context==="checkout"&&<small>Após a normalização, os avisos pendentes, autorizados e ainda relevantes poderão ser enviados.</small>}</div></aside>;
}
