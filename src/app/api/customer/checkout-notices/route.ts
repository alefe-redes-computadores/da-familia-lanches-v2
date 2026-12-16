import {NextRequest,NextResponse} from "next/server";
import {adminAuth} from "@/lib/integration/server/adminAuth";
import {isAdminEmail} from "@/lib/adminAuthorization";
import {emailAddress,orderMailEnabled} from "@/lib/customerEmail/policy";
import {pushConfig,deliveryPushEnabled} from "@/lib/customerPush/policy";
export const runtime="nodejs",dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
export async function GET(req:NextRequest){
 if(req.nextUrl.hostname!=="dafamilialanches.com.br")return reply({ok:false},503);
 const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
 if(!token)return reply({ok:false},401);
 try{
  const claims=await adminAuth.verifyIdToken(token,true);
  const cfg=pushConfig(process.env),verified=claims.email_verified===true&&Boolean(emailAddress(claims.email));
  const pushAvailable=Boolean(cfg&&(!cfg.pilotOnly||(verified&&isAdminEmail(claims.email))));
  // Capability only: no provider receipt, subscription, credential or database read.
  return reply({ok:true,emailEligible:verified,emailAvailable:verified&&orderMailEnabled(process.env),pickupPushAvailable:pushAvailable,deliveryPushAvailable:pushAvailable&&deliveryPushEnabled(process.env)});
 }catch{return reply({ok:false},401)}
}
