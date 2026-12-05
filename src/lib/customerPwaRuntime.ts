"use client";
export type CustomerInstallPrompt=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:"accepted"|"dismissed"}>};
let deferred:CustomerInstallPrompt|null=null;
let installed=false;
export function captureCustomerInstallPrompt(event:Event){event.preventDefault();deferred=event as CustomerInstallPrompt;}
export function takeCustomerInstallPrompt(){const prompt=deferred;deferred=null;return prompt;}
export function markCustomerInstalled(){installed=true;deferred=null;}
export function customerIsInstalled(){return installed||window.matchMedia("(display-mode: standalone)").matches||(navigator as Navigator&{standalone?:boolean}).standalone===true;}
export function isCustomerNative(){const direct=document.referrer.startsWith("android-app://br.com.dafamilialanches.cliente")||/DFLCliente|DFLClientAndroid/i.test(navigator.userAgent)||Boolean((window as Window&{Capacitor?:{isNativePlatform?:()=>boolean}}).Capacitor?.isNativePlatform?.());try{if(direct)sessionStorage.setItem("dfl:customer-native-session","1");return direct||sessionStorage.getItem("dfl:customer-native-session")==="1";}catch{return direct;}}
