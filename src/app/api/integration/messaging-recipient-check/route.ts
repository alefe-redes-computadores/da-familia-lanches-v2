import { NextRequest,NextResponse } from "next/server";
import { adminDb } from "@/lib/integration/server/admin";
import { safeSecretEquals } from "@/lib/integration/server/signature";
import { r11SiteMessageGate,r85ContactIntentIsStale } from "@/lib/integration/server/messagingR11Policy";
import {siteRecoveryMatches} from "@/lib/messaging/siteRecoveryPolicy";
import {pixMessageAuthority} from "@/lib/integration/pixCustomerPolicy";
import { r24MessageStateGuard } from "@/lib/integration/server/r24MessageStateGuard";
import { redeliveryNoticeIsStale,type RedeliveryNotice } from "@/lib/redeliveryNotice";
import { currentRedelivery } from "@/lib/redelivery";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"cache-control":"private, no-store"}});
const events=new Set(["tracking.initial","order.created","order.production","order.ready","order.cancelled","order.payment_confirmed","order.pix_copied","order.pickup_completed","delivery.started","delivery.next_stop","delivery.position_changed","delivery.completed","delivery.failed","order.redelivery_requested","order.redelivery_fee_accepted","delivery.redelivery_decided","delivery.redelivery_fee_settled"]);
const text=(v:unknown)=>typeof v==="string"?v.trim():"";
export async function POST(req:NextRequest){
  const secret=process.env.DFL_MESSAGING_WORKER_TOKEN?.trim();
  if(!secret||!safeSecretEquals(req.headers.get("x-dfl-messaging-worker-token"),secret))return reply({ok:false},401);
  let p:Record<string,unknown>;
  try{const raw=await req.text();if(raw.length>2048)throw Error();p=JSON.parse(raw);if(!p||typeof p!=="object"||Array.isArray(p))throw Error();}
  catch{return reply({ok:false},422);}
  const orderId=text(p.orderId),source=text(p.source),eventType=text(p.eventType),phone=text(p.phone),occurredAt=text(p.occurredAt);
  if(!/^[A-Za-z0-9_-]{8,160}$/.test(orderId)||!["site","entregas"].includes(source)||!events.has(eventType)||!/^\+?55[1-9]\d{9,10}$/.test(phone)||
     !Number.isFinite(Date.parse(occurredAt))||Date.parse(occurredAt)>Date.now()+30000)return reply({ok:false},422);
  const sourceEventType=text(p.sourceEventType)||(source==="entregas"&&eventType==="delivery.completed"?"delivery.completed":"");
  try{
    const snap=await adminDb.collection("Pedidos").doc(orderId).get(),order=snap.data()||{};
    if(!snap.exists||order.sourceSystem!=="dfl_site")return reply({ok:true,allowed:false,reason:"R85_ORDER_AUTHORITY_MISSING"});
    if(eventType==="tracking.initial"){
      const c=order.customerSnapshot&&typeof order.customerSnapshot==="object"?order.customerSnapshot as Record<string,unknown>:{};
      const current=String(c.phoneE164||c.phone||order.userPhone||"");
      const {phoneCanonicalE164BR}=await import("@/lib/phoneBR");
      const allowed=phoneCanonicalE164BR(current)===phoneCanonicalE164BR(phone)&&Boolean(phoneCanonicalE164BR(phone))&&order.whatsappNotificationsConsent===true&&
        typeof order.whatsappNotificationsConsentAt==="string"&&Number.isFinite(Date.parse(order.whatsappNotificationsConsentAt))&&
        !order.whatsappNotificationsOptOut&&!order.whatsappOptOut&&!order.messagingOptOut&&!order.whatsappNotificationsConsentRevokedAt&&
        !order.deliveryOperationalCompleted&&!/cancel|finaliz|conclu|entregue/.test(String(order.status||"").toLowerCase());
      return reply({ok:true,allowed});
    }
    if(r85ContactIntentIsStale({source_event_occurred_at:occurredAt,site_recovery_v1:p.siteRecovery===true,site_consent_revision:p.siteConsentRevision},order))return reply({ok:true,allowed:false,reason:"R85_CONTACT_REVISION_CHANGED"});
    if(p.siteRecovery===true&&!siteRecoveryMatches(order,{site_consent_revision:p.siteConsentRevision,messaging_event_type:eventType,source_event_type:sourceEventType,recovery_stage_at:p.recoveryStageAt},process.env))return reply({ok:true,allowed:false,reason:"R85_CONTACT_REVISION_CHANGED"});
    if(eventType==="order.payment_confirmed"&&!pixMessageAuthority(order,occurredAt))return reply({ok:true,allowed:false,reason:"PIX_CONFIRMATION_NOT_CURRENT"});
    // Nova tentativa: confere de novo, na hora do envio, se o aviso ainda descreve a versão atual.
    if(/\.redelivery_/.test(eventType)){
      const notice=p.redeliveryNotice as RedeliveryNotice|undefined;
      if(!notice||typeof notice!=="object"||redeliveryNoticeIsStale(notice,currentRedelivery(order)))return reply({ok:true,allowed:false,reason:"R85_ORDER_STATE_OR_CONSENT_BLOCKED"});
    }
    const reason=r24MessageStateGuard(eventType,order,sourceEventType)||r11SiteMessageGate({eventType,sourceEventType,phone,order,env:process.env});
    const paymentConfirmed=order.isPaid===true||order.pago===true||["paid","pago","approved","aprovado","confirmed","confirmado"].includes((text(order.paymentStatus)||text(order.statusPagamento)).toLowerCase());
    return reply({ok:true,allowed:!reason,...(reason?{reason:"R85_ORDER_STATE_OR_CONSENT_BLOCKED"}:{payment_confirmed:paymentConfirmed,payment_method:eventType==='order.payment_confirmed'?'pix':text(order.metodoPagamento).slice(0,40),...(eventType==='order.payment_confirmed'?{pix_confirmed_at:order.dflPixConfirmationAt,pix_amount_cents:Math.round(Number(order.total)*100),pix_fulfillment:order.tipoEntrega==='pickup'?'pickup':'delivery'}:{})})});
  }catch{return reply({ok:false},503);}
}
