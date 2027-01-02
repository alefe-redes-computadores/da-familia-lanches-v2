/** R23 — aceite comercial no backend, transação Firestore idempotente. */
import { after, NextRequest, NextResponse } from 'next/server';
import { Timestamp } from 'firebase-admin/firestore';
import { adminAuth } from '@/lib/integration/server/adminAuth';
import { adminDb } from '@/lib/integration/server/admin';
import { isOrderOperator } from '@/lib/integration/server/adminReader';
import { applyRecords, needsAddress, preparationGaps } from '@/lib/preparationGaps';
import { rememberStoreCalendar } from '@/lib/scheduledOrderFocus';
import { normalizeStoreSettings } from '@/lib/storeSchedule';
import { acceptanceStatus, acceptedOrderCanNotify, AUTO_ACCEPT_COLLECTION } from '@/lib/tracking/automaticAcceptancePolicy';
import { drainAutoAcceptances, autoAcceptanceEnabled } from '@/lib/tracking/automaticAcceptance';
import { drainR27AutomaticDelivery } from '@/lib/tracking/r27AutomaticDelivery';
import { buildOrderAcceptedSyncEvent } from '@/lib/integration/orderEvents';
import { buildOutboxRecord } from '@/lib/integration/contracts';
import { drainIntegrationOutboxEvent } from '@/lib/integration/server/relay';

export const runtime='nodejs';
export const maxDuration=60; // R67: allows bounded S2S after() work, while response is immediate
export const dynamic='force-dynamic';
const headers={ 'cache-control':'private, no-store, max-age=0', 'x-content-type-options':'nosniff' };
const json=(v:unknown,status=200)=>NextResponse.json(v,{status,headers});

export async function POST(req:NextRequest) {
  const bearer=req.headers.get('authorization')?.replace(/^Bearer\s+/i,'').trim()||'';
  if (!bearer) return json({ok:false,error:'UNAUTHORIZED'},401);
  let uid='';
  try {
    const claims=await adminAuth.verifyIdToken(bearer,true);
    if (!claims.email || !(await isOrderOperator(claims))) return json({ok:false,error:'UNAUTHORIZED'},401);
    uid=claims.uid;
  } catch {return json({ok:false,error:'UNAUTHORIZED'},401);}
  const body:unknown=await req.json().catch(()=>null);
  if (!body||typeof body!=='object'||Array.isArray(body) || Object.keys(body).some(key=>!['orderId','confirmed','address','registros','scheduledFor'].includes(key))) return json({ok:false,error:'INVALID_REQUEST'},400);
  // Resolução humana: só a informação registrada libera; marcar como conferido não substitui o que falta.
  const rawAddress=(body as Record<string,unknown>).address;
  const address=typeof rawAddress==='string'?rawAddress.replace(/\s+/g,' ').trim().slice(0,200):'';
  const orderId=(body as Record<string,unknown>).orderId;
  if (typeof orderId!=='string'|| !/^[A-Za-z0-9_-]{8,80}$/.test(orderId)) return json({ok:false,error:'INVALID_ORDER_ID'},400);
  try {
    const ref=adminDb.collection('Pedidos').doc(orderId);
    const intentRef=adminDb.collection(AUTO_ACCEPT_COLLECTION).doc(orderId);
    // O vencimento do agendamento segue a agenda publicada pela loja; sem leitura, vale a agenda padrão.
    try{const store=await adminDb.doc('settings/loja').get();rememberStoreCalendar(store.exists?normalizeStoreSettings(store.data()):null);}catch{rememberStoreCalendar(null);}
    const result=await adminDb.runTransaction(async tx=>{
      const snap=await tx.get(ref);
      if(!snap.exists)return{state:'not_found' as const};
      const order=snap.data()||{};
      const current=acceptanceStatus(order.status);
      if (!current)return{state:'conflict' as const};
      if(typeof order.acceptedAt==='string' && Number.isFinite(Date.parse(order.acceptedAt)))
        return{state:'existing' as const,status:current};
      const now=Timestamp.now();
      const acceptedAt=now.toDate().toISOString();
      // O endereço só preenche o que está vazio; o que o cliente informou nunca é trocado aqui.
      const filled=address.length>=8&&needsAddress(preparationGaps(order))?{endereco:address,enderecoRegistradoPor:uid,enderecoRegistradoEm:acceptedAt}:null;
      const records=applyRecords({...order,...filled},body as Record<string,unknown>,uid,acceptedAt);
      const complete={...order,...filled,...records};
      const gaps=preparationGaps(complete);
      if(gaps.length)return{state:'incomplete' as const,gaps};
      // Firestore exige TODAS as leituras antes de qualquer escrita.
      const eligible=acceptedOrderCanNotify(order,acceptedAt);
      const existingIntent=eligible ? await tx.get(intentRef) : null;
      // Rollout gate: receiver must be released first. No dependency on WhatsApp.
      // Na homologação o aceite sempre vai ao Entregas de teste: chave DFL_BOT_ ali bloqueia a carga de cenários.
      const syncEvent=(process.env.DFL_BOT_ACCEPTANCE_SYNC_ENABLED==='1'||process.env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION==='1')&&order.sourceSystem==='dfl_site'
        ? buildOrderAcceptedSyncEvent({orderId,order:complete,status:current,acceptedAt}) : null;
      const syncRef=syncEvent?adminDb.collection('integration_outbox').doc(encodeURIComponent(syncEvent.event_id)):null;
      const syncSnap=syncRef?await tx.get(syncRef):null;
      // Horário novo num agendado: a vaga sai do horário antigo e passa a contar no novo.
      const moved=Boolean(records?.scheduledFor);
      const slotOf=(value:unknown)=>{const id=String(value??'').replace(/\D/g,'').slice(0,12);return /^\d{12}$/.test(id)?adminDb.collection('schedule_slots').doc(id):null;};
      const oldSlot=moved&&!order.scheduleSlotReleasedAt?slotOf(order.scheduledFor):null, newSlot=moved?slotOf(records?.scheduledFor):null;
      const oldSlotSnap=oldSlot?await tx.get(oldSlot):null, newSlotSnap=newSlot?await tx.get(newSlot):null;
      tx.update(ref,{acceptedAt,acceptedBy:uid,acceptedStageAt:now,...filled,...records});
      const reserved=(snap:{data:()=>FirebaseFirestore.DocumentData|undefined}|null)=>Math.max(0,Number(snap?.data()?.reserved)||0);
      if(oldSlot)tx.set(oldSlot,{reserved:Math.max(0,reserved(oldSlotSnap)-1)},{merge:true});
      if(newSlot)tx.set(newSlot,{scheduledFor:records?.scheduledFor,reserved:reserved(newSlotSnap)+1},{merge:true});
      if(syncEvent&&syncRef&&syncSnap&&!syncSnap.exists)tx.create(syncRef,buildOutboxRecord(syncEvent,acceptedAt));
      if (eligible && existingIntent && !existingIntent.exists) {
        tx.create(intentRef,{
          order_id:orderId,event_id:`site-R21-accepted-${orderId}`,
          accepted_at:acceptedAt,state:'pending',attempts:0,
          created_at:acceptedAt,updated_at:acceptedAt,
          // Token, telefone e segredos nunca entram na fila.
        });
      }
      return{state:'changed' as const,status:current,syncEventId:syncEvent?.event_id};
    });
    if (result.state==='not_found')return json({ok:false,error:'ORDER_NOT_FOUND'},404);
    if (result.state==='incomplete')return json({ok:false,error:'ORDER_INCOMPLETE',gaps:result.gaps},409);
    if (result.state==='conflict')return json({ok:false,error:'ORDER_STATUS_CONFLICT'},409);
    if(result.state==='changed' && result.syncEventId) {
      const id=result.syncEventId;
      after(async()=>{await drainIntegrationOutboxEvent(id).catch(()=>null);});
    }
    if(result.state==='changed' && autoAcceptanceEnabled()) {
      // R67: acceptance and initial P9 handoff are separate, independently gated
      // once-only jobs. Drain the SPECIFIC new order, never unrelated backlog.
      // The response is already sent; the periodic worker remains fallback.
      after(async()=>{
        const acceptance=await drainAutoAcceptances(1,orderId).catch(()=>null);
        const delivery=await drainR27AutomaticDelivery(1,orderId).catch(()=>null);
        // No order ID, phone, token, link or provider receipt in observability.
        console.info('[tracking/fastlane]',{
          acceptanceAcknowledged:acceptance?.acknowledged||0,
          initialClaimed:delivery?.claimed||0,
          providerAccepted:delivery?.accepted||0,
          review:delivery?.review||0,
          suppressed:delivery?.suppressed||0,
        });
      });
    }
    return json({ok:true,changed:result.state==='changed',status:result.status,rewardAwarded:false});
  } catch {return json({ok:false,error:'ACCEPTANCE_UNAVAILABLE'},503);}
}
