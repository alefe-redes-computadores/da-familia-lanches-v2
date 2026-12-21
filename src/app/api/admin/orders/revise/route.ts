import { after,NextRequest,NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { adminDb } from "@/lib/integration/server/admin";
import { isAdminEmail } from "@/lib/adminAuthorization";
import { buildOrderUpdatedEvent } from "@/lib/integration/orderEvents";
import { buildOutboxRecord } from "@/lib/integration/contracts";
import { drainIntegrationOutboxEvent } from "@/lib/integration/server/relay";
import { reviseExistingOrderLines } from "@/lib/adminOrderRevision";
import { orderDateToMillis } from "@/lib/orderCompat";
import { createHash } from "node:crypto";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"cache-control":"private, no-store"}});
export async function POST(req:NextRequest){
 const token=req.headers.get("authorization")?.replace(/^Bearer\s+/i,"").trim();
 let uid:string;
 try{
   if(!token)return reply({ok:false,error:"UNAUTHORIZED"},401);
   const claims=await adminAuth.verifyIdToken(token);
   if(!claims.email||!isAdminEmail(claims.email))return reply({ok:false,error:"UNAUTHORIZED"},401);
   uid=claims.uid;
 }catch{return reply({ok:false,error:"UNAUTHORIZED"},401);}
 const body=await req.json().catch(()=>null);
 if(!body||typeof body.orderId!=="string"||!/^[A-Za-z0-9_-]{8,80}$/.test(body.orderId)||
 typeof body.base!=="string"||body.base.length>180000||typeof body.attempt!=="string"||!/^[a-zA-Z0-9-]{16,80}$/.test(body.attempt)||
 !Array.isArray(body.lines)||body.lines.length>80)return reply({ok:false,error:"REVISION_INVALID"},400);
 const requestHash=createHash("sha256").update(JSON.stringify([body.base,body.lines])).digest("hex");
 try{
  const ref=adminDb.collection("Pedidos").doc(body.orderId);
  const receipt=ref.collection("CommercialRevisions").doc(body.attempt);
  const result=await adminDb.runTransaction(async tx=>{
   const existing=await tx.get(receipt);
   if(existing.exists){
     const saved=existing.data()!;
     if(saved.actor!==uid||saved.requestHash!==requestHash)throw Error("REVISION_CONFLICT");
     return {changed:true,eventId:String(saved.eventId),replayed:true};
   }
   const snap=await tx.get(ref);
   if(!snap.exists)throw Error("ORDER_NOT_FOUND");
   const order=snap.data()!;
   const change=reviseExistingOrderLines(order,body.base,body.lines);
   if(!change.changed)return {changed:false,eventId:null,replayed:false};
   const revision=Number(order.commercialRevision??0)+1;
   if(!Number.isSafeInteger(revision)||revision<1)throw Error("REVISION_INVALID");
   const now=Timestamp.fromMillis(Math.max(Date.now(),orderDateToMillis(order.statusUpdatedAt)+1,orderDateToMillis(order.commercialRevisedAt)+1));
   const at=now.toDate().toISOString();
   const patch={itens:change.itens,subtotal:change.subtotal,total:change.total,commercialRevision:revision,commercialRevisedAt:now,commercialRevisedBy:uid};
   const event=buildOrderUpdatedEvent({orderId:body.orderId,order:{...order,...patch},status:String(order.status),occurredAt:at,occurrenceId:"commercial-"+body.attempt});
   const eventRef=adminDb.collection("integration_outbox").doc(encodeURIComponent(event.event_id));
   if((await tx.get(eventRef)).exists)throw Error("REVISION_CONFLICT");
   tx.update(ref,patch);
   tx.create(eventRef,buildOutboxRecord(event,at));
   tx.create(receipt,{actor:uid,requestHash,eventId:event.event_id,revision,at});
   return {changed:true,eventId:event.event_id,replayed:false};
  });
  if(result.eventId){const id=result.eventId;after(async()=>{await drainIntegrationOutboxEvent(id).catch(()=>null);});}
  return reply({ok:true,...result});
 }catch(e){
   const code=e instanceof Error?e.message:"";
   return code==="ORDER_NOT_FOUND"?reply({ok:false,error:code},404):/^REVISION_[A-Z_]+$/.test(code)?reply({ok:false,error:code},409):reply({ok:false,error:"REVISION_UNAVAILABLE"},503);
 }
}
