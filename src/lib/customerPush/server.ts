import "server-only";
import {createHash,randomUUID} from "node:crypto";
import {FieldValue} from "firebase-admin/firestore";
import {sendNotification} from "web-push";
import {adminDb} from "@/lib/integration/server/admin";
import {orderPushState,orderPushEvent,deliveryPushEnabled,parseSubscription,pushConfig,subscriptionExpiry,validOrderId,type CustomerSubscription,type CustomerPushEvent} from "./policy";
const orders=adminDb.collection("customer_push_orders_v1");
const devices=adminDb.collection("customer_push_devices_v1");
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
const refFor=(id:string)=>orders.doc(hash("order:"+id));
// Legacy records are pickup-only; unknown event values never dispatch.
const recordedEvent=(d:Record<string,unknown>|undefined):CustomerPushEvent|null=>d?.eventKind===undefined?"ready":d.eventKind==="ready"||d.eventKind==="dispatched"||d.eventKind==="redelivery"?d.eventKind:null;
// Um aviso já enviado não se repete; uma nova rodada de tentativa é outro aviso.
const roundOf=(order:Record<string,unknown>|undefined)=>Number((order?.redelivery as {version?:unknown}|undefined)?.version)||0;
const spent=(d:Record<string,unknown>|undefined,event:CustomerPushEvent,round:number)=>Boolean(d&&["claimed","accepted","uncertain"].includes(String(d.state))&&recordedEvent(d)===event&&(event!=="redelivery"||d.round===round));
const clean={subscription:FieldValue.delete(),nextCheckAt:FieldValue.delete(),deviceId:FieldValue.delete(),claimedAt:FieldValue.delete(),claim:FieldValue.delete()};
export async function customerPushInfo(id:string,uid:string,pilotAuthorized=false,deviceFingerprint?:string){
 const [order,record]=await Promise.all([adminDb.doc("Pedidos/"+id).get(),refFor(id).get()]);
 const value=order.data();
 const eventKind=orderPushEvent(value,uid,deliveryPushEnabled(process.env));if(!eventKind)return null;
 const data=record.data(),cfg=pushConfig(process.env);
 const enabled=data?.uid===uid&&recordedEvent(data)===eventKind&&data?.state==="pending"&&data.expiresAt>Date.now();
 const authorized=Boolean(cfg&&(!cfg.pilotOnly||pilotAuthorized));
 const available=authorized&&orderPushState(value,uid,eventKind)==="waiting"&&!spent(data,eventKind,roundOf(value));
 let deviceLinked=false;
 if(enabled&&deviceFingerprint&&/^[a-f0-9]{64}$/.test(deviceFingerprint)&&data?.deviceId===deviceFingerprint){
  const owner=(await devices.doc(deviceFingerprint).get()).data();
  deviceLinked=owner?.uid===uid&&owner?.generation===data.generation&&Boolean(parseSubscription(data.subscription));
 }
 return {available,enabled,deviceLinked,publicKey:authorized?cfg?.publicKey:undefined};
}
export async function enableCustomerPush(id:string,uid:string,subscription:CustomerSubscription,pilotAuthorized=false){
 const cfg=pushConfig(process.env);if(!cfg||(cfg.pilotOnly&&!pilotAuthorized))return false;
 const deviceId=hash(subscription.endpoint),ref=refFor(id),device=devices.doc(deviceId),now=Date.now();
 return adminDb.runTransaction(async tx=>{
  const [order,current,owner]=await Promise.all([tx.get(adminDb.doc("Pedidos/"+id)),tx.get(ref),tx.get(device)]);
  const value=order.data(),previous=current.data(),eventKind=orderPushEvent(value,uid,deliveryPushEnabled(process.env));
  if(!value||!eventKind||orderPushState(value,uid,eventKind)!=="waiting"||spent(previous,eventKind,roundOf(value)))return false;
  const generation=owner.data()?.uid===uid&&typeof owner.data()?.generation==="string"?owner.data()!.generation:randomUUID();
  tx.set(device,{uid,generation,updatedAt:now});
  tx.set(ref,{orderId:id,uid,deviceId,generation,subscription,eventKind,...(eventKind==="redelivery"?{round:roundOf(value)}:{}),pilot:cfg.pilotOnly,state:"pending",consentedAt:now,expiresAt:subscriptionExpiry(value,now),nextCheckAt:now});
  return true;
 });
}
export async function disableCustomerPush(id:string,uid:string){
 const ref=refFor(id);
 return adminDb.runTransaction(async tx=>{
  const [order,record]=await Promise.all([tx.get(adminDb.doc("Pedidos/"+id)),tx.get(ref)]);
  if(order.data()?.userId!==uid)return false;
  if(record.data()?.uid===uid&&["pending","claimed"].includes(record.data()!.state))tx.update(ref,{...clean,state:"cancelled",finishedAt:Date.now()});
  return true;
 });
}
export async function notifyCustomerPickupReady(id:string){
 const cfg=pushConfig(process.env);if(!cfg||!validOrderId(id))return;
 const ref=refFor(id),now=Date.now(),claim=randomUUID();
 const data=await adminDb.runTransaction(async tx=>{
  const current=await tx.get(ref),d=current.data();
  if(!d||d.state!=="pending")return null;
  if(cfg.pilotOnly&&d.pilot!==true){tx.update(ref,{nextCheckAt:now+3600000});return null;}
  if(!d.deviceId||!Number.isFinite(d.expiresAt)||d.expiresAt<=now){tx.update(ref,{...clean,state:"expired",finishedAt:now});return null;}
  const [order,owner]=await Promise.all([tx.get(adminDb.doc("Pedidos/"+id)),tx.get(devices.doc(d.deviceId))]);
  const eventKind=recordedEvent(d);
  if(eventKind!=="ready"&&!deliveryPushEnabled(process.env)){tx.update(ref,{...clean,state:"suppressed",finishedAt:now});return null;}
  const state=eventKind?orderPushState(order.data(),d.uid,eventKind):"invalid";
  if(owner.data()?.uid!==d.uid||owner.data()?.generation!==d.generation||!parseSubscription(d.subscription)||state==="invalid"||state==="terminal"){tx.update(ref,{...clean,state:"suppressed",finishedAt:now});return null;}
  if(state!=="ready"){tx.update(ref,{nextCheckAt:now+120000});return null;}
  tx.update(ref,{state:"claimed",claim,claimedAt:now,nextCheckAt:FieldValue.delete()});return d;
 });
 if(!data)return;
 let outcome="uncertain";
 try{
  // Re-read immediately before sending; a cancellation or device reassignment suppresses it.
  const eventKind=recordedEvent(data);
  const [fresh,order,owner]=await Promise.all([ref.get(),adminDb.doc("Pedidos/"+id).get(),devices.doc(data.deviceId).get()]);
  if(!eventKind||(eventKind!=="ready"&&!deliveryPushEnabled(process.env))||fresh.data()?.state!=="claimed"||fresh.data()?.claim!==claim||recordedEvent(fresh.data())!==eventKind||owner.data()?.uid!==data.uid||owner.data()?.generation!==data.generation||orderPushState(order.data(),data.uid,eventKind)!=="ready")outcome="suppressed";
  else{
   const sub=parseSubscription(data.subscription);
   if(!sub)outcome="suppressed";
   else{const result=await sendNotification(sub,JSON.stringify({channel:"dfl.customer.order",status:eventKind,orderId:id,tag:hash(eventKind+":"+id).slice(0,32)}),{TTL:300,urgency:"high",topic:hash(eventKind+":"+id).slice(0,32),timeout:8000,vapidDetails:{subject:cfg.subject,publicKey:cfg.publicKey,privateKey:cfg.privateKey}});outcome=result.statusCode>=200&&result.statusCode<300?"accepted":"uncertain";}
  }
 }catch(error){const code=(error as {statusCode?:number})?.statusCode;outcome=code===404||code===410?"expired":"uncertain";}
 await adminDb.runTransaction(async tx=>{const snap=await tx.get(ref);if(snap.data()?.state==="claimed"&&snap.data()?.claim===claim)tx.update(ref,{...clean,state:outcome,finishedAt:Date.now()});});
}
export async function notifyCustomerPickupFromOutbox(eventId:string){
 if(!pushConfig(process.env)||!eventId||eventId.length>400)return;
 const event=(await adminDb.doc("integration_outbox/"+encodeURIComponent(eventId)).get()).data();
 if(event?.entity_type==="order"&&event.source_system==="dfl_site"&&event.event_type==="order.updated"&&validOrderId(event.entity_id))await notifyCustomerPickupReady(event.entity_id);
}
export async function drainCustomerPush(){
 if(!pushConfig(process.env))return;
 const due=await orders.where("nextCheckAt","<=",Date.now()).orderBy("nextCheckAt").limit(8).get();
 await Promise.allSettled(due.docs.map(d=>notifyCustomerPickupReady(d.data().orderId)));
 // Claimed records are never retried after an ambiguous crash; erase capability material.
 const old=await orders.where("claimedAt","<=",Date.now()-600000).limit(8).get();
 await Promise.allSettled(old.docs.map(d=>adminDb.runTransaction(async tx=>{const fresh=await tx.get(d.ref);if(fresh.data()?.state==="claimed")tx.update(d.ref,{...clean,state:"uncertain",finishedAt:Date.now(),claimedAt:FieldValue.delete()});else if(fresh.data()?.claimedAt)tx.update(d.ref,{claimedAt:FieldValue.delete()});})));
}
