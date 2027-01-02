"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import type {User} from "firebase/auth";
import {auth} from "@/lib/firebase";
import {Bell,BellOff,RefreshCw} from "lucide-react";
import styles from "./CustomerPushPreference.module.css";
type State={available:boolean;enabled:boolean;deviceLinked:boolean;publicKey?:string};
const keyBytes=(s:string)=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0));
async function fingerprint(endpoint:string){const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(endpoint));return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("")}
export function CustomerPushPreference({user,orderId,tone="dark",deliveryMode="pickup",redelivery=false}:{user:User;orderId:string;tone?:"light"|"dark";deliveryMode?:"pickup"|"delivery";redelivery?:boolean}){
 const [state,setState]=useState<State|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[failed,setFailed]=useState(false),[permission,setPermission]=useState<NotificationPermission>("default");
 const lock=useRef(false),alive=useRef(true),readLock=useRef(false),readGeneration=useRef(0);
 const delivery=deliveryMode==="delivery";
 const supported=(!delivery||process.env.NEXT_PUBLIC_DFL_CUSTOMER_DELIVERY_PUSH_ENABLED==="true")&&typeof window!=="undefined"&&window.location.hostname==="dafamilialanches.com.br"&&"Notification" in window&&"PushManager" in window&&"serviceWorker" in navigator;
 const current=()=>alive.current&&auth.currentUser?.uid===user.uid;
 const refresh=useCallback(async()=>{
  if(!supported||readLock.current)return;readLock.current=true;const generation=++readGeneration.current;
  try{
   setPermission(Notification.permission);
   const reg=await navigator.serviceWorker.getRegistration("/"),sub=reg?.active?.scriptURL.endsWith("/customer-sw.js")?await reg.pushManager.getSubscription():null;
   const device=sub?await fingerprint(sub.endpoint):"",token=await user.getIdToken();
   if(!alive.current||auth.currentUser?.uid!==user.uid||readGeneration.current!==generation)return;
   const res=await fetch("/api/customer/push?orderId="+encodeURIComponent(orderId)+(device?"&device="+device:""),{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:AbortSignal.timeout(6000)});
   const data=await res.json();if(!res.ok||!data.ok)throw Error("read");
   if(alive.current&&readGeneration.current===generation&&auth.currentUser?.uid===user.uid){setState(data);setFailed(false)}
  }catch{if(alive.current&&readGeneration.current===generation)setFailed(true)}
  finally{readLock.current=false}
 },[user,orderId,supported]);
 useEffect(()=>{alive.current=true;setState(null);void refresh();const focus=()=>{if(document.visibilityState==="visible"&&!lock.current)void refresh()};window.addEventListener("focus",focus);document.addEventListener("visibilitychange",focus);return()=>{alive.current=false;readGeneration.current++;window.removeEventListener("focus",focus);document.removeEventListener("visibilitychange",focus)}},[refresh]);
 async function change(){
  if(!state||busy||lock.current||failed||!supported||!current())return;lock.current=true;setBusy(true);setMessage("");
  try{
   const enabled=!state.deviceLinked;let subscription:PushSubscriptionJSON|undefined;
   if(enabled){
    if(!state.available||!state.publicKey)throw Error("unavailable");
    const permission=Notification.permission==="granted"?"granted":await Notification.requestPermission();setPermission(permission);
    if(permission!=="granted"){setMessage("Notificações não autorizadas neste aparelho.");return;}
    if(!current())return;
    const reg=await navigator.serviceWorker.getRegistration("/");
    if(!reg?.active?.scriptURL.endsWith("/customer-sw.js"))throw Error("worker");
    const existing=await reg.pushManager.getSubscription();
    if(existing){const k=existing.options.applicationServerKey;const expected=keyBytes(state.publicKey);if(!k||new Uint8Array(k).length!==expected.length||!new Uint8Array(k).every((x,i)=>x===expected[i]))throw Error("subscription");}
    const sub=existing||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(state.publicKey).buffer as ArrayBuffer});
    subscription=sub.toJSON();
   }
   const token=await user.getIdToken();if(!current())return;
   const response=await fetch("/api/customer/push",{method:"POST",headers:{"content-type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({orderId,enabled,subscription}),signal:AbortSignal.timeout(9000)});
   const body=await response.json();if(!response.ok||!body.ok)throw Error("save");
   if(!current())return;
   setState({...state,enabled,deviceLinked:enabled});setMessage(enabled?"Vínculo confirmado para este aparelho. O recebimento depende da permissão e do serviço.":"Aviso deste pedido desativado.");
  }catch{if(current()){setFailed(true);setMessage("Não foi possível confirmar a alteração. Consulte novamente antes de repetir.")}}finally{lock.current=false;if(current())setBusy(false);}
 }
 if(!supported||(!failed&&!state?.available&&!state?.enabled))return null;
 const linked=state?.deviceLinked===true,active=linked&&permission==="granted"&&!failed;
 const detail=failed?"Não foi possível conferir o aviso.":active?"Aviso deste pedido vinculado neste aparelho.":linked?"Vínculo existente, mas a permissão está bloqueada.":state?.enabled?"Há um aviso vinculado a outro aparelho ou a uma inscrição anterior.":redelivery?"Receba um aviso quando a loja responder.":delivery?"Receba um aviso quando seu pedido sair para entrega.":"Receba um aviso quando seu pedido estiver pronto.";
 return <section className={styles.root} data-tone={tone} aria-label={delivery?"Aviso de entrega":"Aviso de retirada"}><div className={styles.icon}>{active?<Bell size={20}/>:<BellOff size={20}/>}</div><div className={styles.content}><strong>{delivery?"Aviso de entrega":"Aviso de retirada"}</strong><small>{detail}</small>{message&&<small role="status">{message}</small>}
 {failed?<button type="button" disabled={busy} onClick={()=>void refresh()}><RefreshCw size={15}/> Conferir aviso</button>:state&&(linked||state.available)&&<button type="button" disabled={busy} aria-pressed={active} onClick={()=>void change()}>{busy?"Conferindo…":linked?"Cancelar aviso deste pedido":state.enabled?"Vincular neste aparelho":redelivery?"Avise-me quando a loja responder":delivery?"Avise-me quando sair para entrega":"Avise-me quando ficar pronto"}</button>}</div></section>;
}
