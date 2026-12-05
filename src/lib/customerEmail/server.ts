import "server-only";
import { createHash,createHmac,randomBytes,timingSafeEqual } from "node:crypto";
import { Timestamp,FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/integration/server/admin";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { DAY,EMAIL_SENDER,EMAIL_REPLY_TO,emailAddress,orderMailEnabled,retentionConfig,retentionEligible,orderEmail,retentionEmail } from "./policy";
const jobs=adminDb.collection("customer_email_jobs_v1");
const prefs=adminDb.collection("customer_email_preferences_v1");
const digest=(s:string)=>createHash("sha256").update(s).digest("hex");
const nowMs=()=>Date.now();
const limit=200;
export function recordCustomerEmail(tx:FirebaseFirestore.Transaction,orderId:string,uid:string,email:unknown,verified:boolean){
 const address=emailAddress(email);if(!verified||!address)return;
 const now=nowMs();
 // Private records: no Firestore client access; no implicit marketing consent.
 const retention=retentionConfig(process.env);
 if(retention)tx.set(prefs.doc(uid),{lastOrderAt:now,nextEligibleAt:now+retention.days*DAY},{merge:true});
 if(orderMailEnabled(process.env))tx.create(jobs.doc(digest("order:"+orderId)),{kind:"order",orderId,uid,email:address,state:"pending",createdAt:now});
}
export async function getEmailPreference(uid:string){
 const snap=await prefs.doc(uid).get();return snap.data()?.optIn===true;
}
export async function setEmailPreference(uid:string,email:unknown,enabled:boolean){
 const address=emailAddress(email);
 if(enabled&&!address)throw Error("VERIFIED_EMAIL_REQUIRED");
 await adminDb.runTransaction(async tx=>{
   const ref=prefs.doc(uid),old=(await tx.get(ref)).data()||{};
   tx.set(ref,{optIn:enabled,email:enabled?address:FieldValue.delete(),consentVersion:"2026-12-05",consentUpdatedAt:nowMs(),consentNonce:randomBytes(16).toString("hex"),nextEligibleAt:Math.max(Number(old.nextEligibleAt)||0,nowMs()+((process.env.DFL_RETENTION_INACTIVE_DAYS==="15"?15:30)*DAY))},{merge:true});
 });
}
export function unsubscribeToken(uid:string,nonce:string){
 const secret=process.env.DFL_EMAIL_UNSUBSCRIBE_SECRET||"";
 if(secret.length<32)throw Error("NOT_CONFIGURED");
 const raw=Buffer.from(JSON.stringify({uid,nonce})).toString("base64url");
 return raw+"."+createHmac("sha256",secret).update(raw).digest("hex");
}
export async function unsubscribe(token:string){
 const secret=process.env.DFL_EMAIL_UNSUBSCRIBE_SECRET||"";
 if(secret.length<32||token.length>1000)return false;
 const [raw,sig,...rest]=token.split(".");
 if(rest.length||!raw||!sig||!/^[a-f0-9]{64}$/.test(sig))return false;
 const expected=createHmac("sha256",secret).update(raw).digest();
 if(!timingSafeEqual(Buffer.from(sig,"hex"),expected))return false;
 let obj:{uid?:string;nonce?:string};try{obj=JSON.parse(Buffer.from(raw,"base64url").toString("utf8"));}catch{return false;}
 if(!obj||typeof obj.uid!=="string"||typeof obj.nonce!=="string"||!obj.uid||obj.uid.includes("/")||!obj.nonce)return false;
 return adminDb.runTransaction(async tx=>{
  const ref=prefs.doc(obj.uid!),data=(await tx.get(ref)).data();
  if(!data||data.consentNonce!==obj.nonce)return false;
  tx.update(ref,{optIn:false,email:FieldValue.delete(),consentUpdatedAt:nowMs()});return true;
 });
}
async function reserveJob(id:string){
 return adminDb.runTransaction(async tx=>{
  const ref=jobs.doc(id),snap=await tx.get(ref),data=snap.data();
  if(!data||data.state!=="pending")return null;
  if(nowMs()-Number(data.createdAt)>DAY){tx.update(ref,{state:"expired",email:FieldValue.delete()});return null;}
  const budget=adminDb.doc("customer_email_budget_v1/"+new Date().toISOString().slice(0,10));
  const used=Number((await tx.get(budget)).data()?.reserved)||0;
  if(used>=limit)return null;
  tx.set(budget,{reserved:used+1},{merge:true});
  tx.update(ref,{state:"claimed",claimedAt:nowMs()});return data;
 });
}
async function send(id:string){
 if(!orderMailEnabled(process.env))return;
 const data=await reserveJob(id);if(!data)return;
 const ref=jobs.doc(id);
 try{
  const user=await adminAuth.getUser(data.uid);
  if(!user.emailVerified||emailAddress(user.email)!==data.email){await ref.update({state:"suppressed",email:FieldValue.delete()});return;}
  let payload;
  if(data.kind==="order"){
   const order=(await adminDb.doc("Pedidos/"+data.orderId).get()).data();
   if(!order||order.userId!==data.uid||emailAddress(order.userEmail)!==data.email){await ref.update({state:"suppressed",email:FieldValue.delete()});return;}
   payload=orderEmail(data.orderId,order);
  }else if(data.kind==="retention"){
   const cfg=retentionConfig(process.env),current=(await prefs.doc(data.uid).get()).data();
   if(!cfg||!current?.optIn||current.consentNonce!==data.nonce||Number(current.lastOrderAt)>data.lastOrderAt||current.email!==data.email||data.expiresAt<=nowMs()){await ref.update({state:"suppressed",email:FieldValue.delete()});return;}
   const reward=(await adminDb.doc("Usuarios/"+data.uid+"/RecompensasRecebidas/"+data.rewardId).get()).data();
   if(!reward||reward.used===true){await ref.update({state:"suppressed",email:FieldValue.delete()});return;}
   payload=retentionEmail(data.code,data.value,data.minimum,data.expiresAt,"https://dafamilialanches.com.br/preferencias-email?token="+encodeURIComponent(unsubscribeToken(data.uid,data.nonce)));
  }else{await ref.update({state:"suppressed",email:FieldValue.delete()});return;}
  const response=await fetch("https://api.brevo.com/v3/smtp/email",{method:"POST",headers:{"api-key":process.env.DFL_BREVO_API_KEY!,"content-type":"application/json"},body:JSON.stringify({sender:{name:"Da Família Lanches",email:EMAIL_SENDER},replyTo:{name:"Da Família Lanches",email:EMAIL_REPLY_TO},to:[{email:data.email,contactPixelTrackingConsent:false}],...payload,headers:{IdempotencyKey:id},tags:[data.kind==="order"?"dfl-order":"dfl-retention"]}),signal:AbortSignal.timeout(9000),redirect:"error"});
  const body=await response.json().catch(()=>null);
  // Never retry ambiguous provider outcomes (including a crash after acceptance).
  await ref.update({state:response.ok&&typeof body?.messageId==="string"?"accepted":"uncertain",finishedAt:nowMs(),email:FieldValue.delete()});
 }catch{await ref.update({state:"uncertain",finishedAt:nowMs(),email:FieldValue.delete()}).catch(()=>{});}
}
export async function sendCustomerOrderEmail(orderId:string){await send(digest("order:"+orderId));}
async function prepareRetention(){
 const cfg=retentionConfig(process.env);if(!cfg)return;
 const now=nowMs(),due=await prefs.where("nextEligibleAt","<=",now).orderBy("nextEligibleAt").limit(10).get();
 for(const snap of due.docs){
  const uid=snap.id,seed=snap.data();
  if(!retentionEligible(seed,now,cfg.days)){await snap.ref.update({nextEligibleAt:now+DAY},{lastUpdateTime:snap.updateTime!}).catch(()=>{});continue;}
  // Confirm actual latest order, not a client-editable profile count.
  const last=await adminDb.collection("Pedidos").where("userId","==",uid).orderBy("data","desc").limit(1).get();
  const at=last.docs[0]?.data()?.data?.toMillis?.();
  if(!Number.isFinite(at)||now-at<cfg.days*DAY){await snap.ref.update({nextEligibleAt:now+DAY},{lastUpdateTime:snap.updateTime!}).catch(()=>{});continue;}
  const user=await adminAuth.getUser(uid).catch(()=>null);
  if(!user?.emailVerified||emailAddress(user.email)!==seed.email){await snap.ref.update({nextEligibleAt:now+30*DAY},{lastUpdateTime:snap.updateTime!}).catch(()=>{});continue;}
  const rewardId="retention-"+digest(uid+":"+Math.floor(now/(30*DAY))).slice(0,32),code="VOLTA-"+randomBytes(6).toString("hex").toUpperCase(),expiresAt=now+7*DAY;
  await adminDb.runTransaction(async tx=>{
   const p=await tx.get(snap.ref),current=p.data();
   if(!current||!retentionEligible(current,now,cfg.days)||current.consentNonce!==seed.consentNonce||current.lastOrderAt!==seed.lastOrderAt)return;
   const reward=adminDb.doc("Usuarios/"+uid+"/RecompensasRecebidas/"+rewardId);
   const job=jobs.doc(digest("retention:"+uid+":"+rewardId));
   const [oldReward,oldJob]=await Promise.all([tx.get(reward),tx.get(job)]);if(oldReward.exists||oldJob.exists){tx.update(snap.ref,{nextEligibleAt:now+30*DAY});return;}
   tx.create(reward,{code,description:"Cupom de reativação Da Família",discountType:"fixed",discountValue:cfg.value,minOrder:cfg.minimum,used:false,expiresAt:Timestamp.fromMillis(expiresAt),createdAt:FieldValue.serverTimestamp()});
   tx.create(job,{kind:"retention",uid,email:current.email,nonce:current.consentNonce,lastOrderAt:current.lastOrderAt,rewardId,code,value:cfg.value,minimum:cfg.minimum,expiresAt,state:"pending",createdAt:now});
   tx.update(snap.ref,{lastReservedAt:now,nextEligibleAt:now+30*DAY});
  });
 }
}
export async function drainCustomerEmails(){
 if(!orderMailEnabled(process.env))return;
 await prepareRetention().catch(()=>console.warn("[customer-email] retention deferred"));
 const pending=await jobs.where("state","==","pending").limit(8).get();
 for(const job of pending.docs)await send(job.id);
}
