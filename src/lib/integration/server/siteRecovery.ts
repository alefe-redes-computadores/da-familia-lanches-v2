import 'server-only';
import {createHash} from 'node:crypto';
import {adminDb} from '@/lib/integration/server/admin';
import {siteRecoveryStages,siteRecoveryPhone} from '@/lib/messaging/siteRecoveryPolicy';
type Raw=Record<string,unknown>;
const hash=(v:string)=>createHash('sha256').update(v).digest('hex');
const target='https://bwggczkzsqcdeayyysmx.supabase.co/functions/v1/dfl-messaging-ingest';
export async function availableBotStages(orderKey:string,events:string[]):Promise<string[]>{
 if(!events.length)return [];
 const secret=process.env.DFL_MESSAGING_INGEST_TOKEN?.trim();
 if(!secret||process.env.DFL_MESSAGING_INGEST_URL?.trim()!==target)throw Error('DFL_ELIGIBILITY_NOT_CONFIGURED');
 const res=await fetch(target,{method:'POST',headers:{'content-type':'application/json','x-dfl-messaging-token':secret},body:JSON.stringify({action:'available_stages',order_key:orderKey,events}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000)});
 const data=await res.json().catch(()=>null);
 if(!res.ok||data?.ok!==true||!Array.isArray(data.available)||data.available.some((v:unknown)=>typeof v!=='string'||!events.includes(v)))throw Error('DFL_ELIGIBILITY_UNAVAILABLE');
 return data.available;
}
const text=(v:unknown)=>typeof v==='string'?v.trim():'';
// Bind the review to recipient and consent revision without disclosing the hash preimage.
const snapshotKey=(id:string,o:Raw)=>hash(JSON.stringify([id,siteRecoveryPhone(o),o.contactCorrectionEventId||'',o.siteConsentRevision||'',o.whatsappNotificationsConsent===true,o.whatsappNotificationsConsentAt||'']));
export async function reviewSiteRecovery(orderId:string){
 const snap=await adminDb.collection('Pedidos').doc(orderId).get();
 if(!snap.exists)throw Error('ORDER_NOT_FOUND');
 const o=snap.data()||{},stages=siteRecoveryStages(o,process.env);
 const available=await availableBotStages('site:'+orderId,stages.map(s=>s.eventType));
 return {reviewKey:snapshotKey(orderId,o),stages:stages.filter(s=>available.includes(s.eventType)).map(({eventType,label,occurredAt})=>({eventType,label,occurredAt}))};
}
export async function authorizeSiteRecovery(input:{orderId:string;reviewKey:string;stages:string[];actorUid:string}){
 const ref=adminDb.collection('Pedidos').doc(input.orderId);
 // SQL availability is advisory; every actual POST still needs the durable SQL reservation.
 const available=await availableBotStages('site:'+input.orderId,input.stages);
 if(input.stages.some(s=>!available.includes(s)))throw Error('STAGE_ALREADY_QUEUED_OR_UNCERTAIN');
 const now=new Date().toISOString();
 return adminDb.runTransaction(async tx=>{
  const snap=await tx.get(ref),o=snap.data()||{};
  if(!snap.exists||snapshotKey(input.orderId,o)!==input.reviewKey)throw Error('REVIEW_CHANGED');
  const options=siteRecoveryStages(o,process.env,Date.parse(now)),phone=siteRecoveryPhone(o);
  if(!phone||input.stages.some(s=>!options.some(v=>v.eventType===s)))throw Error('STAGE_CHANGED');
  const revision='site-consent-v1-'+hash(JSON.stringify([input.orderId,input.reviewKey,input.actorUid,now]));
  const selected=options.filter(s=>input.stages.includes(s.eventType));
  const intents=selected.map(stage=>{
    const id='site-recovery-v1-'+hash(JSON.stringify([input.orderId,revision,stage.eventType]));
    return {id,stage,ref:adminDb.collection('integration_notification_intents').doc(id)};
  });
  const existing=await Promise.all(intents.map(i=>tx.get(i.ref)));
  if(existing.some(s=>s.exists))throw Error('RECOVERY_EXISTS');
  tx.update(ref,{siteConsentRevision:revision,whatsappNotificationsConsent:true,whatsappNotificationsConsentAt:now,whatsappNotificationsConsentSource:'operator_bot_recovery',siteConsentAuthorizedBy:input.actorUid});
  for(const i of intents)tx.create(i.ref,{intent_id:i.id,intent_type:'commercial_message',source_event_id:i.id,source_event_type:i.stage.sourceEventType,source_event_occurred_at:now,
    messaging_event_type:i.stage.eventType,messaging_source:'site',messaging_eligible:true,order_id:input.orderId,customer_phone:phone,
    site_recovery_v1:true,site_consent_revision:revision,recovery_stage_at:i.stage.occurredAt,status:'pending',schema_version:3,created_at:now,updated_at:now});
  return {intentIds:intents.map(i=>i.id)};
 });
}
