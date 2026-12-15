"use client";
import {useEffect,useState} from "react";
import type {User} from "firebase/auth";
import {Mail,Bell,BellOff} from "lucide-react";
import {auth} from "@/lib/firebase";
import styles from "./CheckoutModal.module.css";
type Cap={emailEligible:boolean;emailAvailable:boolean;pickupPushAvailable:boolean};
type PermissionState="checking"|"unsupported"|"default"|"granted"|"denied";
function devicePermission():PermissionState{
 if(typeof window==="undefined")return "checking";
 if(window.location.hostname!=="dafamilialanches.com.br"||!("Notification" in window)||!("PushManager" in window)||!("serviceWorker" in navigator))return "unsupported";
 return Notification.permission;
}
export function CheckoutNoticeChannels({user,pickup,emailSelected,onEmailChange,disabled,online}:{user:User|null;pickup:boolean;emailSelected:boolean;onEmailChange:(v:boolean)=>void;disabled:boolean;online:boolean}){
 const [cap,setCap]=useState<Cap|null>(null),[permission,setPermission]=useState<PermissionState>("checking"),[permissionBusy,setPermissionBusy]=useState(false);
 const eligible=Boolean(user?.email&&user.emailVerified);
 useEffect(()=>{
  const sync=()=>setPermission(devicePermission());
  sync();window.addEventListener("focus",sync);document.addEventListener("visibilitychange",sync);
  return()=>{window.removeEventListener("focus",sync);document.removeEventListener("visibilitychange",sync)}
 },[]);
 useEffect(()=>{
  setCap(null);if(!user||!online)return;
  let alive=true;const controller=new AbortController(),timer=window.setTimeout(()=>controller.abort(),5000);
  void (async()=>{try{
   const token=await user.getIdToken();if(!alive||auth.currentUser?.uid!==user.uid)return;
   const res=await fetch("/api/customer/checkout-notices",{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:controller.signal});
   const data=await res.json();
   if(alive&&auth.currentUser?.uid===user.uid&&res.ok&&data.ok===true&&typeof data.emailEligible==="boolean"&&typeof data.emailAvailable==="boolean"&&typeof data.pickupPushAvailable==="boolean")setCap(data);
  }catch{/* neutral state; checkout never depends on availability */}})();
  return()=>{alive=false;controller.abort();window.clearTimeout(timer)}
 },[user,online]);
 const emailAllowed=eligible&&cap?.emailEligible!==false;
 const emailDetail=!user?"Entre na conta para receber confirmação por e-mail.":!emailAllowed?"E-mail da conta ainda não verificado.":cap?.emailAvailable===false?"Envio indisponível no momento. A compra não depende dele.":!cap?"Confirmação por e-mail, conforme disponibilidade.":emailSelected?"Confirmação de registro neste e-mail verificado.":"Confirmação por e-mail desativada para este pedido.";
 const pushDetail=!user?"Disponível para contas elegíveis após registrar a retirada.":!pickup?"Neste momento, o aviso push é exclusivo de retirada.":permission==="unsupported"?"Este aparelho ou navegador não oferece notificações no Site oficial.":permission==="denied"?"Bloqueadas no aparelho. Você pode rever a permissão nas configurações.":cap?.pickupPushAvailable===false?"Aviso de retirada indisponível para esta conta no momento.":!cap?"Disponibilidade ainda não confirmada.":permission==="granted"?"Permissão concedida. Vincule o aviso deste pedido após confirmar.":permission==="default"?"Permissão ainda não concedida. Ative se desejar, depois vincule o pedido.":"Conferindo a permissão do aparelho.";
 async function allow(){
  if(disabled||permissionBusy||permission!=="default"||!cap?.pickupPushAvailable||!pickup||!user||auth.currentUser?.uid!==user.uid)return;
  setPermissionBusy(true);
  try{await Notification.requestPermission()}catch{/* retain actual permission */}finally{setPermission(devicePermission());setPermissionBusy(false)}
 }
 return <>
  <button type="button" role="switch" aria-label="Receber confirmação deste pedido por e-mail" aria-checked={emailAllowed&&emailSelected} className={styles.r39NotificationSwitch} disabled={disabled||!emailAllowed} onClick={()=>onEmailChange(!emailSelected)}>
   <span className={styles.r39NotificationIndicator} aria-hidden="true">{emailAllowed&&emailSelected?"✓":"−"}</span>
   <Mail size={19} aria-hidden="true"/><span className={styles.r39NotificationSwitchCopy}><strong>Confirmação por e-mail</strong><small>{emailDetail}</small></span>
  </button>
  <div className={styles.checkoutPushChannel} role="group" aria-label="Notificações neste aparelho">
   {permission==="denied"||permission==="unsupported"?<BellOff size={21} aria-hidden="true"/>:<Bell size={21} aria-hidden="true"/>}
   <div><strong>Notificações do aparelho</strong><small role="status">{pushDetail}</small>
   {user&&pickup&&cap?.pickupPushAvailable&&permission==="default"&&<button type="button" disabled={disabled||permissionBusy} onClick={()=>void allow()}>{permissionBusy?"Conferindo…":"Permitir notificações"}</button>}
   </div>
  </div>
 </>;
}
