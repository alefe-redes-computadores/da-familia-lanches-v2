"use client";
import {useEffect,useState} from "react";
import type {User} from "firebase/auth";
import {auth} from "@/lib/firebase";
import {Bell,BellOff} from "lucide-react";
type State={available:boolean;enabled:boolean;publicKey?:string};
const keyBytes=(s:string)=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0));
export function CustomerPushPreference({user,orderId}:{user:User;orderId:string}){
 const [state,setState]=useState<State|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const supported=typeof window!=="undefined"&&window.location.hostname==="dafamilialanches.com.br"&&"Notification" in window&&"PushManager" in window&&"serviceWorker" in navigator;
 useEffect(()=>{let alive=true;setState(null);if(!supported)return;
 void user.getIdToken().then(token=>fetch("/api/customer/push?orderId="+encodeURIComponent(orderId),{headers:{Authorization:"Bearer "+token},cache:"no-store"})).then(r=>r.json()).then(r=>{if(alive&&r.ok)setState(r);}).catch(()=>{});return()=>{alive=false};
 },[user,orderId,supported]);
 async function change(){
  if(!state||busy||!supported||auth.currentUser?.uid!==user.uid)return;setBusy(true);setMessage("");
  try{
   const enabled=!state.enabled;let subscription:PushSubscriptionJSON|undefined;
   if(enabled){
    if(!state.available||!state.publicKey)throw Error("unavailable");
    // Permission is requested synchronously from this explicit customer action.
    const permission=Notification.permission==="granted"?"granted":await Notification.requestPermission();
    if(permission!=="granted"){setMessage("Notificações não autorizadas neste aparelho.");return;}
    if(auth.currentUser?.uid!==user.uid)throw Error("scope");
    const reg=await navigator.serviceWorker.getRegistration("/");
    if(!reg?.active?.scriptURL.endsWith("/customer-sw.js"))throw Error("worker");
    const current=await reg.pushManager.getSubscription();
    if(current){const k=current.options.applicationServerKey;const expected=keyBytes(state.publicKey);if(!k||new Uint8Array(k).length!==expected.length||!new Uint8Array(k).every((x,i)=>x===expected[i]))throw Error("subscription");}
    const sub=current||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(state.publicKey).buffer as ArrayBuffer});
    subscription=sub.toJSON();
   }
   const token=await user.getIdToken();if(auth.currentUser?.uid!==user.uid)throw Error("scope");
   const response=await fetch("/api/customer/push",{method:"POST",headers:{"content-type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({orderId,enabled,subscription})});
   const body=await response.json();if(!response.ok||!body.ok)throw Error("save");
   if(auth.currentUser?.uid!==user.uid)return;
   setState({...state,enabled});setMessage(enabled?"Aviso de retirada ativado neste aparelho.":"Aviso deste pedido desativado.");
  }catch{setMessage("Não foi possível alterar os avisos. Confira a permissão e tente novamente no Site oficial.");}finally{setBusy(false);}
 }
 if(!supported||(!state?.available&&!state?.enabled))return null;
 return <div><button type="button" disabled={busy} aria-pressed={state.enabled} onClick={()=>void change()}>{state.enabled?<BellOff size={16}/>:<Bell size={16}/>} {state.enabled?"Cancelar aviso vinculado ao pedido":"Avise-me quando ficar pronto"}</button>{message&&<small role="status">{message}</small>}</div>;
}
