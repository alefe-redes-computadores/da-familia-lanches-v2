// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
)

const ALLOWED_EVENTS = new Set([
  "order.payment_confirmed",
  "order.pix_copied",
  "order.created",
  "order.production",
  "order.ready",
  "order.pickup_completed",
  "delivery.started",
  "delivery.position_changed",
  "delivery.next_stop",
  "delivery.completed",
  "delivery.failed",
  "order.cancelled",
  "order.redelivery_requested",
  "order.redelivery_fee_accepted",
  "delivery.redelivery_decided",
  "delivery.redelivery_fee_settled",
])

// Retentativa (D03): desligada até autorização. Cada fato tem identidade própria por tentativa, versão e valor.
const REDELIVERY_MOMENTS: Record<string, string[]> = {
  "order.redelivery_requested": ["requested"],
  "order.redelivery_fee_accepted": ["fee_accepted"],
  "delivery.redelivery_decided": ["fee_informed", "confirmed_free", "declined"],
  "delivery.redelivery_fee_settled": ["fee_paid"],
}
const RESUMABLE = new Set(["delivery.started", "delivery.next_stop", "delivery.failed"])
const redeliveryOn = () => Deno.env.get("DFL_BOT_REDELIVERY_ENABLED") === "true"
async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")
}
function redeliveryIdentity(eventType: string, orderId: string, p: any): string | null {
  const n = p?.redelivery_notice
  if (!n || typeof n !== "object" || !REDELIVERY_MOMENTS[eventType]?.includes(n.moment)) return null
  if (!/^[A-Za-z0-9._:-]{1,160}$/.test(String(n.attempt_id || "")) || !Number.isInteger(n.version) || n.version < 1) return null
  const fee = n.fee_cents ?? 0
  if (!Number.isInteger(fee) || fee < 0 || fee > 100000) return null
  if (["fee_informed", "fee_accepted", "fee_paid"].includes(n.moment) && fee < 1) return null
  return [n.moment, orderId, n.attempt_id, n.version, fee].join("|")
}

function pixConfirmationValid(source:string,type:string,orderId:string,p:Record<string,unknown>){
 if(type!=="order.payment_confirmed")return false
 const at=Date.parse(String(p.pix_confirmed_at||""))
 const total=Number(p.total)
 return (source==="site"&&/^[A-Za-z0-9_-]{8,160}$/.test(orderId)&&p.source_event_type==="order.payment_confirmed"||source==="manual"&&/^entregas:dfl-[A-Za-z0-9-]{12,120}$/.test(orderId)&&p.delivery_id===orderId.slice(9)&&p.manual_messaging_opt_in_v1===true&&p.notify_whatsapp===true)&&
   p.pix_confirmation_v1===true&&p.source_event_occurred_at===p.pix_confirmed_at&&
   p.payment_method==="pix"&&p.is_paid===true&&p.payment_status==="paid"&&
   (p.fulfillment_mode==="delivery"||p.fulfillment_mode==="pickup")&&typeof p.total==="number"&&Number.isFinite(total)&&total>0&&total<100000&&Number.isFinite(at)&&at<=Date.now()+30000
}

// BM10-B: Pix key copied is an interaction, never a financial confirmation.
function pixCopiedValid(source:string,orderId:string,p:Record<string,unknown>){
 const total=Number(p.total)
 return source==="site"&&/^[A-Za-z0-9_-]{8,160}$/.test(orderId)&&p.pix_copied_v1===true&&p.source_event_type==="order.pix_key_copied"&&
   p.payment_method==="pix"&&p.is_paid!==true&&typeof p.total==="number"&&Number.isFinite(total)&&total>0&&total<100000
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  })
}

function safeEqual(a: string, b: string) {
  const aa = new TextEncoder().encode(a)
  const bb = new TextEncoder().encode(b)
  if (aa.length !== bb.length) return false
  let diff = 0
  for (let i = 0; i < aa.length; i++) diff |= aa[i] ^ bb[i]
  return diff === 0
}

function normalizePhone(value: unknown) {
  if (typeof value !== "string") return null
  const raw = value.trim()
  if (!/^(?:\+\s*55\s*)?[\d\s().-]+$/.test(raw)) return null
  const digits = raw.replace(/\D/g, "")
  const explicit = /^\s*\+\s*55/.test(raw)
  const nationalMask = /^\s*\(/.test(raw)
  const local = digits.startsWith("55") && (explicit || (!nationalMask && (digits.length === 12 || digits.length === 13))) ? digits.slice(2) : digits
  if (!/^[1-9][0-9][2-9][0-9]{7,8}$/.test(local) || /^(\d)\1{7,}$/.test(local.slice(2))) return null
  return "55" + local
}

const isObject=(x:unknown):x is Record<string,unknown>=>Boolean(x&&typeof x==='object'&&!Array.isArray(x));
const txt=(x:unknown)=>typeof x==='string'?x.trim():'';
const isIso=(x:string)=>/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(x)&&Number.isFinite(Date.parse(x));
function r33ValidManualPickup(value:unknown,now=Date.now()):boolean {
  if(!isObject(value)||value.source!=='manual')return false;
  const type=value.event_type;
  if(type!=='order.created'&&type!=='order.production'&&type!=='order.ready'&&type!=='order.pickup_completed')return false;
  const orderId=txt(value.order_id),deliveryId=orderId.replace(/^entregas:/,'');
  if(!/^dfl-[A-Za-z0-9-]{12,120}$/.test(deliveryId)||orderId!==`entregas:${deliveryId}`)return false;
  const p=value.payload;
  if(!isObject(p)||p.delivery_id!==deliveryId||p.fulfillment_mode!=='pickup'||
    p.manual_pickup_v1!==true||p.manual_messaging_opt_in_v1!==true||
    p.notify_whatsapp!==true||p.delivery_stage_v1===true||(type==='order.pickup_completed'?p.completed!==true:p.completed===true))return false;
  const key=txt(p.transition_key);
  if(!/^[a-f0-9]{64}$/.test(key)||value.event_id!==`manual-msg-v2__${type}__${deliveryId}__${key}`)return false;
  const at=txt(value.occurred_at),authority=txt(type==='order.created'?p.created_at:type==='order.production'?p.preparation_started_at:type==='order.ready'?p.pickup_ready_at:p.completed_at);
  if(!isIso(at)||at!==authority)return false;
  const ms=Date.parse(at),maxAge=type==='order.created'?15*60_000:7*60_000;
  if(ms>now+30_000||now-ms>maxAge)return false;
  if((type==='order.created'||type==='order.production')&&txt(p.pickup_ready_at))return false;
  if(type==='order.created'&&txt(p.preparation_started_at))return false;
  const created=txt(p.created_at),preparing=txt(p.preparation_started_at),ready=txt(p.pickup_ready_at);
  if((type==='order.production'||type==='order.pickup_completed')&&(!isIso(created)||Date.parse(created)>ms+30_000))return false;
  if(type==='order.ready'&&((created&&(!isIso(created)||Date.parse(created)>ms+30_000))||(preparing&&(!isIso(preparing)||Date.parse(preparing)>ms))))return false;
  if(type==='order.pickup_completed'&&(!isIso(ready)||Date.parse(ready)>ms||Date.parse(ready)<Date.parse(created)-30_000||
     (preparing&&(!isIso(preparing)||Date.parse(preparing)>Date.parse(ready)))))return false;
  if(type==='order.ready'&&p.previous_stop_completed===true)return false;
  return true;
}

/** Recovery requires a freshly authorized revision and real persisted stage evidence.
 * It does not authorize replay; the semantic fence decides at send time.
 */
function botRecoveryValid(value:Record<string,unknown>,now=Date.now()):boolean{
 const p=value.payload as Record<string,unknown>|null;
 if(value.source!=='manual'||!p||typeof p!=='object'||Array.isArray(p)||p.bot_recovery_v1!==true||p.manual_messaging_opt_in_v1!==true||p.notify_whatsapp!==true)return false;
 const type=String(value.event_type||''),id=String(p.delivery_id||''),key=String(p.recovery_key||''),revision=String(p.manual_contact_revision||'');
 if(!/^dfl-[A-Za-z0-9-]{12,120}$/.test(id)||value.order_id!=='entregas:'+id||!/^bot-v1-[A-Za-z0-9_-]{16,100}$/.test(revision)||! /^[a-f0-9]{64}$/.test(key))return false;
 if((value.event_id||value.source_event_id)!=='bot-recovery-v1__'+type+'__'+id+'__'+key)return false;
 if(!['loja','manual','ifood','food99','keeta'].includes(String(p.origin)))return false;
 const stage=Date.parse(String(p.stage_occurred_at||'')),request=Date.parse(String(p.recovery_requested_at||''));
 if(!Number.isFinite(stage)||!Number.isFinite(request)||stage>request+30000||request>now+30000||now-request>20*60000)return false;
 const localDay=(ms:number)=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms);
 if(localDay(stage)!==localDay(request))return false;
 const mode=String(p.fulfillment_mode||'');
 if(mode==='external_delivery'&&(!['ifood','food99','keeta'].includes(String(p.origin))||!['order.production','order.ready'].includes(type)))return false;
 if(mode==='pickup'&&!['order.created','order.production','order.ready','order.pickup_completed'].includes(type))return false;
 if(mode==='delivery'&&(p.logistics_provider!=='dfl'||!['order.created','order.production','order.ready','delivery.started','delivery.next_stop','delivery.completed'].includes(type)))return false;
 if(!['pickup','delivery','external_delivery'].includes(mode))return false;
 if((type==='delivery.completed'||type==='order.pickup_completed')!==(p.completed===true))return false;
 if(type==='delivery.next_stop'&&(p.previous_stop_completed!==true||p.previous_stop_completed_at!==p.stage_occurred_at))return false;
 return true;
}
function botRecoveryGate(p:Record<string,unknown>,type:string,get:(name:string)=>string|undefined,layer:'site'|'ingest'|'worker'):boolean{
 if(get('DFL_BOT_RECOVERY_ENABLED')!=='true'||get('DFL_MANUAL_MESSAGING_KILL_SWITCH')!=='false')return false;
 const mode=p.fulfillment_mode;
 if(mode==='external_delivery'&&get('DFL_BOT_MARKETPLACE_KITCHEN_ENABLED')!=='true')return false;
 const suffix=layer==='site'?'':layer==='ingest'?'_INGEST':'_WORKER';
 if(mode==='pickup'){
  if(get('DFL_MANUAL_PICKUP'+suffix+'_ENABLED')!=='true'||get('DFL_MANUAL_PICKUP'+suffix+'_KILL_SWITCH')!=='false')return false;
  if(p.origin!=='loja'&&p.origin!=='manual'&&get('DFL_MANUAL_MARKETPLACE_PICKUP_ENABLED')!=='true')return false;
 }
 if(type==='delivery.next_stop'&&(get('DFL_MANUAL_NEXT_STOP'+suffix+'_ENABLED')!=='true'||get('DFL_MANUAL_NEXT_STOP'+suffix+'_KILL_SWITCH')!=='false'))return false;
 if((type==='order.production'||type==='order.ready')&&mode!=='pickup'&&layer!=='ingest'&&
    (get('DFL_R76_KITCHEN'+suffix+'_ENABLED')!=='true'||get('DFL_R76_KITCHEN'+suffix+'_KILL_SWITCH')!=='false'))return false;
 return true;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405)

  const expected = Deno.env.get("DFL_MESSAGING_INGEST_TOKEN") || ""
  const supplied = req.headers.get("x-dfl-messaging-token") || ""
  if (!expected || !supplied || !safeEqual(expected, supplied)) {
    return json({ ok: false, error: "UNAUTHORIZED" }, 401)
  }

  try {
    const body = await req.json()
    // Read-only stage eligibility via the DFL-only RPC; no phone or receipt leaves the database.
    if(body?.action==="available_stages"){
      if(Deno.env.get("DFL_BOT_RECOVERY_ENABLED")!=="true")return json({ok:false,error:"RECOVERY_OFF"},403)
      const key=txt(body.order_key),events=body.events
      if(!/^(site:[A-Za-z0-9_-]{8,160}|entregas:dfl-[A-Za-z0-9-]{12,120})$/.test(key)||!Array.isArray(events)||events.length>7||new Set(events).size!==events.length||events.some(x=>typeof x!=="string"||!ALLOWED_EVENTS.has(x)))return json({ok:false,error:"INVALID_QUERY"},422)
      const {data,error}=await supabase.rpc("dfl_bot_available_stages_v1",{p_order_key:key,p_events:events})
      if(error||!Array.isArray(data)||data.some(x=>!events.includes(x)))return json({ok:false,error:"ELIGIBILITY_UNAVAILABLE"},503)
      return json({ok:true,available:data})
    }
    const rawSourceEventId = String(body?.source_event_id || body?.sourceEventId || body?.event_id || body?.eventId || "").trim()
    const source = String(body?.source || "").trim()
    const eventType = String(body?.event_type || body?.eventType || body?.template || "").trim()
    const orderId = String(body?.order_id || body?.orderId || "").trim()

    // Uma mensagem por fato de negócio/pedido, mesmo se Site e Entregas
    // produzirem eventos diferentes para o mesmo estado.
    const semanticEvents = new Set([
      "order.created", "order.production", "order.ready", "order.cancelled", "order.payment_confirmed", "order.pix_copied",
      "delivery.started", "delivery.next_stop", "delivery.completed", "delivery.failed",
    ])
    // R33: manual next-stop carries a physical-transition identity.
    // Existing per-order dedupe remains unchanged for EVERY other source/event.
    const siteRecovery=body?.payload?.site_recovery_v1===true
    if(siteRecovery&&(Deno.env.get("DFL_BOT_RECOVERY_ENABLED")!=="true"||source!=="site"||
      !/^[A-Za-z0-9_-]{8,160}$/.test(orderId)||!/^site-recovery-v1-[a-f0-9]{64}$/.test(rawSourceEventId)||
      !/^site-consent-v1-[a-f0-9]{64}$/.test(txt(body.payload.site_consent_revision))||
      !isIso(txt(body.payload.source_event_occurred_at))))return json({ok:false,error:"INVALID_SITE_RECOVERY"},403)
    const recovery=body?.payload?.bot_recovery_v1===true
    if(recovery&&(!botRecoveryValid({...body,event_id:rawSourceEventId})||!botRecoveryGate(body.payload,eventType,key=>Deno.env.get(key),"ingest")))return json({ok:false,error:"BOT_RECOVERY_INVALID_OR_OFF"},403)
    const manualNextV2 = !recovery && source === "manual" && eventType === "delivery.next_stop"
    const manualPickupV2 = !recovery && source === "manual" && ["order.created","order.production","order.ready","order.pickup_completed"].includes(eventType)
      && String(body?.payload?.fulfillment_mode || "") === "pickup"
    if (manualNextV2) {
      const match = /^manual-msg-v2__delivery\.next_stop__(dfl-[A-Za-z0-9-]{12,120})__([a-f0-9]{64})$/.exec(rawSourceEventId)
      const payload = body?.payload
      const done = String(payload?.previous_stop_completed_at || "")
      const at = Date.parse(done)
      if (!match || orderId !== `entregas:${match[1]}` ||
        payload?.transition_key !== match[2] || payload?.delivery_id !== match[1] ||
        payload?.fulfillment_mode !== "delivery" ||
        payload?.manual_messaging_opt_in_v1 !== true ||
        payload?.notify_whatsapp !== true ||
        payload?.previous_stop_completed !== true ||
        payload?.stops_ahead !== 0 || payload?.pending_stop_rank !== 1 ||
        !Number.isFinite(at) || at > Date.now() + 30_000 || Date.now() - at > 7 * 60_000) {
        return json({ok:false,error:"INVALID_MANUAL_NEXT_STOP_V2"},422)
      }
      if (Deno.env.get("DFL_MANUAL_NEXT_STOP_INGEST_ENABLED") !== "true" ||
        Deno.env.get("DFL_MANUAL_NEXT_STOP_INGEST_KILL_SWITCH") !== "false") {
        return json({ok:false,error:"MANUAL_NEXT_STOP_INGEST_OFF"},403)
      }
    }
    const sitePickupCompletion=source==="site"&&eventType==="order.pickup_completed"&&body?.payload?.site_pickup_completed_v1===true&&body?.payload?.fulfillment_mode==="pickup"&&Deno.env.get("DFL_BOT_SITE_PICKUP_COMPLETION_ENABLED")==="true";
    if (!sitePickupCompletion&&!recovery&&(eventType==="order.pickup_completed"||body?.payload?.manual_pickup_v1===true)&&!manualPickupV2)
      return json({ok:false,error:"INVALID_MANUAL_PICKUP_V2"},422)
    if (manualPickupV2) {
      const payload=body?.payload
      const occurred=eventType==="order.created"?payload?.created_at:eventType==="order.production"?payload?.preparation_started_at:eventType==="order.ready"?payload?.pickup_ready_at:payload?.completed_at
      if(!r33ValidManualPickup({source,event_type:eventType,order_id:orderId,event_id:rawSourceEventId,occurred_at:occurred,payload}))
        return json({ok:false,error:"INVALID_MANUAL_PICKUP_V2"},422)
      if (Deno.env.get("DFL_MANUAL_PICKUP_INGEST_ENABLED") !== "true" ||
        Deno.env.get("DFL_MANUAL_PICKUP_INGEST_KILL_SWITCH") !== "false") {
        return json({ok:false,error:"MANUAL_PICKUP_INGEST_OFF"},403)
      }
    }
    const sourceEventId = (siteRecovery || recovery || manualNextV2 || manualPickupV2) ? rawSourceEventId :
      orderId && semanticEvents.has(eventType) ? `msg-v2__${eventType}__${orderId}` : rawSourceEventId
    // A identidade da retentativa nasce aqui; o que vier pronto no corpo é descartado.
    let eventId = sourceEventId, redeliveryScope = ""
    if (REDELIVERY_MOMENTS[eventType]) {
      if (!redeliveryOn()) return json({ ok: false, error: "REDELIVERY_OFF" }, 403)
      const identity = source === "site" && /^[A-Za-z0-9_-]{8,160}$/.test(orderId) ? redeliveryIdentity(eventType, orderId, body?.payload) : null
      if (!identity) return json({ ok: false, error: "REDELIVERY_INVALID" }, 422)
      redeliveryScope = eventId = `redelivery-v1-${await sha256(identity)}`
    } else if (redeliveryOn() && source === "site" && RESUMABLE.has(eventType) && orderId) {
      // Nova saída do mesmo pedido: sem isto ela seria descartada como repetição da primeira.
      const attempt = String(body?.payload?.redelivery_attempt_id || "")
      if (/^[A-Za-z0-9._:-]{1,160}$/.test(attempt)) {
        redeliveryScope = `r-${(await sha256(attempt)).slice(0, 24)}`
        eventId = `${sourceEventId}__${redeliveryScope}`
      }
    }
    const customerPhone = normalizePhone(body?.customer_phone || body?.customerPhone || body?.recipient || body?.phone)
    const customerName = String(body?.customer_name || body?.customerName || body?.name || "").trim() || null
    const payload = body?.payload && typeof body.payload === "object" && !Array.isArray(body.payload)
      ? body.payload
      : {}

    if(eventType==="order.payment_confirmed"&&(Deno.env.get("DFL_BOT_PIX_CONFIRMATION_V2_ENABLED")!=="true"||siteRecovery||recovery||!pixConfirmationValid(source,eventType,orderId,payload)))return json({ok:false,error:"PIX_CONFIRMATION_INVALID_OR_OFF"},403)
    if(eventType==="order.pix_copied"&&(Deno.env.get("DFL_BOT_PIX_COPIED_ENABLED")!=="true"||siteRecovery||recovery||!pixCopiedValid(source,orderId,payload)))return json({ok:false,error:"PIX_COPIED_INVALID_OR_OFF"},403)
    if (!eventId || eventId.length > ((recovery || manualNextV2 || manualPickupV2) ? 256 : 200)) return json({ ok: false, error: "INVALID_SOURCE_EVENT_ID" }, 400)
    if (!new Set(["site", "entregas", "manual", "system"]).has(source)) return json({ ok: false, error: "INVALID_SOURCE" }, 400)
    if (!ALLOWED_EVENTS.has(eventType)) return json({ ok: false, error: "INVALID_EVENT_TYPE" }, 400)
    if (orderId.length > 200) return json({ ok: false, error: "INVALID_ORDER_ID" }, 400)
    if (!customerPhone) return json({ ok: false, error: "INVALID_CUSTOMER_PHONE" }, 400)

    const { data, error } = await supabase
      .from("dfl_messaging_outbox")
      .insert({
        source,
        source_event_id: eventId,
        event_type: eventType,
        order_id: orderId || null,
        customer_phone: customerPhone,
        customer_name: customerName,
        payload: { ...payload, order_id: orderId || undefined, customer_name: customerName || undefined, redelivery_scope: redeliveryScope || undefined },
        status: "pending",
        next_attempt_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select("id,status")
      .single()

    if (!error) return json({ ok: true, queued: true, duplicate: false, id: data.id, status: data.status }, 202)
    if (String(error.code) === "23505") {
      return json({ ok: true, queued: false, duplicate: true }, 200)
    }

    console.error("[dfl-messaging-ingest] QUEUE_ERROR")
    return json({ ok: false, error: "QUEUE_ERROR" }, 500)
  } catch (error) {
    console.error("[dfl-messaging-ingest] BAD_REQUEST")
    return json({ ok: false, error: "BAD_REQUEST" }, 400)
  }
})
