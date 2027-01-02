"use client";
export type GuestIdentity={name:string;phone:string;cep?:string;street?:string;number?:string;district?:string;complement?:string;reference?:string;lastDeliveryMode?:"delivery"|"pickup";paymentPreference?:"pix"|"cartao"|"dinheiro";updatedAt:number};
export type GuestOrderMemory={id:string;status:string;total:number;deliveryMode:"delivery"|"pickup";scheduledFor?:string|null;scheduledLabel?:string|null;createdAt:number;customerName:string;items:Array<{name:string;quantity:number}>;trackingKey?:string;pixKey?:string;lastCheckedAt?:number;cancelPublicMessage?:string;deliveryTrackingEvent?:string;pixConfirmed?:boolean;deliveryResumed?:boolean;resumedFeeCents?:number|null;resumedFeePaid?:boolean;redelivery?:{state:string;version:number;feeCents:number|null};paymentMethod?:string;pixMoment?:string;accepted?:boolean;changeFor?:string};
const PROFILE="dfl:guest-profile:v1", ORDERS="dfl:guest-orders:v1", PROMPT="dfl:guest-google-prompt:v1", MAX=20;
export type GuestPromptState={lastShownAt?:number;dismissals:number;stage:number;lastContext?:string};
const RECOVERY=ORDERS+":recovery";
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const string=(v:unknown):v is string=>typeof v==="string";
const number=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
function read(key:string):{ok:boolean;raw:string|null;value:unknown}{
 if(typeof window==="undefined")return{ok:false,raw:null,value:null};
 try{const raw=localStorage.getItem(key);try{return{ok:true,raw,value:raw===null?null:JSON.parse(raw)}}catch{return{ok:false,raw,value:null}}}catch{return{ok:false,raw:null,value:null}}
}
function write(key:string,value:unknown,expected:string|null){
 try{if(localStorage.getItem(key)!==expected)return false;const raw=JSON.stringify(value);localStorage.setItem(key,raw);if(localStorage.getItem(key)!==raw)return false;window.dispatchEvent(new Event("dfl:guest-continuity"));return true}catch{return false}
}
function validOrder(v:unknown):v is GuestOrderMemory{
 if(!object(v)||!string(v.id)||!v.id||!string(v.status)||!number(v.total)||v.total<0||!number(v.createdAt)||!string(v.customerName)||!(v.deliveryMode==="delivery"||v.deliveryMode==="pickup")||!Array.isArray(v.items))return false;
 if(!v.items.every(i=>object(i)&&string(i.name)&&number(i.quantity)&&i.quantity>0))return false;
 if(v.trackingKey!==undefined&&(!string(v.trackingKey)||!/^[A-Za-z0-9_-]{16,80}$/.test(v.trackingKey)))return false;
 for(const field of ["scheduledFor","scheduledLabel","cancelPublicMessage","deliveryTrackingEvent","paymentMethod","pixMoment","pixKey","changeFor"])if(v[field]!==undefined&&v[field]!==null&&!string(v[field]))return false;
 return (v.lastCheckedAt===undefined||number(v.lastCheckedAt))&&(v.pixConfirmed===undefined||typeof v.pixConfirmed==="boolean");
}
function collection(key:string){const s=read(key),a=Array.isArray(s.value)?s.value:s.ok&&s.raw===null?[]:null;const valid=(a??[]).filter(validOrder);return{...s,valid,complete:s.ok&&a!==null&&a.length===valid.length}}
export function readGuestIdentity():GuestIdentity|null{
 const v=read(PROFILE).value;if(!object(v)||!string(v.name)||!v.name.trim()||!string(v.phone)||!number(v.updatedAt))return null;
 for(const field of ["cep","street","number","district","complement","reference"])if(v[field]!==undefined&&!string(v[field]))return null;
 if(v.lastDeliveryMode!==undefined&&v.lastDeliveryMode!=="delivery"&&v.lastDeliveryMode!=="pickup")return null;
 if(v.paymentPreference!==undefined&&!["pix","cartao","dinheiro"].includes(String(v.paymentPreference)))return null;
 return v as GuestIdentity
}
export function saveGuestIdentity(input:Omit<GuestIdentity,"updatedAt">){const s=read(PROFILE);if(s.ok)write(PROFILE,{...input,updatedAt:Date.now()},s.raw)}
// A replay of create/resolve can contain an older status and an intentionally empty name.
function mergeGuestOrder(previous:GuestOrderMemory,next:GuestOrderMemory):GuestOrderMemory{
 const keepPrevious=previous.lastCheckedAt!==undefined&&(next.lastCheckedAt===undefined||previous.lastCheckedAt>next.lastCheckedAt);
 const latest=keepPrevious?previous:next;
 return {...latest,customerName:latest.customerName.trim()?latest.customerName:previous.customerName||next.customerName,trackingKey:previous.trackingKey??next.trackingKey,...(previous.pixConfirmed===true||next.pixConfirmed===true?{pixConfirmed:true}:{})};
}
function conflictingKeys(rows:GuestOrderMemory[]){
 return new Set(rows.flatMap(row=>row.trackingKey?[row.trackingKey]:[])).size>1;
}
function mergedOrders(rows:GuestOrderMemory[]){
 const map=new Map<string,GuestOrderMemory>();
 for(const row of rows){
  const prior=map.get(row.id);
  // Never merge capabilities or financial evidence belonging to conflicting identities.
  if(prior&&conflictingKeys([prior,row]))continue;
  map.set(row.id,prior?mergeGuestOrder(prior,row):row);
 }
 return [...map.values()];
}
export function readGuestOrders():GuestOrderMemory[]{const a=collection(ORDERS),b=collection(RECOVERY);return mergedOrders([...a.valid,...b.valid]).sort((x,y)=>y.createdAt-x.createdAt).slice(0,MAX)}
export function rememberGuestOrder(order:GuestOrderMemory){
 if(!validOrder(order))return false;const a=collection(ORDERS),b=collection(RECOVERY),key=a.complete&&b.raw===null?ORDERS:RECOVERY,s=key===ORDERS?a:b;
 if(!s.complete)return false;
 const prior=[...a.valid,...b.valid].filter(x=>x.id===order.id);
 if(conflictingKeys([...prior,order]))return false;
 const merged=mergedOrders([...prior,order])[0];
 return write(key,[merged,...s.valid.filter(x=>x.id!==order.id)].slice(0,MAX),s.raw)
}
export function updateGuestOrderStatus(id:string,status:string,details:{accepted?:boolean;paymentMethod?:string;pixMoment?:string;pixKey?:string;cancelPublicMessage?:string;deliveryTrackingEvent?:string;pixConfirmed?:boolean;deliveryResumed?:boolean;resumedFeeCents?:number|null;resumedFeePaid?:boolean;redelivery?:{state:string;version:number;feeCents:number|null}}={}){
 const a=collection(ORDERS),b=collection(RECOVERY),matches=[...a.valid,...b.valid].filter(x=>x.id===id);
 if(conflictingKeys(matches))return false;
 const item=mergedOrders(matches)[0];
 if(!item?.trackingKey||!string(status))return false;
 const next={...item,status:status.slice(0,70),accepted:details.accepted===true?true:undefined,lastCheckedAt:Date.now(),cancelPublicMessage:string(details.cancelPublicMessage)?details.cancelPublicMessage.slice(0,300):undefined,deliveryTrackingEvent:string(details.deliveryTrackingEvent)?details.deliveryTrackingEvent.slice(0,80):undefined,deliveryResumed:details.deliveryResumed===true?true:undefined,resumedFeeCents:details.deliveryResumed===true&&typeof details.resumedFeeCents==="number"?details.resumedFeeCents:undefined,resumedFeePaid:details.deliveryResumed===true&&details.resumedFeePaid===true?true:undefined,redelivery:details.redelivery,...(string(details.paymentMethod)?{paymentMethod:details.paymentMethod.slice(0,20)}:{}),...(string(details.pixMoment)?{pixMoment:details.pixMoment.slice(0,20)}:{}),...(string(details.pixKey)?{pixKey:details.pixKey.slice(0,120)}:{}),...(item.pixConfirmed===true||details.pixConfirmed===true?{pixConfirmed:true}:typeof details.pixConfirmed==="boolean"?{pixConfirmed:false}:{})};
 const key=a.complete&&b.raw===null?ORDERS:RECOVERY,s=key===ORDERS?a:b;if(!s.complete)return false;
 return write(key,s.valid.some(x=>x.id===id)?s.valid.map(x=>x.id===id?next:x):[next,...s.valid].slice(0,MAX),s.raw)
}
export function readGuestPrompt():GuestPromptState{const v=read(PROMPT).value;if(!object(v))return{dismissals:0,stage:0};return{dismissals:number(v.dismissals)?Math.max(0,Math.floor(v.dismissals)):0,stage:number(v.stage)?Math.max(0,Math.floor(v.stage)):0,...(number(v.lastShownAt)?{lastShownAt:v.lastShownAt}:{}),...(string(v.lastContext)?{lastContext:v.lastContext}:{})}}
export function shouldSuggestGoogle(context="profile"){const count=readGuestOrders().length;if(count<2)return false;const p=readGuestPrompt(),now=Date.now(),cooldown=p.dismissals>=2?7*86400000:p.dismissals===1?3*86400000:86400000;return context==="menu"||!p.lastShownAt||now-p.lastShownAt>=cooldown}
export function markGooglePromptShown(context:string){const s=read(PROMPT);if(s.ok){const p=readGuestPrompt();write(PROMPT,{...p,lastShownAt:Date.now(),stage:Math.max(p.stage,readGuestOrders().length),lastContext:context},s.raw)}}
export function dismissGooglePrompt(){const s=read(PROMPT);if(s.ok){const p=readGuestPrompt();write(PROMPT,{...p,lastShownAt:Date.now(),dismissals:p.dismissals+1},s.raw)}}
export function clearGuestContinuity(){if(typeof window==="undefined")return;try{for(const key of [PROFILE,ORDERS,PROMPT,RECOVERY])localStorage.removeItem(key);window.dispatchEvent(new Event("dfl:guest-continuity"))}catch{}}
export function guestContinuitySummary(){const profile=readGuestIdentity(),orders=readGuestOrders();return{profile,orders,count:orders.length,firstName:profile?.name?.trim().split(/\s+/)[0]||"",latest:orders[0]||null}}
