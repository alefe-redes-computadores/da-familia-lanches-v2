/**
 * Cancelar e reagendar o próprio pedido agendado. A regra do banco não deixa o cliente gravar em Pedidos, horários
 * nem na fila de integração; por isso o servidor confere o dono e o estado e grava tudo numa única transação.
 */
import { after, NextRequest, NextResponse } from 'next/server';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminAuth } from '@/lib/integration/server/adminAuth';
import { adminDb } from '@/lib/integration/server/admin';
import { buildOrderUpdatedEvent } from '@/lib/integration/orderEvents';
import { buildOutboxRecord } from '@/lib/integration/contracts';
import { drainIntegrationOutboxEvent } from '@/lib/integration/server/relay';
import { normalizarStatus } from '@/lib/orderUtils';
import { orderDateToMillis } from '@/lib/orderCompat';
import { cancellationPublicMessage, cancellationReason } from '@/lib/orderCancellation';
import { capacityForTime, normalizeSchedulingConfig, scheduleSlotId } from '@/lib/schedulingConfig';
import { normalizeStoreSettings } from '@/lib/storeSchedule';
import { isScheduledValueAllowed } from '@/lib/orderSchedulePolicy';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={ 'cache-control':'private, no-store, max-age=0', 'x-content-type-options':'nosniff' };
const json=(v:unknown,status=200)=>NextResponse.json(v,{status,headers});
const count=(v:unknown)=>Math.max(0,Number(v)||0);
const plain=(v:unknown):v is Record<string,unknown>=>Boolean(v)&&typeof v==='object'&&!Array.isArray(v);

export async function POST(req:NextRequest) {
  const bearer=req.headers.get('authorization')?.replace(/^Bearer\s+/i,'').trim()||'';
  if (!bearer) return json({ok:false,error:'UNAUTHORIZED'},401);
  let uid='';
  try { uid=(await adminAuth.verifyIdToken(bearer,true)).uid; } catch { return json({ok:false,error:'UNAUTHORIZED'},401); }
  const body:unknown=await req.json().catch(()=>null);
  if (!plain(body)||Object.keys(body).some(key=>!['action','orderId','scheduledFor','scheduledLabel'].includes(key))) return json({ok:false,error:'INVALID_REQUEST'},400);
  const action=body.action, orderId=body.orderId;
  if ((action!=='cancel'&&action!=='reschedule')||typeof orderId!=='string'||!/^[A-Za-z0-9_-]{8,80}$/.test(orderId)) return json({ok:false,error:'INVALID_REQUEST'},400);
  const target=typeof body.scheduledFor==='string'?body.scheduledFor:'';
  const label=typeof body.scheduledLabel==='string'?body.scheduledLabel.trim().slice(0,80):'';
  if (action==='reschedule'&&!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00-03:00$/.test(target)) return json({ok:false,error:'SCHEDULE_SLOT_DISABLED'},409);
  try {
    const ref=adminDb.collection('Pedidos').doc(orderId);
    const result=await adminDb.runTransaction(async tx=>{
      const snap=await tx.get(ref);
      const order=snap.exists?snap.data()||{}:null;
      // Pedido de outra pessoa responde como inexistente.
      if(!order||String(order.userId??'')!==uid)return{error:'ORDER_NOT_FOUND' as const,status:404};
      const current=normalizarStatus(typeof order.status==='string'?order.status:undefined);
      if(action==='cancel'&&current==='Cancelado')return{changed:false as const};
      if(current!=='Agendado')return{error:action==='cancel'?'ORDER_NOT_CANCELLABLE' as const:'ORDER_NOT_RESCHEDULABLE' as const,status:409};
      const previous=typeof order.scheduledFor==='string'?order.scheduledFor:'';
      if(action==='reschedule'&&previous===target)return{changed:false as const};

      const now=Timestamp.fromMillis(Math.max(Date.now(),orderDateToMillis(order.statusUpdatedAt)+1,orderDateToMillis(order.commercialRevisedAt)+1));
      const oldSlotRef=previous&&!order.scheduleSlotReleasedAt?adminDb.collection('schedule_slots').doc(scheduleSlotId(previous)):null;
      const oldSlot=oldSlotRef?await tx.get(oldSlotRef):null;
      let patch:Record<string,unknown>;
      let newSlot:{ref:FirebaseFirestore.DocumentReference;data:Record<string,unknown>}|null=null;
      if(action==='cancel'){
        const reason=cancellationReason('customer_request');
        patch={status:'Cancelado',statusUpdatedAt:now,cancelledBy:'customer',cancelledAt:now.toDate().toISOString(),scheduleSlotReleasedAt:now,
          cancelReasonCode:reason.code,cancelReasonLabel:reason.label,cancelPublicMessage:cancellationPublicMessage(reason.code),
          statusHistory:[...(Array.isArray(order.statusHistory)?order.statusHistory:[]),{status:'Cancelado',at:now}]};
      }else{
        const [configSnap,storeSnap]=[await tx.get(adminDb.doc('settings/orderScheduling')),await tx.get(adminDb.doc('settings/loja'))];
        const config=normalizeSchedulingConfig(configSnap.exists?configSnap.data():{});
        const store=normalizeStoreSettings(storeSnap.exists?storeSnap.data()??{}:{});
        if(!isScheduledValueAllowed(target,config,store,new Date(),7))return{error:'SCHEDULE_SLOT_DISABLED' as const,status:409};
        const time=target.slice(11,16), slotRef=adminDb.collection('schedule_slots').doc(scheduleSlotId(target));
        const reserved=count((await tx.get(slotRef)).data()?.reserved), capacity=capacityForTime(config,time);
        if(reserved>=capacity)return{error:'SCHEDULE_SLOT_FULL' as const,status:409};
        newSlot={ref:slotRef,data:{scheduledFor:target,date:target.slice(0,10),time,reserved:reserved+1,capacity,updatedAt:FieldValue.serverTimestamp()}};
        patch={scheduledFor:target,scheduledLabel:label,scheduleUpdatedAt:now,statusUpdatedAt:now};
      }
      const event=buildOrderUpdatedEvent({orderId,order:{...order,...patch},status:action==='cancel'?'Cancelado':'Agendado',occurredAt:now.toDate().toISOString(),
        occurrenceId:action==='cancel'?`customer-cancel-${orderId}`:`customer-reschedule-${orderId}-${now.toMillis()}`});
      const eventRef=adminDb.collection('integration_outbox').doc(encodeURIComponent(event.event_id));
      const eventSnap=await tx.get(eventRef);
      tx.update(ref,patch);
      if(!eventSnap.exists)tx.create(eventRef,buildOutboxRecord(event));
      if(oldSlotRef)tx.set(oldSlotRef,{reserved:Math.max(0,count(oldSlot?.data()?.reserved)-1),updatedAt:FieldValue.serverTimestamp()},{merge:true});
      if(newSlot)tx.set(newSlot.ref,newSlot.data,{merge:true});
      return{changed:true as const,eventId:event.event_id};
    });
    if('error' in result)return json({ok:false,error:result.error},result.status);
    if(result.changed){
      const id=result.eventId;
      after(async()=>{await drainIntegrationOutboxEvent(id).catch(()=>null);});
    }
    return json({ok:true,changed:result.changed});
  } catch(error) {
    console.error('[customer/orders/schedule]',error instanceof Error?error.message:'unknown');
    return json({ok:false,error:'SCHEDULE_UNAVAILABLE'},503);
  }
}
