"use client";
import {useEffect,useRef,useState,type ReactNode} from "react";
import type {User} from "firebase/auth";
import {Mail,Bell,BellOff,Check} from "lucide-react";
import {auth} from "@/lib/firebase";
import styles from "./CheckoutModal.module.css";
type Cap={emailEligible:boolean;emailAvailable:boolean;pickupPushAvailable:boolean;deliveryPushAvailable?:boolean};
type PermissionState="checking"|"unsupported"|"default"|"granted"|"denied";
function devicePermission():PermissionState{
 if(typeof window==="undefined")return "checking";
 if(window.location.hostname!=="dafamilialanches.com.br"||!("Notification" in window)||!("PushManager" in window)||!("serviceWorker" in navigator))return "unsupported";
 return Notification.permission;
}
export function CheckoutNoticeChannels({user,pickup,emailSelected,onEmailChange,onDeviceChange,disabled,online,children}:{user:User|null;pickup:boolean;emailSelected:boolean;onEmailChange:(v:boolean)=>void;onDeviceChange?:(active:boolean)=>void;disabled:boolean;online:boolean;children?:ReactNode}){
 const [cap,setCap]=useState<Cap|null>(null),[permission,setPermission]=useState<PermissionState>("checking"),[permissionBusy,setPermissionBusy]=useState(false),[pushNote,setPushNote]=useState("");
 const eligible=Boolean(user?.email&&user.emailVerified);
 const permissionLock=useRef(false);
 useEffect(()=>{
  const sync=()=>{const next=devicePermission();setPermission(next);if(next!=="default"){permissionLock.current=false;setPermissionBusy(false)}};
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
 const emailDetail=!user?"Entre para receber o resumo.":!emailAllowed?"Confirme seu e-mail.":!emailSelected?"Desativado para este pedido.":cap?.emailAvailable===false?"Envio indisponível agora.":!cap?"Resumo do pedido, quando disponível.":"Receber o resumo da compra.";
 const pushAvailable=pickup?cap?.pickupPushAvailable:process.env.NEXT_PUBLIC_DFL_CUSTOMER_DELIVERY_PUSH_ENABLED==="true"&&cap?.deliveryPushAvailable===true;
 // Aparelho só entra no resumo com autorização real concedida e disponibilidade confirmada pelo servidor.
 const deviceActive=Boolean(user&&cap&&pushAvailable&&permission==="granted");
 useEffect(()=>{onDeviceChange?.(deviceActive)},[deviceActive,onDeviceChange]);
 const permissionLabel=permission==="granted"?"Permitidas":permission==="denied"?"Bloqueadas":permission==="default"?"Não autorizadas":permission==="unsupported"?"Não suportadas":"Conferindo";
 const pushDetail=!user?"Entre para receber avisos do pedido.":!pickup&&process.env.NEXT_PUBLIC_DFL_CUSTOMER_DELIVERY_PUSH_ENABLED!=="true"?"Por enquanto, exclusivo de retirada.":permission==="unsupported"?"Indisponível neste aparelho.":permission==="denied"?"Altere a permissão nas configurações.":cap&&!pushAvailable?"Aviso indisponível agora.":!cap?"Consultando disponibilidade.":permission==="granted"?"Vincule o aviso deste pedido após confirmar.":permission==="default"?"Permita avisos neste aparelho, se desejar.":"Conferindo…";
 async function allow(){
  if(disabled||permissionBusy||permissionLock.current||permission!=="default"||!pushAvailable||!user||auth.currentUser?.uid!==user.uid)return;
  permissionLock.current=true;setPermissionBusy(true);setPushNote("");
  // O pedido de permissao pode nunca responder (janela bloqueada, app em segundo plano): nao esperamos para sempre.
  try{await Promise.race([Notification.requestPermission(),new Promise(resolve=>window.setTimeout(resolve,12000))])}catch{/* retain actual permission */}
  finally{
   permissionLock.current=false;const next=devicePermission();setPermission(next);setPermissionBusy(false);
   if(next==="default")setPushNote("A janela de permissão não respondeu. Abra as configurações do navegador, permita notificações para este site e volte aqui.");
  }
 }
 return <>
  <button type="button" role="switch" aria-label="Receber confirmação deste pedido por e-mail" aria-checked={emailAllowed&&emailSelected} className={styles.r39NotificationSwitch} disabled={disabled||!emailAllowed} onClick={()=>onEmailChange(!emailSelected)}>
   <span className={styles.channelIcon} data-brand="email"><Mail size={20} aria-hidden="true"/></span><span className={styles.r39NotificationSwitchCopy}><strong>E-mail</strong><small>{emailDetail}</small></span><span className={styles.r39NotificationIndicator} aria-hidden="true">{emailAllowed&&emailSelected&&<Check size={13} strokeWidth={3}/>}</span>
  </button>
  {children}
  <div className={styles.checkoutPushChannel} role="group" aria-label="Notificações neste aparelho">
   <span className={styles.channelIcon} data-brand="push">{permission==="denied"||permission==="unsupported"?<BellOff size={20} aria-hidden="true"/>:<Bell size={20} aria-hidden="true"/>}</span>
   <div><div className={styles.channelTitle}><strong>Notificações do aparelho</strong><span className={styles.permissionLabel} data-permission={permission}>{permissionLabel}</span></div><small role="status">{pushDetail}</small>
   {user&&pushAvailable&&permission==="default"&&<button type="button" disabled={disabled||permissionBusy} onClick={()=>void allow()}>{permissionBusy?"Aguardando sua resposta…":"Permitir notificações"}</button>}
   {pushNote&&<small role="alert">{pushNote}</small>}
   </div>
  </div>
 </>;
}
