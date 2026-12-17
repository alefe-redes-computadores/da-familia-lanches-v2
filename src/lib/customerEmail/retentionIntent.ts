"use client";
import {useEffect,useState,useSyncExternalStore} from "react";
import type {CustomerReward} from "@/lib/rewards";
import {rewardIsExpired} from "@/lib/rewardExpiry";
// "@/lib/rewards" (SDK do Firestore) só é carregado quando existe código de benefício na URL.
const findCustomerRewardByCode=(uid:string,code:string,requireServer?:boolean)=>import("@/lib/rewards").then(m=>m.findCustomerRewardByCode(uid,code,requireServer));
const KEY="dfl:retention-intent:v1",EVENT="dfl:retention-intent";
const LINK_CODE=/^VOLTA-[A-F0-9]{12}$/;
let fallback="",memoryAuthoritative=false,intentRevision=0;
const pending=new Map<string,Promise<CustomerReward|null>>();
export function parseRetentionIntent(value:unknown):string {
 return typeof value==="string"&&/^[A-Z0-9_-]{1,32}$/.test(value)?value:"";
}
export function readRetentionIntent(){
 if(typeof window==="undefined")return "";
 if(memoryAuthoritative)return fallback;
 try{return parseRetentionIntent(window.sessionStorage.getItem(KEY));}catch{return fallback;}
}
export function setRetentionIntent(code:string){
 if(typeof window==="undefined")return;
 fallback=parseRetentionIntent(code);
 try{if(fallback)window.sessionStorage.setItem(KEY,fallback);else window.sessionStorage.removeItem(KEY);memoryAuthoritative=false;}catch{memoryAuthoritative=true;}
 retryRetentionIntent();
}
export function retryRetentionIntent(){
 if(typeof window==="undefined")return;
 intentRevision++;window.dispatchEvent(new Event(EVENT));
}
export function captureRetentionIntent(){
 if(typeof window==="undefined"||window.location.hostname==="admin.dafamilialanches.com.br"||window.location.pathname.startsWith("/admin")||!window.location.hash.startsWith("#beneficio="))return;
 const code=parseRetentionIntent(window.location.hash.slice("#beneficio=".length));
 if(LINK_CODE.test(code))setRetentionIntent(code);
 window.history.replaceState(window.history.state,"",window.location.pathname+window.location.search);
}
function subscribe(listener:()=>void){window.addEventListener(EVENT,listener);return()=>window.removeEventListener(EVENT,listener);}
export function useRetentionIntent(){return useSyncExternalStore(subscribe,readRetentionIntent,()=> "");}
type Result={uid:string;code:string;revision:number;reward:CustomerReward|null;error:boolean};
function readLinkedReward(uid:string,code:string,revision:number){
 const key=JSON.stringify([uid,code,revision]),known=pending.get(key);
 if(known)return known;
 const request=Promise.resolve().then(()=>findCustomerRewardByCode(uid,code,true)).finally(()=>{if(pending.get(key)===request)pending.delete(key)});
 pending.set(key,request);return request;
}
export function useLinkedReward(uid:string|undefined){
 const code=useRetentionIntent();
 const revision=useSyncExternalStore(subscribe,()=>intentRevision,()=>0);
 const [result,setResult]=useState<Result|null>(null);
 useEffect(()=>{
  if(!uid||!code){setResult(null);return;}
  let alive=true;
  void readLinkedReward(uid,code,revision).then(reward=>{
   if(alive)setResult({uid,code,revision,reward:reward&&(!LINK_CODE.test(code)||reward.campaignId==="retention")&&!reward.used&&!rewardIsExpired(reward)?reward:null,error:false});
  }).catch(()=>{if(alive)setResult({uid,code,revision,reward:null,error:true});});
  return()=>{alive=false;};
 },[uid,code,revision]);
 const current=result?.uid===uid&&result?.code===code&&result?.revision===revision?result:null;
 const reward=current?.reward&&!rewardIsExpired(current.reward)?current.reward:null;
 return {code,reward,loading:!!uid&&!!code&&!current,error:current?.error===true,retry:retryRetentionIntent};
}
