import "server-only";
import { createHash } from "node:crypto";
import { adminDb } from "./admin";
import { buildIntegrationEvent, buildOutboxRecord, type IntegrationEventEnvelope } from "../contracts";
import { phoneCanonicalE164BR } from "@/lib/phoneBR";
import { drainIntegrationOutboxEvent } from "./relay";

const text=(v:unknown)=>typeof v==="string"?v.trim():"";
const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
const revisionPattern=/^contact-r85-[a-f0-9]{64}$/;
const digits=(v:unknown)=>text(v).replace(/\D/g,"");
const comparable=(v:unknown)=>{const d=digits(v);return d.startsWith("55")&&(d.length===12||d.length===13)?d.slice(2):d;};
export function parseContactCorrection(event:IntegrationEventEnvelope){
  const p=obj(event.payload),orderId=text(p.orderId),deliveryId=text(p.deliveryId),revision=text(p.revision),previousRevision=text(p.previousRevision);
  const expectedPhone=text(p.expectedPhone),phone=phoneCanonicalE164BR(p.phoneE164);
  const actorUid=text(p.actorUid);
  if(event.event_type!=="delivery.contact_correction_requested"||event.source_system!=="dfl_entregas"||event.entity_type!=="delivery"||
     !/^[A-Za-z0-9_-]{1,160}$/.test(orderId)||deliveryId!=="site-order-v1__"+encodeURIComponent(orderId)||event.entity_id!==deliveryId||
     !revisionPattern.test(revision)||(previousRevision&&!revisionPattern.test(previousRevision))||revision===previousRevision||
     event.event_id!==revision||!phone||phone!==p.phoneE164||!/^\d{0,16}$/.test(expectedPhone)||
     typeof p.consent!=="boolean"||!actorUid||actorUid.length>128)throw Error("Correção de contato inválida.");
  return {orderId,deliveryId,revision,previousRevision,expectedPhone,phone,consent:p.consent,actorUid};
}

/** Autoridade Site. Compare-and-set por revisão e telefone anterior, sem alterar identidade,
 * estado comercial, perfil Google, valores ou mensagens já encaminhadas. */
export async function consumeContactCorrection(event:IntegrationEventEnvelope){
  const p=parseContactCorrection(event);
  const inbox=adminDb.collection("integration_inbox").doc(p.revision);
  const orderRef=adminDb.collection("Pedidos").doc(p.orderId);
  const mirrorId="contact-mirror-r85-"+createHash("sha256").update(p.revision).digest("hex");
  const fingerprint=createHash("sha256").update(JSON.stringify(p)).digest("hex");
  const result=await adminDb.runTransaction(async tx=>{
    const [seen,snap]=await Promise.all([tx.get(inbox),tx.get(orderRef)]);
    if(!snap.exists)throw Error("Pedido do Site não encontrado.");
    const order=snap.data()||{},customer=obj(order.customerSnapshot);
    if(order.sourceSystem!=="dfl_site")throw Error("Pedido fora da autoridade Site.");
    if(seen.exists){
      if(seen.data()?.request_fingerprint!==fingerprint)throw Error("Identificador de correção conflitante.");
      if(order.contactCorrectionEventId!==p.revision)throw Error("Correção superada; atualize o pedido.");
      return {already_processed:true};
    }
    if(/cancel|finaliz|entregue|conclu/i.test(text(order.status).normalize("NFD").replace(/[\u0300-\u036f]/g,""))||order.deliveryOperationalCompleted===true)
      throw Error("Pedido encerrado; correção bloqueada.");
    if(text(order.contactCorrectionEventId)!==p.previousRevision||
       comparable(customer.phoneE164||customer.phone||order.userPhone)!==comparable(p.expectedPhone))
      throw Error("Contato alterado em outra sessão; atualize o pedido.");
    const now=new Date().toISOString(),phone=p.phone.slice(3);
    if(p.consent&&(order.whatsappNotificationsOptOut===true||order.whatsappOptOut===true||order.messagingOptOut===true||Boolean(order.whatsappNotificationsConsentRevokedAt)))throw Error('Pedido com revogação de avisos; corrija sem reativar o consentimento.');
    // Não herdar consentimento do telefone anterior. Nenhuma mensagem é criada por esta ação.
    tx.update(orderRef,{customerSnapshot:{...customer,phone,phoneE164:p.phone},userPhone:phone,
      contactCorrectionEventId:p.revision,contactCorrectedAt:now,contactCorrectedBy:p.actorUid,
      whatsappNotificationsConsent:p.consent,
      whatsappNotificationsConsentAt:p.consent?now:null,
      whatsappNotificationsConsentSource:p.consent?"operator_r85_confirmed":null});
    const mirror=buildIntegrationEvent({
      event_id:mirrorId,event_type:"order.contact_corrected",occurred_at:now,source_system:"dfl_site",
      entity_type:"order",entity_id:p.orderId,correlation_id:p.orderId,causation_id:p.revision,
      payload:{orderId:p.orderId,deliveryId:p.deliveryId,revision:p.revision,previousRevision:p.previousRevision,
        phoneE164:p.phone,consent:p.consent,correctedAt:now},
    });
    tx.create(adminDb.collection("integration_outbox").doc(encodeURIComponent(mirrorId)),buildOutboxRecord(mirror,now));
    tx.create(inbox,{event_id:p.revision,event_type:event.event_type,source_system:"dfl_entregas",entity_type:"delivery",
      entity_id:p.deliveryId,schema_version:event.schema_version,status:"processed",local_entity_type:"order",
      local_entity_id:p.orderId,request_fingerprint:fingerprint,received_at:now,processed_at:now,updated_at:now});
    return {already_processed:false};
  });
  // O espelho é durável; erro de transporte não desfaz a autoridade já gravada.
  const mirror=await drainIntegrationOutboxEvent(mirrorId).catch(()=>null);
  const mirrorSnap=await adminDb.collection("integration_outbox").doc(encodeURIComponent(mirrorId)).get();
  return {...result,contact_revision:p.revision,mirrored:mirror?.sent===1||mirrorSnap.data()?.status==="sent"};
}
