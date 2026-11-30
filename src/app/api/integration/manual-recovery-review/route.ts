import {NextRequest,NextResponse} from 'next/server';
import {assertSignedIntegrationRequest} from '@/lib/integration/server/signature';
import {availableBotStages} from '@/lib/integration/server/siteRecovery';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(v:unknown,status=200)=>NextResponse.json(v,{status,headers:{'cache-control':'private, no-store'}});
export async function POST(req:NextRequest){
 if(process.env.DFL_BOT_RECOVERY_ENABLED!=='true')return reply({ok:false},403);
 try{
  const raw=await req.text();if(raw.length>1500)return reply({ok:false},422);
  const p=JSON.parse(raw);
  if(!p||Object.keys(p).length!==3||!/^bot-review-[a-f0-9-]{36}$/.test(p.event_id)||!/^entregas:dfl-[A-Za-z0-9-]{12,120}$/.test(p.order_key)||!Array.isArray(p.events)||p.events.length>7||new Set(p.events).size!==p.events.length)return reply({ok:false},422);
  try{assertSignedIntegrationRequest({body:raw,timestamp:req.headers.get('x-dfl-timestamp'),signature:req.headers.get('x-dfl-signature'),eventId:req.headers.get('x-dfl-event-id'),expectedEventId:p.event_id});}catch{return reply({ok:false},401);}
  return reply({ok:true,available:await availableBotStages(p.order_key,p.events)});
 }catch{return reply({ok:false},503);}
}
