import {after,NextRequest,NextResponse} from 'next/server';
import {adminAuth} from '@/lib/integration/server/adminAuth';
import {isAdminEmail} from '@/lib/adminAuthorization';
import {reviewSiteRecovery,authorizeSiteRecovery} from '@/lib/integration/server/siteRecovery';
import {drainMessagingIntentFastLane} from '@/lib/integration/server/messagingFastLane';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(v:unknown,status=200)=>NextResponse.json(v,{status,headers:{'cache-control':'private, no-store'}});
export async function POST(req:NextRequest){
 const header=req.headers.get('authorization')||'';
 if(!header.startsWith('Bearer '))return reply({ok:false},401);
 let uid='';
 try{const actor=await adminAuth.verifyIdToken(header.slice(7),true);if(!actor.email||!isAdminEmail(actor.email))return reply({ok:false},403);uid=actor.uid;}catch{return reply({ok:false},401);}
 if(process.env.DFL_BOT_RECOVERY_ENABLED!=='true')return reply({ok:false,code:'OFF'},403);
 let p:Record<string,unknown>;
 try{const raw=await req.text();if(raw.length>2048)throw Error();p=JSON.parse(raw);if(!p||typeof p!=='object'||Array.isArray(p))throw Error();}catch{return reply({ok:false},422);}
 const id=typeof p.orderId==='string'?p.orderId:'';
 if(!/^[A-Za-z0-9_-]{8,160}$/.test(id))return reply({ok:false},422);
 try{
  if(p.action==='review')return reply({ok:true,...await reviewSiteRecovery(id)});
  if(p.action!=='authorize'||p.consentConfirmed!==true||typeof p.reviewKey!=='string'||!/^[a-f0-9]{64}$/.test(p.reviewKey)||!Array.isArray(p.stages)||!p.stages.length||p.stages.length>2||new Set(p.stages).size!==p.stages.length||p.stages.some(s=>typeof s!=='string'||!['order.created','order.production','order.ready','order.pickup_completed','delivery.started','delivery.next_stop','delivery.completed'].includes(s)))return reply({ok:false},422);
  const result=await authorizeSiteRecovery({orderId:id,reviewKey:p.reviewKey,stages:p.stages as string[],actorUid:uid});
  after(async()=>{for(const intentId of result.intentIds)await drainMessagingIntentFastLane(intentId).catch(()=>null);});
  return reply({ok:true,registered:result.intentIds.length});
 }catch{return reply({ok:false,code:'REVIEW_REQUIRED'},409);}
}
