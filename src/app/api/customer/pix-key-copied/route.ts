import { createHash,timingSafeEqual } from 'node:crypto';
import { after,NextRequest,NextResponse } from 'next/server';
import { adminAuth } from '@/lib/integration/server/adminAuth';
import { adminDb } from '@/lib/integration/server/admin';
import { buildIntegrationEvent,buildOutboxRecord } from '@/lib/integration/contracts';
import { drainIntegrationOutboxEvent } from '@/lib/integration/server/relay';
import { isPixOrder,pixPaid,validPixCopyAt } from '@/lib/integration/pixCustomerPolicy';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const reply=(ok:boolean,status:number)=>NextResponse.json({ok},{status,headers});
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
const eq=(a:string,b:string)=>timingSafeEqual(Buffer.from(hash(a),'hex'),Buffer.from(hash(b),'hex'));
export async function POST(req:NextRequest){
 try{
  const raw=await req.text();if(!raw||raw.length>500)return reply(false,400);
  const p=JSON.parse(raw) as Record<string,unknown>,id=p.orderId,key=p.trackingKey,informed=p.informed===true;
  if(typeof id!=='string'||!/^site_[a-f0-9]{40}$/.test(id)||Object.keys(p).some(k=>k!=='orderId'&&k!=='trackingKey'&&k!=='informed'))return reply(false,400);
  const bearer=req.headers.get('authorization')?.replace(/^Bearer\s+/i,'').trim()||'';
  let uid:string;
  if(typeof key==='string'&&/^[A-Za-z0-9_-]{16,80}$/.test(key)&&!bearer){
   uid='guest_'+hash(key).slice(0,24);
   if(!eq(id,'site_'+hash(uid+':'+key).slice(0,40)))return reply(false,404);
  }else if(bearer&&key===undefined){try{uid=(await adminAuth.verifyIdToken(bearer,true)).uid;}catch{return reply(false,401);}}
  else return reply(false,401);
  const ref=adminDb.collection('Pedidos').doc(id);
  const result=await adminDb.runTransaction(async tx=>{
    const snap=await tx.get(ref),order=snap.data()||{};
    if(!snap.exists||!isPixOrder(order)||order.checkoutChannel!=='site'||!eq(String(order.userId||''),uid)||
      (typeof key==='string'?(order.customerMode!=='guest'||!eq(String(order.clientRequestId||''),key)):order.customerMode!=='google'))return null;
    const recorded=validPixCopyAt(order.pixKeyCopiedAt);
    const at=recorded?String(order.pixKeyCopiedAt):new Date().toISOString(),eventId='pix-copy-v1-'+hash(id);
    const event=buildIntegrationEvent({event_id:eventId,event_type:'order.pix_key_copied',entity_type:'order',entity_id:id,source_system:'dfl_site',occurred_at:at,payload:{orderId:id,deliveryId:'site-order-v1__'+encodeURIComponent(id),copiedAt:at}});
    // Avisar o Entregas não liga o robô: a mensagem ao cliente tem trava própria (DFL_BOT_PIX_COPIED_ENABLED).
    const enabled=process.env.DFL_BOT_PIX_CONFIRMATION_V2_ENABLED==='true'||process.env.DFL_SITE_PIX_INFORMED_EVENT_ENABLED==='true';
    const out=adminDb.collection('integration_outbox').doc(eventId);
    const seen=enabled?await tx.get(out):null;
    // "Já fiz o Pix" abre a conferência da loja; nada é marcado como recebido.
    if(informed){
      if(pixPaid(order))return {eventId:''};
      const told=validPixCopyAt(order.pixPaymentInformedAt)?String(order.pixPaymentInformedAt):null,informedAt=told??new Date().toISOString();
      // O aviso ao Entregas fica desligado até o receptor do ambiente aceitar o tipo.
      const informedId='pix-informed-v1-'+hash(id),informedRef=adminDb.collection('integration_outbox').doc(informedId);
      const emit=process.env.DFL_SITE_PIX_INFORMED_EVENT_ENABLED==='true'&&!(await tx.get(informedRef)).exists;
      if(!told)tx.update(ref,{pixPaymentInformedAt:informedAt});
      if(emit)tx.create(informedRef,buildOutboxRecord(buildIntegrationEvent({event_id:informedId,event_type:'order.pix_payment_informed',entity_type:'order',entity_id:id,source_system:'dfl_site',occurred_at:informedAt,payload:{orderId:id,deliveryId:'site-order-v1__'+encodeURIComponent(id),informedAt}}),informedAt));
      return {eventId:emit?informedId:''};
    }
    if(!recorded)tx.update(ref,{pixKeyCopiedAt:at});
    if(enabled&&seen&&!seen.exists)tx.create(out,buildOutboxRecord(event,at));
    return {eventId:enabled?eventId:''};
  });
  if(!result)return reply(false,404);
  if(result.eventId)after(async()=>{await drainIntegrationOutboxEvent(result.eventId).catch(()=>null);});
  return reply(true,200);
 }catch(e){return reply(false,e instanceof SyntaxError?400:503);}
}
