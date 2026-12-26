import { DAYS, evaluateStoreStatus, normalizeStoreSettings } from "./storeSchedule";
export const PLATFORM_REPLY_MESSAGE = "🍔 *Olá! Seja bem-vindo à Da Família Lanches!*\n\nHoje nossas entregas estão sendo realizadas exclusivamente pelas plataformas parceiras.\n\n🛍️ *Quer pedir para retirada no balcão?*\nMonte seu pedido em nosso site:\nhttps://dafamilialanches.com.br/pedir?origem=whatsapp\n\n🛵 *Prefere receber em casa?*\n\n🟡 *99Food*\n• Da Família Lanches\nhttps://oia.99app.com/dlp9/4K0zJq\n• Da Família Lanches Premium\nhttps://oia.99app.com/dlp9/dR7KYG\n\n💛 *Keeta*\n• Da Família Lanches\nhttps://url-eu.mykeeta.com/holO5cUz\n\nObrigado pela preferência! ❤️";
export function platformReplyPolicy(raw:Record<string,unknown>,revision:number,now=Date.now()){
 const delay=raw.platformReplyDelaySeconds;
 // No default opening hours for WhatsApp when the stored agenda is missing or malformed.
 const schedule=raw.schedule as Record<string,unknown>|undefined;
 const validTime=(x:unknown)=>typeof x==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x);
 const validSchedule=Boolean(schedule&&typeof schedule==="object"&&!Array.isArray(schedule)&&DAYS.every(({key})=>{
   const d=schedule[key] as Record<string,unknown>|undefined;
   return Boolean(d&&typeof d.enabled==="boolean"&&validTime(d.open)&&validTime(d.close));
 }));
 const validExceptions=raw.exceptions===undefined||(Array.isArray(raw.exceptions)&&raw.exceptions.every(e=>e&&typeof e==="object"&&typeof e.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&typeof e.closed==="boolean"&&(e.closed||(validTime(e.open)&&validTime(e.close)))));
 let scheduleOpen=false;
 if(validSchedule&&validExceptions&&raw.mode==="platforms_pickup_only"){
   try{scheduleOpen=evaluateStoreStatus(normalizeStoreSettings(raw),new Date(now)).isOpen;}catch{/* fail closed */}
 }
 const shift=new Date(now-9*3600_000).toISOString().slice(0,10); // 06:00 BRT, including the previous night's close.
 return {enabled:raw.mode==="platforms_pickup_only"&&raw.platformReplyEnabled!==false&&scheduleOpen&&Number.isFinite(revision)&&revision>0,delaySeconds:delay===0||delay===30?delay:10,revision,shift,scheduleVerified:true};
}
