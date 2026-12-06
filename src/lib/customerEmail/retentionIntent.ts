"use client";
import {useEffect,useState,useSyncExternalStore} from "react";
import {findCustomerRewardByCode,rewardIsExpired,type CustomerReward} from "@/lib/rewards";
const KEY="dfl:retention-intent:v1",EVENT="dfl:retention-intent";
const LINK_CODE=/^VOLTA-[A-F0-9]{12}$/;
let fallback="";
export function parseRetentionIntent(value:unknown):string {
 return typeof value==="string"&&/^[A-Z0-9_-]{1,32}$/.test(value)?value:"";
}
export function readRetentionIntent(){
 if(typeof window==="undefined")return "";
 try{return parseRetentionIntent(window.sessionStorage.getItem(KEY))||fallback;}catch{return fallback;}
}
export function setRetentionIntent(code:string){
 if(typeof window==="undefined")return;
 fallback=parseRetentionIntent(code);
 try{if(fallback)window.sessionStorage.setItem(KEY,fallback);else window.sessionStorage.removeItem(KEY);}catch{}
 window.dispatchEvent(new Event(EVENT));
}
export function captureRetentionIntent(){
 if(typeof window==="undefined"||window.location.hostname==="admin.dafamilialanches.com.br"||window.location.pathname.startsWith("/admin")||!window.location.hash.startsWith("#beneficio="))return;
 const code=parseRetentionIntent(window.location.hash.slice("#beneficio=".length));
 if(LINK_CODE.test(code))setRetentionIntent(code);
 window.history.replaceState(window.history.state,"",window.location.pathname+window.location.search);
}
function subscribe(listener:()=>void){window.addEventListener(EVENT,listener);return()=>window.removeEventListener(EVENT,listener);}
export function useRetentionIntent(){return useSyncExternalStore(subscribe,readRetentionIntent,()=> "");}
type Result={uid:string;code:string;reward:CustomerReward|null;error:boolean};
export function useLinkedReward(uid:string|undefined){
 const code=useRetentionIntent();
 const [result,setResult]=useState<Result|null>(null);
 useEffect(()=>{
  if(!uid||!code)return;
  let alive=true;
  void findCustomerRewardByCode(uid,code,true).then(reward=>{
   if(alive)setResult({uid,code,reward:reward&&(!LINK_CODE.test(code)||reward.campaignId==="retention")&&!reward.used&&!rewardIsExpired(reward)?reward:null,error:false});
  }).catch(()=>{if(alive)setResult({uid,code,reward:null,error:true});});
  return()=>{alive=false;};
 },[uid,code]);
 const current=result?.uid===uid&&result?.code===code?result:null;
 const reward=current?.reward&&!rewardIsExpired(current.reward)?current.reward:null;
 return {code,reward,loading:!!uid&&!!code&&!current,error:current?.error===true};
}
