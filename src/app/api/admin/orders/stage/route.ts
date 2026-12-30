/** Avanço operacional (preparo, pronto, despacho e conclusão) com a conferência feita no servidor, numa única transação. */
import { currentStatus, fulfillmentOf } from "@/lib/fulfillment";
import { after, NextRequest, NextResponse } from 'next/server';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminAuth } from '@/lib/integration/server/adminAuth';
import { adminDb } from '@/lib/integration/server/admin';
import { isOrderOperator } from '@/lib/integration/server/adminReader';
import { applyRecords, isGatedStage, needsAddress, openReturn, preparationGaps, stageGate } from '@/lib/preparationGaps';
import { rememberStoreCalendar } from '@/lib/scheduledOrderFocus';
import { normalizeStoreSettings } from '@/lib/storeSchedule';
import { canTransitionOrderStatus } from '@/lib/orderStatus';
import { normalizarStatus } from '@/lib/orderUtils';
import { orderDateToMillis } from '@/lib/orderCompat';
import { buildOrderUpdatedEvent } from '@/lib/integration/orderEvents';
import { buildIntegrationEvent, buildOutboxRecord } from '@/lib/integration/contracts';
import { createHash } from 'node:crypto';
import { pixReceivedOnDelivery } from '@/lib/pixMoment';
import { pixPaid } from '@/lib/integration/pixCustomerPolicy';
import { IS_HML } from '@/lib/buildInfo';
import { drainIntegrationOutboxEvent } from '@/lib/integration/server/relay';

export const runtime='nodejs';
export const maxDuration=60;
export const dynamic='force-dynamic';
const headers={ 'cache-control':'private, no-store, max-age=0', 'x-content-type-options':'nosniff' };
const json=(v:unknown,status=200)=>NextResponse.json(v,{status,headers});
const STAGES=['Em Produção','Pronto','Saiu para Entrega','Finalizado'];
const count=(v:unknown)=>Math.max(0,Number(v)||0);
const plain=(v:unknown):v is Record<string,unknown>=>Boolean(v)&&typeof v==='object'&&!Array.isArray(v);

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
  if (!plain(body)||Object.keys(body).some(key=>!['orderId','nextStatus','confirmed','address','rewardPlan','registros','scheduledFor'].includes(key))) return json({ok:false,error:'INVALID_REQUEST'},400);
  const orderId=body.orderId, next=String(body.nextStatus??'');
  if (typeof orderId!=='string'||!/^[A-Za-z0-9_-]{8,80}$/.test(orderId)) return json({ok:false,error:'INVALID_ORDER_ID'},400);
  if (!STAGES.includes(next)||!isGatedStage(next)) return json({ok:false,error:'INVALID_REQUEST'},400);
  const confirmed=body.confirmed===true;
  const address=typeof body.address==='string'?body.address.replace(/\s+/g,' ').trim().slice(0,200):'';
  const plan=next==='Finalizado'&&plain(body.rewardPlan)&&plain(body.rewardPlan.seed)?body.rewardPlan:null;
  try {
    const ref=adminDb.collection('Pedidos').doc(orderId);
    // O vencimento do agendamento segue a agenda publicada pela loja; sem leitura, vale a agenda padrão.
    try{const store=await adminDb.doc('settings/loja').get();rememberStoreCalendar(store.exists?normalizeStoreSettings(store.data()):null);}catch{rememberStoreCalendar(null);}
    const result=await adminDb.runTransaction(async tx=>{
      const snap=await tx.get(ref);
      if(!snap.exists)return{state:'not_found' as const};
      const order=snap.data()||{};
      const saved=currentStatus(order);
      const current=normalizarStatus(typeof saved==='string'?saved:undefined);
      if(current===next)return{state:'existing' as const,status:current,rewardAwarded:false};
      if(!canTransitionOrderStatus(current,next,fulfillmentOf(order.tipoEntrega)==='pickup'))return{state:'conflict' as const,current};
      // O endereço só preenche o que está vazio; o que o cliente informou nunca é trocado.
      const filled=address.length>=8&&needsAddress(preparationGaps(order))?{endereco:address,enderecoRegistradoPor:uid,enderecoRegistradoEm:new Date().toISOString()}:null;
      const records=applyRecords({...order,...filled},body,uid,new Date().toISOString());
      const complete={...order,...filled,...records};
      // O horário se confere pelo estado em que o pedido está agora.
      const gate=stageGate(complete,next);
      if(gate.blocked.length||(gate.pending.length&&!confirmed))return{state:'incomplete' as const,gaps:[...gate.blocked,...gate.pending]};

      // Conclusão manual depois de um retorno: fica registrado quem afirmou a nova tentativa e qual foi a anterior.
      const resolution=next==='Finalizado'&&openReturn(order)?{returnResolution:{kind:'delivered_new_attempt',attemptId:String(order.deliveryFailedAttemptId??'')||null,by:uid,at:new Date().toISOString()}}:null;

      // O evento de status sai sempre depois da última revisão do pedido.
      const now=Timestamp.fromMillis(Math.max(Date.now(),orderDateToMillis(order.statusUpdatedAt)+1,orderDateToMillis(order.commercialRevisedAt)+1));
      const occurredAt=now.toDate().toISOString();
      const slot=current==='Agendado'&&typeof order.scheduledFor==='string'&&!order.scheduleSlotReleasedAt?order.scheduledFor.replace(/\D/g,'').slice(0,12):'';
      const slotRef=/^\d{12}$/.test(slot)?adminDb.collection('schedule_slots').doc(slot):null;
      const slotSnap=slotRef?await tx.get(slotRef):null;
      const userId=String(order.userId??'').trim();
      if(plan&&String(plan.userId??'')!==userId)return{state:'reward_mismatch' as const};
      const summaryRef=plan&&userId?adminDb.doc(`Usuarios/${userId}/Loyalty/state`):null;
      const summarySnap=summaryRef?await tx.get(summaryRef):null;
      const reward=plan&&plain(plan.reward)&&plain(plan.reward.data)&&/^[A-Za-z0-9_-]{1,120}$/.test(String(plan.reward.id))?plan.reward:null;
      const rewardRef=reward?adminDb.doc(`Usuarios/${userId}/RecompensasRecebidas/${String(reward.id)}`):null;
      const rewardSnap=rewardRef?await tx.get(rewardRef):null;
      const event=buildOrderUpdatedEvent({orderId,order:{...complete,...resolution},status:next,occurredAt,occurrenceId:`status-${now.toMillis()}`});
      const eventRef=adminDb.collection('integration_outbox').doc(encodeURIComponent(event.event_id));
      const eventSnap=await tx.get(eventRef);

      // Mesmo identificador da conferência manual: nunca há dois recebimentos do mesmo pedido.
      const received=pixReceivedOnDelivery(complete,next,pixPaid(order));
      const pixId='pix-site-admin-v1-'+createHash('sha256').update(orderId).digest('hex');
      const pixRef=received&&(IS_HML||process.env.DFL_BOT_PIX_CONFIRMATION_V2_ENABLED==='true')?adminDb.collection('integration_outbox').doc(pixId):null;
      const pixSeen=pixRef?await tx.get(pixRef):null;
      const clearsDeferred=order.deliveryCommercialProjectionPending===true&&typeof order.deliveryCommercialProjectionTarget==='string'&&normalizarStatus(order.deliveryCommercialProjectionTarget)===next;
      tx.update(ref,{
        ...filled,...records,...resolution,status:next,
        ...(received?{isPaid:true,paymentStatus:'paid',dflPixConfirmationAt:occurredAt,dflPixConfirmationEventId:pixId,dflPixConfirmationSource:'site_baixa',dflPixConfirmedBy:uid,dflPixNotifyRequested:false}:{}),statusUpdatedAt:now,statusOrigin:'site_admin',
        statusHistory:[...(Array.isArray(order.statusHistory)?order.statusHistory:[]),{status:next,at:now}],
        ...(gate.pending.length?{stageConfirmedGaps:FieldValue.arrayUnion(...gate.pending),stageConfirmedBy:uid,stageConfirmedAt:occurredAt}:{}),
        ...(slotRef?{scheduleSlotReleasedAt:now,scheduleSlotReleasedBy:'admin_status_transition'}:{}),
        ...(clearsDeferred?{deliveryCommercialProjectionPending:false,deliveryCommercialProjectionTarget:null,deliveryCommercialProjectionEventId:null,deliveryCommercialProjectionEventType:null,deliveryCommercialProjectionAt:null}:{}),
      });
      if(!eventSnap.exists)tx.create(eventRef,buildOutboxRecord(event));
      if(pixRef&&!pixSeen?.exists)tx.create(pixRef,buildOutboxRecord(buildIntegrationEvent({event_id:pixId,event_type:'order.payment_confirmed',occurred_at:occurredAt,source_system:'dfl_site',entity_type:'order',entity_id:orderId,correlation_id:orderId,payload:{orderId,deliveryId:'site-order-v1__'+encodeURIComponent(orderId),confirmedAt:occurredAt,amountCents:Math.round(Number(order.total)*100),method:'pix',paid:true,confirmationSource:'site_admin',notifyCustomer:false}}),occurredAt));
      if(slotRef)tx.set(slotRef,{reserved:Math.max(0,count(slotSnap?.data()?.reserved)-1),updatedAt:FieldValue.serverTimestamp()},{merge:true});
      const awarded=Boolean(rewardRef&&reward&&rewardSnap&&!rewardSnap.exists);
      if(awarded&&rewardRef&&reward)tx.set(rewardRef,{...(reward.data as Record<string,unknown>),earnedAt:FieldValue.serverTimestamp()});
      if(summaryRef&&plan){
        const stored=summarySnap?.data()??{}, seed=plan.seed as Record<string,unknown>;
        const base=stored.initialized===true?{total:count(stored.totalOrders),completed:count(stored.completedOrders),cancelled:count(stored.cancelledOrders)}:{total:count(seed.total),completed:count(seed.completed),cancelled:count(seed.cancelled)};
        tx.set(summaryRef,{version:2,initialized:true,totalOrders:Math.max(base.total,1),completedOrders:base.completed+1,cancelledOrders:base.cancelled,lastOrderId:orderId,lastCompletedOrderId:orderId,updatedAt:FieldValue.serverTimestamp()},{merge:true});
      }
      return{state:'changed' as const,status:next,rewardAwarded:awarded,eventId:event.event_id,pixEventId:pixRef?pixId:null};
    });
    if(result.state==='not_found')return json({ok:false,error:'ORDER_NOT_FOUND'},404);
    if(result.state==='incomplete')return json({ok:false,error:'ORDER_INCOMPLETE',gaps:result.gaps},409);
    if(result.state==='conflict')return json({ok:false,error:'ORDER_STATUS_CONFLICT',current:result.current},409);
    if(result.state==='reward_mismatch')return json({ok:false,error:'REWARD_USER_MISMATCH'},409);
    if(result.state==='changed'){
      const ids=[result.eventId,...(result.pixEventId?[result.pixEventId]:[])];
      after(async()=>{for(const id of ids)await drainIntegrationOutboxEvent(id).catch(()=>null);});
    }
    return json({ok:true,changed:result.state==='changed',status:result.status,rewardAwarded:result.rewardAwarded});
  } catch(error) {
    console.error('[admin/orders/stage]',error instanceof Error?error.message:'unknown');
    return json({ok:false,error:'STAGE_UNAVAILABLE'},503);
  }
}
