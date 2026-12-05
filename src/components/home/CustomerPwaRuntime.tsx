"use client";
import {useEffect} from "react";
import {captureCustomerInstallPrompt,markCustomerInstalled,isCustomerNative} from "@/lib/customerPwaRuntime";
export function CustomerPwaRuntime(){
 useEffect(()=>{
  if(window.location.hostname==="admin.dafamilialanches.com.br"||window.location.pathname.startsWith("/admin")||isCustomerNative())return;
  window.addEventListener("beforeinstallprompt",captureCustomerInstallPrompt);
  window.addEventListener("appinstalled",markCustomerInstalled);
  if("serviceWorker" in navigator&&window.isSecureContext)void navigator.serviceWorker.register("/customer-sw.js",{scope:"/"}).catch(()=>{});
  return()=>{window.removeEventListener("beforeinstallprompt",captureCustomerInstallPrompt);window.removeEventListener("appinstalled",markCustomerInstalled);};
 },[]);
 return null;
}
