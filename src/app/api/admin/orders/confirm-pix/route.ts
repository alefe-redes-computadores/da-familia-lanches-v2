import {createHash} from 'node:crypto';
import {after,NextRequest,NextResponse} from 'next/server';
import {adminAuth} from '@/lib/integration/server/adminAuth';
import {adminDb} from '@/lib/integration/server/admin';
import {isAdminEmail} from '@/lib/adminAuthorization';
import {isPixOperator} from '@/lib/integration/server/adminReader';
import {buildIntegrationEvent,buildOutboxRecord} from '@/lib/integration/contracts';
import {drainIntegrationOutboxEvent} from '@/lib/integration/server/relay';
import {isPixOrder,pixPaid,pixNoticeAuthorized} from '@/lib/integration/pixCustomerPolicy';
import {IS_HML} from '@/lib/buildInfo';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export async function GET(req:NextRequest){
 const bearer=req.headers.get('authorization')?.replace(/^Bearer\s+/i,'').trim()||'';
 try{const actor=await adminAuth.verifyIdToken(bearer,true);if(!actor.email||!(await isPixOperator(actor)))return reply({ok:false},403);return reply({ok:true,enabled:IS_HML||process.env.DFL_BOT_PIX_CONFIRMATION_V2_ENABLED==='true'});}catch{return reply({ok:false},401);}
}
export async function POST(req:NextRequest){
 const bearer=req.headers.get('authorization')?.replace(/^Bearer\s+/i,'').trim()||'';
 let uid:string,permanent=false;
 try{const actor=await adminAuth.verifyIdToken(bearer,true);if(!actor.email||!(await isPixOperator(actor)))return reply({ok:false},403);uid=actor.uid;permanent=isAdminEmail(actor.email);}catch{return reply({ok:false},401);}
 // Na homologação a confirmação é sempre registrável (sem aviso ao cliente); em produção vale a chave.
 const synced=process.env.DFL_BOT_PIX_CONFIRMATION_V2_ENABLED==='true';
 if(!synced&&!IS_HML)return reply({ok:false,error:'Sincronização Pix ainda não habilitada.'},503);
 try{
  const raw=await req.text();if(!raw||raw.length>350)return reply({ok:false},400);
  const p=JSON.parse(raw) as Record<string,unknown>,orderId=p.orderId,notify=p.notifyCustomer,expected=p.amountCents;
  if(typeof orderId!=='string'||!/^site_[a-f0-9]{40}$/.test(orderId)||typeof notify!=='boolean'||!Number.isSafeInteger(expected)||Number(expected)<=0||Object.keys(p).length!==3)return reply({ok:false},400);
  const ref=adminDb.collection('Pedidos').doc(orderId);
  const result=await adminDb.runTransaction(async tx=>{
   const snap=await tx.get(ref),order=snap.data()||{},amountCents=Math.round(Number(order.total)*100);
   if(!snap.exists||!isPixOrder(order)||amountCents!==expected)return {state:'conflict' as const};
   if(pixPaid(order))return {state:'existing' as const};
   const at=new Date().toISOString(),id='pix-site-admin-v1-'+createHash('sha256').update(orderId).digest('hex');
   const requestNotice=permanent&&synced&&notify===true&&pixNoticeAuthorized(order,at);
   const out=adminDb.collection('integration_outbox').doc(id),seen=await tx.get(out);
   if(seen.exists)return {state:'conflict' as const};
   const event=buildIntegrationEvent({event_id:id,event_type:'order.payment_confirmed',occurred_at:at,source_system:'dfl_site',entity_type:'order',entity_id:orderId,correlation_id:orderId,payload:{orderId,deliveryId:'site-order-v1__'+encodeURIComponent(orderId),confirmedAt:at,amountCents,method:'pix',paid:true,confirmationSource:'site_admin',notifyCustomer:requestNotice}});
   tx.update(ref,{isPaid:true,paymentStatus:'paid',dflPixConfirmationAt:at,dflPixConfirmationEventId:id,dflPixConfirmationSource:'site_admin',dflPixConfirmedBy:uid,dflPixNotifyRequested:requestNotice});
   tx.create(out,buildOutboxRecord(event,at));
   return {state:'changed' as const,eventId:id};
  });
  if(result.state==='conflict')return reply({ok:false,error:'Pedido ou valor mudou. Atualize antes de confirmar.'},409);
  if(result.state==='changed')after(async()=>{await drainIntegrationOutboxEvent(result.eventId).catch(()=>null);});
  return reply({ok:true,paid:true,changed:result.state==='changed'});
 }catch(e){return reply({ok:false,error:'Não foi possível confirmar o Pix.'},e instanceof SyntaxError?400:503);}
}
