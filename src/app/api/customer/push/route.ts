import {isAdminEmail} from "@/lib/adminAuthorization";
import {readBoundedJson} from "@/lib/server/readBoundedJson";
import {NextRequest,NextResponse} from "next/server";
import {adminAuth} from "@/lib/integration/server/adminAuth";
import {customerPushInfo,enableCustomerPush,disableCustomerPush} from "@/lib/customerPush/server";
import {validOrderId,parseSubscription} from "@/lib/customerPush/policy";
export const runtime="nodejs";export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
async function authenticate(req:NextRequest){const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];return token?adminAuth.verifyIdToken(token,true).catch(()=>null):null;}
const official=(req:NextRequest)=>req.nextUrl.hostname==="dafamilialanches.com.br";
const pilotAllowed=(auth:{email?:string;email_verified?:boolean})=>auth.email_verified===true&&isAdminEmail(auth.email);
export async function GET(req:NextRequest){
 if(!official(req))return reply({ok:false,available:false},503);
 const auth=await authenticate(req),id=req.nextUrl.searchParams.get("orderId");
 if(!auth)return reply({ok:false},401);if(!validOrderId(id))return reply({ok:false},400);
 try{const data=await customerPushInfo(id,auth.uid,pilotAllowed(auth),req.nextUrl.searchParams.get("device")??undefined);return data?reply({ok:true,...data}):reply({ok:false},404);}catch{return reply({ok:false},503);}
}
export async function POST(req:NextRequest){
 if(!official(req))return reply({ok:false},503);
 const auth=await authenticate(req);if(!auth)return reply({ok:false},401);
 try{const input=await readBoundedJson(req,4096);if(!input.ok)return reply({ok:false},input.status);const body=input.value&&typeof input.value==="object"&&!Array.isArray(input.value)?input.value as {orderId?:unknown;enabled?:unknown;subscription?:unknown}:null;if(!validOrderId(body?.orderId)||typeof body?.enabled!=="boolean")return reply({ok:false},400);
 if(!body.enabled)return reply({ok:await disableCustomerPush(body.orderId,auth.uid)});
 const sub=parseSubscription(body.subscription);if(!sub)return reply({ok:false},400);
 return reply({ok:await enableCustomerPush(body.orderId,auth.uid,sub,pilotAllowed(auth))});
 }catch{return reply({ok:false},503);}
}
