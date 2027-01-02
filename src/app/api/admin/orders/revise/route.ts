import { after,NextRequest,NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { adminDb } from "@/lib/integration/server/admin";
import { isAdminEmail } from "@/lib/adminAuthorization";
import { integrationEventId } from "@/lib/integration/idempotency";
import { buildOrderUpdatedEvent } from "@/lib/integration/orderEvents";
import { buildOutboxRecord } from "@/lib/integration/contracts";
import { drainIntegrationOutboxEvent } from "@/lib/integration/server/relay";
import { reviseExistingOrderLines } from "@/lib/adminOrderRevision";
import { orderDateToMillis } from "@/lib/orderCompat";
import { parseRevisionAdditions,resolveRevisionAdditions } from "@/lib/integration/server/revisionCatalog";
import { revisionFenceSupported,sendRevisionFence,type RevisionFence } from "@/lib/integration/server/commercialRevisionFence";
import { createHash } from "node:crypto";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"cache-control":"private, no-store"}});
export async function POST(req:NextRequest){
 const token=req.headers.get("authorization")?.replace(/^Bearer\s+/i,"").trim();
 let uid:string;
 try{
   if(!token)return reply({ok:false,error:"UNAUTHORIZED"},401);
   const claims=await adminAuth.verifyIdToken(token,true);
   if(!claims.email||!isAdminEmail(claims.email))return reply({ok:false,error:"UNAUTHORIZED"},401);
   uid=claims.uid;
 }catch{return reply({ok:false,error:"UNAUTHORIZED"},401);}
 const body=await req.json().catch(()=>null);
 if(!body||typeof body.orderId!=="string"||!/^[A-Za-z0-9_-]{8,80}$/.test(body.orderId)||
 (body.cancelPending!==true&&body.pendingStatus!==true&&body.capability!==true&&(typeof body.base!=="string"||body.base.length>180000||typeof body.attempt!=="string"||!/^[a-zA-Z0-9-]{16,80}$/.test(body.attempt)||
 !Array.isArray(body.lines)||body.lines.length>80)))return reply({ok:false,error:"REVISION_INVALID"},400);
 try{
  const ref=adminDb.collection("Pedidos").doc(body.orderId);
  const pending=ref.collection("CommercialRevisionState").doc("current");
  // Sem a capacidade no Entregas, nada é cotado, reservado nem gravado no pedido.
  const supported=await revisionFenceSupported();
  if(body.capability===true)return reply({ok:true,supported});
  if(body.pendingStatus===true){
   const value=(await pending.get()).data();
   return reply({ok:true,attempt:typeof value?.attempt==="string"?value.attempt:null,state:value?.state??null});
  }
  // Cancellation is itself a durable decision. A delayed reserve cannot
  // resurrect a cancelled attempt; release only after the Site transaction.
  const cancelPending=async(expectedEventId?:string)=>{
   const fence=await adminDb.runTransaction(async tx=>{
    const snapshot=await tx.get(pending);
    if(!snapshot.exists)return null;
    const saved=snapshot.data()!;
    if(expectedEventId&&saved.fence?.eventId!==expectedEventId)throw Error("REVISION_PENDING");
    tx.update(pending,{state:"cancelled"});
    return saved.fence as RevisionFence;
   });
   if(!fence)return;
   // Entregas sem a capacidade nunca reservou nada: a pendência local é removida sem chamada.
   if(supported)await sendRevisionFence(fence,"release");
   await adminDb.runTransaction(async tx=>{
    const saved=(await tx.get(pending)).data();
    if(saved?.state==="cancelled"&&saved.fence?.eventId===fence.eventId)tx.delete(pending);
   });
  };
  if(body.cancelPending===true){
   if(typeof body.attempt!=="string"||!/^[a-zA-Z0-9-]{16,80}$/.test(body.attempt))throw Error("REVISION_INVALID");
   const expected=integrationEventId({event_type:"order.updated",entity_id:body.orderId,occurrence_id:"commercial-"+body.attempt});
   await cancelPending(expected);return reply({ok:true,cancelled:true});
  }
  if(!supported)throw Error("REVISION_UNSUPPORTED");
  const additions=parseRevisionAdditions(body.additions);
  const previewOnly=body.preview===true;
  if(body.quote!==undefined&&(typeof body.quote!=="string"||!/^[a-f0-9]{64}$/.test(body.quote)))throw Error("REVISION_INVALID");
  const requestHash=createHash("sha256").update(JSON.stringify(additions.length?[body.base,body.lines,additions]:[body.base,body.lines])).digest("hex");
  const initialReceipt=ref.collection("CommercialRevisions").doc(body.attempt);
  const execute=async(phase:"prepare"|"commit",activeFence?:RevisionFence,activeAttempt?:string)=>adminDb.runTransaction(async tx=>{
   const receipt=activeAttempt?ref.collection("CommercialRevisions").doc(activeAttempt):initialReceipt;
   const pendingSnap=await tx.get(pending);
   const staged=pendingSnap.data();
   const existing=await tx.get(receipt);
   if(existing.exists&&!previewOnly){
     const saved=existing.data()!;
     if(saved.actor!==uid||saved.requestHash!==requestHash)throw Error("REVISION_CONFLICT");
     return {changed:true,eventId:String(saved.eventId),replayed:true};
   }
   if(phase==="commit"&&(!activeFence||staged?.state!=="pending"||staged.fence?.eventId!==activeFence.eventId||staged.requestHash!==requestHash))throw Error("REVISION_CONFLICT");
   const snap=await tx.get(ref);
   if(!snap.exists)throw Error("ORDER_NOT_FOUND");
   const order=snap.data()!;
   const resolved=await resolveRevisionAdditions(adminDb,tx,additions);
   const change=reviseExistingOrderLines(order,body.base,body.lines,{additions:resolved});
   const quote=createHash("sha256").update(JSON.stringify([requestHash,change.itens,change.subtotal,change.taxaEntrega,change.desconto,change.total])).digest("hex");
   if(previewOnly)return {changed:change.changed,quote,subtotal:change.subtotal,fee:change.taxaEntrega,discount:change.desconto,total:change.total,items:resolved.map(row=>({name:row.name,price:row.price,quantity:row.quantity}))};
   // Previous clients may still revise simple historical lines. New product or
   // terms-based changes require a server quote that the operator reviewed.
   if((additions.length||order.commercialTerms)&&body.quote!==quote)throw Error("REVISION_QUOTE_CHANGED");
   if(!change.changed)return {changed:false,eventId:null,replayed:false};
   const revision=Number(order.commercialRevision??0)+1;
   if(!Number.isSafeInteger(revision)||revision<1)throw Error("REVISION_INVALID");
   const attempt=activeAttempt??body.attempt;
   const eventId=integrationEventId({event_type:"order.updated",entity_id:body.orderId,occurrence_id:"commercial-"+attempt});
   const fence:RevisionFence={orderId:body.orderId,eventId,revision,baseCents:Math.round(Number(order.total)*100),nextCents:Math.round(change.total*100)};
   if(phase==="prepare"){
    if(staged){
      if(staged.state!=="pending"||staged.requestHash!==requestHash||staged.actor!==uid||staged.quote!==quote)throw Error("REVISION_PENDING");
      return {prepared:true as const,fence:staged.fence as RevisionFence,attempt:String(staged.attempt)};
    }
    tx.create(pending,{state:"pending",fence,attempt,requestHash,actor:uid,quote});
    return {prepared:true as const,fence,attempt};
   }
   if(!activeFence||Object.entries(fence).some(([key,value])=>activeFence[key as keyof RevisionFence]!==value)||staged?.quote!==quote)throw Error("REVISION_STALE");
   const now=Timestamp.fromMillis(Math.max(Date.now(),orderDateToMillis(order.statusUpdatedAt)+1,orderDateToMillis(order.commercialRevisedAt)+1));
   const at=now.toDate().toISOString();
   const patch={itens:change.itens,subtotal:change.subtotal,total:change.total,taxaEntrega:change.taxaEntrega,desconto:change.desconto,commercialRevision:revision,commercialRevisionAcknowledgement:null,commercialRevisionEventId:eventId,commercialRevisedAt:now,commercialRevisedBy:uid};
   const event=buildOrderUpdatedEvent({orderId:body.orderId,order:{...order,...patch},status:String(order.status),occurredAt:at,occurrenceId:"commercial-"+attempt});
   const eventRef=adminDb.collection("integration_outbox").doc(encodeURIComponent(event.event_id));
   if((await tx.get(eventRef)).exists)throw Error("REVISION_CONFLICT");
   tx.update(ref,patch);
   tx.create(eventRef,buildOutboxRecord(event,at));
   tx.create(receipt,{actor:uid,requestHash,eventId:event.event_id,revision,at});
   tx.delete(pending);
   return {changed:true,eventId:event.event_id,replayed:false};
  });
  const prepared=await execute("prepare");
  let result=prepared;
  if("prepared" in prepared&&prepared.prepared){
    try{
      await sendRevisionFence(prepared.fence,"reserve");
      result=await execute("commit",prepared.fence,prepared.attempt);
    }catch(error){
      const code=error instanceof Error?error.message:"";
      // Unknown transport/transaction outcomes remain resumable with the exact
      // proposal. Only a definitive refusal is compensated.
      if(/^REVISION_(?:OPERATIONAL_CONFLICT|PAYMENT_REVIEW|STALE|QUOTE_CHANGED|CONFLICT|UNAVAILABLE)$/.test(code)&&code!=="REVISION_UNAVAILABLE")
        await cancelPending(prepared.fence.eventId);
      throw error;
    }
  }
  if("eventId" in result&&result.eventId){const id=result.eventId;after(async()=>{await drainIntegrationOutboxEvent(id).catch(()=>null);});}
  return reply({ok:true,...result});
 }catch(e){
   const code=e instanceof Error?e.message:"";
   return code==="ORDER_NOT_FOUND"?reply({ok:false,error:code},404):/^REVISION_[A-Z_]+$/.test(code)?reply({ok:false,error:code},409):reply({ok:false,error:"REVISION_UNAVAILABLE"},503);
 }
}
