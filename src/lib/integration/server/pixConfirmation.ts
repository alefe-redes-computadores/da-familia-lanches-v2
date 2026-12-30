import "server-only";
import { createHash } from "node:crypto";
import { adminDb } from "./admin";
import { integrationEventFingerprint, assertIntegrationReceipt } from "./receiptIntegrity";
import { buildIntegrationEvent,buildOutboxRecord,type IntegrationEventEnvelope } from "../contracts";
import { drainIntegrationOutboxEvent } from "./relay";
import { pixNoticeAuthorized, pixPaid } from "../pixCustomerPolicy";
const text=(v:unknown)=>typeof v==="string"?v.trim():"";
const norm=(v:unknown)=>text(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export function parsePixConfirmation(event:IntegrationEventEnvelope){
 const p=event.payload as Record<string,unknown>,orderId=text(p?.orderId),deliveryId=text(p?.deliveryId),confirmedAt=text(p?.confirmedAt),amountCents=p?.amountCents;
 const conversion=p?.cashToPixV1===true;
 if(p?.cashToPixV1!==undefined&&!conversion)throw Error("Conversão Pix inválida.");
 const id="pix-entregas-v1-"+createHash("sha256").update(JSON.stringify(conversion?[orderId,confirmedAt,amountCents,"cash_to_pix_v1"]:[orderId,confirmedAt,amountCents])).digest("hex");
 if(event.source_system!=="dfl_entregas"||event.event_type!=="delivery.payment_confirmed"||event.entity_type!=="delivery"||!/^[A-Za-z0-9_-]{1,160}$/.test(orderId)||
 deliveryId!=="site-order-v1__"+encodeURIComponent(orderId)||event.entity_id!==deliveryId||p?.method!=="pix"||p?.paid!==true||
 !Number.isSafeInteger(amountCents)||Number(amountCents)<=0||confirmedAt!==event.occurred_at||!Number.isFinite(Date.parse(confirmedAt))||Date.parse(confirmedAt)>Date.now()+30000||event.event_id!==id)throw Error("Confirmação Pix inválida.");
 return {orderId,deliveryId,confirmedAt,amountCents:Number(amountCents),...(conversion?{cashToPixV1:true as const}:{})};
}
export async function consumePixConfirmation(event:IntegrationEventEnvelope){
 if(process.env.DFL_BOT_PIX_SYNC_ENABLED!=="true"&&process.env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION!=='1')throw Error("Sincronização Pix desativada.");
 const fingerprint=integrationEventFingerprint(event);
 const p=parsePixConfirmation(event),inbox=adminDb.collection("integration_inbox").doc(event.event_id),orderRef=adminDb.collection("Pedidos").doc(p.orderId);
 const mirrorId="pix-site-v1-"+createHash("sha256").update(event.event_id).digest("hex");
 const result=await adminDb.runTransaction(async tx=>{
  const [seen,snap]=await Promise.all([tx.get(inbox),tx.get(orderRef)]),o=snap.data()||{};
  if(seen.exists)assertIntegrationReceipt(event,seen.data(),"order",p.orderId,fingerprint);
  const conversion=p.cashToPixV1===true;
  if(!snap.exists||o.sourceSystem!=="dfl_site"||/cancel|reembols|devolv/.test(norm(o.status))||Math.round(Number(o.total)*100)!==p.amountCents)throw Error("Pagamento diverge da autoridade comercial.");
  if(conversion){
    // Receiver-first compatibility: nothing can convert while this separate flag is OFF.
    if(process.env.DFL_SITE_CASH_PIX_V1_ENABLED!=="true")throw Error("Conversão Pix desativada.");
    if(seen.exists){
      const proof=o.dflCashPixConversionV1;
      if(seen.data()?.local_entity_id!==p.orderId||proof?.eventId!==event.event_id||proof?.confirmedAt!==p.confirmedAt||proof?.amountCents!==p.amountCents||norm(o.metodoPagamento)!=="pix"||!pixPaid(o))throw Error("Recibo de conversão conflitante.");
      return {already_processed:true,cash_to_pix_confirmed:true};
    }
    // A commercial cash order must still be unpaid, with no prior Pix proof.
    // Never convert card, split payments, or an independently settled order.
    if(norm(o.metodoPagamento)!=="dinheiro"||pixPaid(o)||o.dflPixConfirmationAt||o.dflCashPixConversionV1||o.paymentSplits?.length||o.payment_splits?.length||o.dflPixConfirmationEventId)throw Error("Conversão diverge da autoridade comercial.");
  }else{
    if(!norm(o.metodoPagamento).includes("pix"))throw Error("Pagamento diverge da autoridade comercial.");
    if(seen.exists){if(seen.data()?.local_entity_id!==p.orderId)throw Error("Recibo Pix conflitante.");return {already_processed:true};}
  }
  const existing=text(o.dflPixConfirmationAt);
  // An independent admin confirmation may win the race. Never overwrite its proof or notify choice.
  if((o.dflPixConfirmationSource==="site_baixa"||process.env.DFL_BOT_PIX_CONFIRMATION_V2_ENABLED==="true"||process.env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION==='1')&&(o.isPaid===true||o.pago===true||["paid","pago","approved","aprovado","confirmed","confirmado"].includes(norm(o.paymentStatus||o.statusPagamento)))&&existing){
    const now=new Date().toISOString();
    tx.create(inbox,{event_id:event.event_id,event_type:event.event_type,source_system:event.source_system,entity_type:event.entity_type,entity_id:event.entity_id,schema_version:event.schema_version,event_fingerprint_v1:fingerprint,status:"processed",local_entity_type:"order",local_entity_id:p.orderId,received_at:now,processed_at:now,updated_at:now});
    return {already_processed:false};
  }
  if(existing&&(!Number.isFinite(Date.parse(existing))||Date.parse(existing)>Date.parse(p.confirmedAt)))throw Error("Confirmação Pix superada.");
  const now=new Date().toISOString();
  tx.update(orderRef,{...(conversion?{metodoPagamento:"pix",trocoPara:null,troco:null,dflCashPixConversionV1:{eventId:event.event_id,confirmedAt:p.confirmedAt,amountCents:p.amountCents,previousMethod:o.metodoPagamento,previousChangeFor:o.trocoPara??null,previousLegacyChange:o.troco??null}}:{}),isPaid:true,paymentStatus:"paid",dflPixConfirmationAt:p.confirmedAt,dflPixConfirmationEventId:event.event_id,dflPixConfirmationSource:"dfl_entregas",...(process.env.DFL_BOT_PIX_CONFIRMATION_V2_ENABLED==="true"?{dflPixNotifyRequested:(event.payload as Record<string,unknown>).notifyCustomer===true&&pixNoticeAuthorized(o,p.confirmedAt)}: {})});
  const mirror=buildIntegrationEvent({event_id:mirrorId,event_type:"order.payment_confirmed",occurred_at:now,source_system:"dfl_site",entity_type:"order",entity_id:p.orderId,causation_id:event.event_id,correlation_id:p.orderId,payload:{...p,method:"pix",paid:true}});
  tx.create(adminDb.collection("integration_outbox").doc(encodeURIComponent(mirrorId)),buildOutboxRecord(mirror,now));
  tx.create(inbox,{event_id:event.event_id,event_type:event.event_type,source_system:event.source_system,entity_type:event.entity_type,entity_id:event.entity_id,schema_version:event.schema_version,event_fingerprint_v1:fingerprint,status:"processed",local_entity_type:"order",local_entity_id:p.orderId,received_at:now,processed_at:now,updated_at:now});
  return {already_processed:false,...(conversion?{cash_to_pix_confirmed:true}:{})};
 });
 const ack=await drainIntegrationOutboxEvent(mirrorId).catch(()=>null);
 return {...result,mirrored:ack?.sent===1};
}
