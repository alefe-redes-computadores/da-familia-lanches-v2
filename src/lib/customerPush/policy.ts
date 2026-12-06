export type CustomerSubscription={endpoint:string;keys:{p256dh:string;auth:string}};
const DAY=86400000;
function key(v:unknown,len:number){return typeof v==="string"&&/^[A-Za-z0-9_-]+$/.test(v)&&Buffer.from(v,"base64url").length===len;}
export function parseSubscription(v:unknown):CustomerSubscription|null{
 if(!v||typeof v!=="object")return null;
 const x=v as Record<string,unknown>,k=x.keys as Record<string,unknown>|undefined;
 if(typeof x.endpoint!=="string"||x.endpoint.length>2048||!k||!key(k.p256dh,65)||!key(k.auth,16)||Buffer.from(k.p256dh as string,"base64url")[0]!==4)return null;
 try{const u=new URL(x.endpoint);const h=u.hostname;
 const trusted=(h==="fcm.googleapis.com"&&/^\/(?:fcm\/send|wp)\/[^/]+/.test(u.pathname))||((h==="updates.push.services.mozilla.com"||h.endsWith(".push.services.mozilla.com")||h==="web.push.apple.com"||h.endsWith(".push.apple.com"))&&u.pathname.length>1);
 if(u.protocol!=="https:"||u.username||u.password||u.port||u.hash||!trusted)return null;
 return {endpoint:u.href,keys:{p256dh:k.p256dh as string,auth:k.auth as string}};
 }catch{return null;}
}
export function pushConfig(env:Record<string,string|undefined>){
 const pub=env.DFL_CUSTOMER_PUSH_PUBLIC_KEY,priv=env.DFL_CUSTOMER_PUSH_PRIVATE_KEY;
 return env.VERCEL_ENV==="production"&&env.DFL_CUSTOMER_PUSH_ENABLED==="true"&&key(pub,65)&&key(priv,32)?{publicKey:pub!,privateKey:priv!,subject:"mailto:contato@dafamilialanches.com.br"}:null;
}
export const validOrderId=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,160}$/.test(v);
export function orderPushState(order:Record<string,unknown>|undefined,uid:string){
 if(!order||order.userId!==uid||order.tipoEntrega!=="pickup")return "invalid";
 const s=String(order.status||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
 return s==="pronto"?"ready":["agendado","pendente","em producao"].includes(s)?"waiting":"terminal";
}
export function subscriptionExpiry(order:Record<string,unknown>,now:number){
 const scheduled=typeof order.scheduledFor==="string"?Date.parse(order.scheduledFor):NaN;
 return Math.min(now+30*DAY,Math.max(now+2*DAY,Number.isFinite(scheduled)?scheduled+DAY:0));
}
