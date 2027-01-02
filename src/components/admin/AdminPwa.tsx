"use client";

import { IS_HML } from "@/lib/buildInfo";
import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, Download, WifiOff, BellOff, ChevronDown } from "lucide-react";
import { haptic } from "@/lib/haptics";
import { AndroidUpdateNotice } from "@/components/updates/AndroidUpdateNotice";
import { getMessaging, getToken, isSupported as isMessagingSupported, onMessage } from "firebase/messaging";
import { app, auth } from "@/lib/firebase";
import styles from "./AdminPwa.module.css";

type InstallPromptEvent = Event & { prompt:()=>Promise<void>; userChoice:Promise<{outcome:"accepted"|"dismissed"}> };
type AdminAlert = { title:string; body:string; tag?:string; url?:string; forceVisible?:boolean };

const DISMISSED_KEY="dfl-admin-alert-setup-dismissed-v1";
const PUSH_SYNC_KEY="dfl-admin-push-sync-v82";
const PUSH_SYNC_MS=6*60*60*1000;

async function adminBearer(){
  await auth.authStateReady(); const user=auth.currentUser;
  if(!user) throw new Error("ADMIN_AUTH_REQUIRED");
  return user.getIdToken();
}
async function loadVapidPublicKey(){
  const token=await adminBearer();
  const response=await fetch("/api/admin/push",{headers:{Authorization:`Bearer ${token}`},cache:"no-store"});
  const payload=await response.json().catch(()=>null) as {ok?:boolean;vapidPublicKey?:string;error?:string}|null;
  if(!response.ok||!payload?.ok||!payload.vapidPublicKey) throw new Error(payload?.error||`PUSH_CONFIG_HTTP_${response.status}`);
  return payload.vapidPublicKey;
}
async function persistPushToken(pushToken:string){
  const token=await adminBearer();
  const response=await fetch("/api/admin/push",{method:"POST",headers:{Authorization:`Bearer ${token}`,"content-type":"application/json"},body:JSON.stringify({token:pushToken,userAgent:navigator.userAgent}),cache:"no-store"});
  if(!response.ok) throw new Error(`PUSH_SUBSCRIBE_HTTP_${response.status}`);
}
async function disablePushToken(pushToken:string){
  const token=await adminBearer();
  const response=await fetch("/api/admin/push",{method:"DELETE",headers:{Authorization:`Bearer ${token}`,"content-type":"application/json"},body:JSON.stringify({token:pushToken}),cache:"no-store"});
  if(!response.ok) throw new Error(`PUSH_UNSUBSCRIBE_HTTP_${response.status}`);
}
async function syncRemotePush(registration:ServiceWorkerRegistration){
  if(!("Notification" in window)||Notification.permission!=="granted") return false;
  if(!(await isMessagingSupported())) return false;
  const vapidKey=await loadVapidPublicKey();
  const pushToken=await getToken(getMessaging(app),{vapidKey,serviceWorkerRegistration:registration});
  if(!pushToken) throw new Error("PUSH_TOKEN_EMPTY");
  await persistPushToken(pushToken);
  localStorage.setItem(PUSH_SYNC_KEY,String(Date.now()));
  window.dispatchEvent(new Event("dfl:admin-push-sync-complete"));
  return true;
}

/** Só na homologação: o serviço de avisos recebe a configuração do Firebase de teste (valores públicos do app). */
function hmlWorkerQuery(){
  if(!IS_HML)return "";
  const {apiKey="",authDomain="",projectId="",messagingSenderId="",appId=""}=app.options;
  return "&"+new URLSearchParams({apiKey,authDomain,projectId,messagingSenderId,appId}).toString();
}

export function AdminPwa(){
  const [online,setOnline]=useState(true);
  const [permission,setPermission]=useState<NotificationPermission|"unsupported">("unsupported");
  const [installPrompt,setInstallPrompt]=useState<InstallPromptEvent|null>(null);
  const [dismissed,setDismissed]=useState(true);
  const registrationRef=useRef<ServiceWorkerRegistration|null>(null);

  const syncPush=useCallback(async()=>{
    const registration=registrationRef.current||await navigator.serviceWorker?.ready;
    if(!registration)return false;
    return syncRemotePush(registration);
  },[]);

  useEffect(()=>{
    setOnline(navigator.onLine);
    setDismissed(localStorage.getItem(DISMISSED_KEY)==="1");
    setPermission("Notification" in window?Notification.permission:"unsupported");

    const adminHost=window.location.hostname==="admin.dafamilialanches.com.br";
    const scope=adminHost?"/":"/admin/";
    if("serviceWorker" in navigator){
      navigator.serviceWorker.register("/admin-sw.js?v=34"+hmlWorkerQuery(),{scope}).then(async(registration)=>{
        registrationRef.current=registration; await registration.update();
        if("Notification" in window&&Notification.permission==="granted"){
          // V29: a abertura da TWA sempre revalida o token web remoto.
          // Não adiciona listener/Firestore; é somente o endpoint de push.
          void syncRemotePush(registration).catch((error)=>console.warn("[admin-pwa] push remoto ainda não sincronizado",error));
        }
      }).catch((error)=>console.warn("[admin-pwa] Service worker indisponível.",error));
    }

    const onOnline=()=>{
      setOnline(true);
      const lastSync=Number(localStorage.getItem(PUSH_SYNC_KEY)||0);
      if(!Number.isFinite(lastSync)||Date.now()-lastSync>PUSH_SYNC_MS){
        void syncPush().catch((error)=>console.warn("[admin-pwa] resync ao reconectar pendente",error));
      }
    };
    const onOffline=()=>setOnline(false);
    const onVisible=()=>{
      if(document.visibilityState!=="visible")return;
      if(!("Notification" in window)||Notification.permission!=="granted")return;
      const lastSync=Number(localStorage.getItem(PUSH_SYNC_KEY)||0);
      if(!Number.isFinite(lastSync)||Date.now()-lastSync>PUSH_SYNC_MS){
        void syncPush().catch((error)=>console.warn("[admin-pwa] resync ao retornar pendente",error));
      }
    };
    const onInstall=(event:Event)=>{event.preventDefault();setInstallPrompt(event as InstallPromptEvent);setDismissed(false);};
    const onAlert=(event:Event)=>{
      const detail=(event as CustomEvent<AdminAlert>).detail;
      if(!detail||!("Notification" in window)||Notification.permission!=="granted")return;
      const message={type:"DFL_ADMIN_NOTIFY",payload:detail}; const registration=registrationRef.current;
      if(registration?.active)registration.active.postMessage(message);
      else void navigator.serviceWorker?.ready.then((ready)=>ready.active?.postMessage(message));
    };
    const onBadge=(event:Event)=>{
      const count=Number((event as CustomEvent<{count?:number}>).detail?.count||0);
      const badgeNavigator=navigator as Navigator&{setAppBadge?:(value?:number)=>Promise<void>;clearAppBadge?:()=>Promise<void>};
      if(count>0)void badgeNavigator.setAppBadge?.(count).catch(()=>undefined); else void badgeNavigator.clearAppBadge?.().catch(()=>undefined);
    };

    window.addEventListener("online",onOnline);window.addEventListener("offline",onOffline);document.addEventListener("visibilitychange",onVisible);window.addEventListener("beforeinstallprompt",onInstall);window.addEventListener("dfl:admin-alert",onAlert);window.addEventListener("dfl:admin-badge",onBadge);
    return()=>{window.removeEventListener("online",onOnline);window.removeEventListener("offline",onOffline);document.removeEventListener("visibilitychange",onVisible);window.removeEventListener("beforeinstallprompt",onInstall);window.removeEventListener("dfl:admin-alert",onAlert);window.removeEventListener("dfl:admin-badge",onBadge);};
  },[syncPush]);

  useEffect(() => {
    const resync=()=>{void syncPush().then(ok=>{if(!ok)window.dispatchEvent(new CustomEvent("dfl:admin-push-sync-failed",{detail:{reason:"unavailable"}}));}).catch((error)=>{console.warn("[admin-pwa] resync manual pendente",error);window.dispatchEvent(new CustomEvent("dfl:admin-push-sync-failed",{detail:{reason:"sync_failed"}}));});};
    const disable=()=>{void (async()=>{try{
      const registration=registrationRef.current||await navigator.serviceWorker?.ready;
      if(!registration||!(await isMessagingSupported()))return;
      const vapidKey=await loadVapidPublicKey();
      const pushToken=await getToken(getMessaging(app),{vapidKey,serviceWorkerRegistration:registration});
      if(pushToken)await disablePushToken(pushToken);
    }catch(error){console.warn("[admin-pwa] não foi possível desativar push remoto",error);}})();};
    window.addEventListener("dfl:admin-push-resync",resync);
    window.addEventListener("dfl:admin-push-disable",disable);
    return()=>{window.removeEventListener("dfl:admin-push-resync",resync);window.removeEventListener("dfl:admin-push-disable",disable);};
  },[syncPush]);

  useEffect(() => {
    let active = true;
    let stop: (() => void) | undefined;

    void isMessagingSupported()
      .then((supported) => {
        if (!active || !supported) return;
        stop = onMessage(getMessaging(app), (payload) => {
          const data = payload.data ?? {};
          if (data.type !== "admin.new_order" || !data.orderId) return;
          window.dispatchEvent(new CustomEvent("dfl:admin-push-foreground", { detail: data }));
        });
      })
      .catch((error) => console.warn("[admin-pwa] foreground push indisponível", error));

    return () => {
      active = false;
      stop?.();
    };
  }, []);

  const enableNotifications=async()=>{
    if(!("Notification" in window))return;
    haptic("step"); const result=await Notification.requestPermission(); setPermission(result); if(result!=="granted"){haptic("error");return;}
    setDismissed(true);localStorage.removeItem(DISMISSED_KEY);
    try{await syncPush();}catch(error){console.warn("[admin-pwa] alerta local ativo; push remoto pendente",error);}
    haptic("success"); registrationRef.current?.active?.postMessage({type:"DFL_ADMIN_NOTIFY",payload:{title:"Alertas ativados",body:"O DFL COMMAND avisará quando um pedido novo entrar.",tag:"admin-alerts-ready",url:"/admin"}});
  };
  const install=async()=>{if(!installPrompt)return;haptic("step");await installPrompt.prompt();await installPrompt.userChoice;setInstallPrompt(null);};
  const close=()=>{haptic("step");localStorage.setItem(DISMISSED_KEY,"1");setDismissed(true);};
  const[signedIn,setSignedIn]=useState(false);
  useEffect(()=>auth.onAuthStateChanged((user)=>setSignedIn(Boolean(user))),[]);
  const[detail,setDetail]=useState(false);
  const needsPermission=permission==="default";
  const permissionBlocked=permission==="denied";
  const showSetup=signedIn&&!dismissed&&(needsPermission||permissionBlocked||Boolean(installPrompt));
  const setupTitle=permissionBlocked?"Notificações bloqueadas":needsPermission?"Alertas desligados neste aparelho":"Instale o app neste aparelho";
  const setupMessage=installPrompt
    ? needsPermission
      ? "Ative os alertas e instale o aplicativo neste aparelho."
      : "Instale o aplicativo neste aparelho para acesso mais rápido."
    : permissionBlocked
      ? "Os alertas estão bloqueados neste aparelho. Libere as notificações nas configurações do navegador/app."
      : "Ative os alertas para receber novos pedidos mesmo com o Admin em segundo plano.";

  return <>
    <AndroidUpdateNotice app="admin" />
    {!online&&<div className={styles.offline} role="status"><WifiOff size={15}/>Sem internet · ações ficam bloqueadas até reconectar</div>}
    {showSetup&&<aside className={styles.setup} aria-label="Configuração do DFL COMMAND">
      <div className={styles.bar}>
        <button type="button" className={styles.toggle} aria-expanded={detail} onClick={()=>setDetail((open)=>!open)}>{permissionBlocked?<BellOff size={18} aria-hidden="true"/>:<BellRing size={18} aria-hidden="true"/>}<span>{setupTitle}</span><ChevronDown size={18} aria-hidden="true"/></button>
        {needsPermission&&<button type="button" className={styles.primary} onClick={()=>void enableNotifications()}>Ativar</button>}
      </div>
      {detail&&<div className={styles.detail}><p>{setupMessage}</p><div className={styles.actions}>{installPrompt&&<button type="button" className={styles.primary} onClick={()=>void install()}><Download size={16} aria-hidden="true"/>Instalar app</button>}<button type="button" className={styles.dismiss} onClick={close}>Dispensar aviso</button></div></div>}
    </aside>}
  </>;
}
