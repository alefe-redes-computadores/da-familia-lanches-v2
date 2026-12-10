import {NextRequest,NextResponse} from "next/server";
import {FieldPath,FieldValue} from "firebase-admin/firestore";
import {adminAuth} from "@/lib/integration/server/adminAuth";
import {adminDb} from "@/lib/integration/server/admin";
import {readBoundedJson} from "@/lib/server/readBoundedJson";
import {guestClaimIdentity,inspectGuestClaim,projectLinkedGuestOrder,validGuestClaimOrder,validGuestOrderId} from "@/lib/integration/server/guestOrderClaimPolicy";
export const runtime="nodejs",dynamic="force-dynamic";
const COLLECTION="dfl_guest_order_claims_v1",PAGE=12;
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const reply=(body:Record<string,unknown>,status=200)=>NextResponse.json(body,{status,headers});
const deny=()=>reply({ok:false,error:"CLAIM_UNAVAILABLE"},404);
async function owner(request:NextRequest){
 const token=request.headers.get("authorization")?.replace(/^Bearer\s+/i,"").trim();
 if(!token)return null;
 try{const claims=await adminAuth.verifyIdToken(token,true);return claims.uid||null}catch{return null}
}
export async function POST(request:NextRequest){
 const uid=await owner(request);if(!uid)return reply({ok:false,error:"AUTH_REQUIRED"},401);
 try{
  const parsed=await readBoundedJson(request,512);if(!parsed.ok)return reply({ok:false,error:"CLAIM_INVALID"},parsed.status);
  const body=parsed.value;
  if(!body||typeof body!=="object"||Array.isArray(body))return deny();
  const r=body as Record<string,unknown>;
  if(Object.keys(r).length!==3||r.confirmOwnOrder!==true)return deny();
  const identity=guestClaimIdentity(r.orderId,r.trackingKey);if(!identity)return deny();
  const ref=adminDb.collection(COLLECTION).doc(identity.orderId),orderRef=adminDb.collection("Pedidos").doc(identity.orderId);
  const result=await adminDb.runTransaction(async tx=>{
   const [saved,existing]=await Promise.all([tx.get(orderRef),tx.get(ref)]);
   const order=saved.data();
   if(!saved.exists||!order||!validGuestClaimOrder(identity.orderId,order,identity.guestActorId))return null;
   // Unique global claim. Never write to Pedidos, userId, loyalty or outbox.
   const decision=inspectGuestClaim(uid,existing.exists?existing.data()??{}:null,identity);
   if(decision==="denied")return null;
   if(decision==="create")tx.create(ref,{uid,orderId:identity.orderId,guestActorId:identity.guestActorId,createdAt:FieldValue.serverTimestamp()});
   return {order:projectLinkedGuestOrder(identity.orderId,order),alreadyLinked:decision==="replay"};
  });
  if(!result)return deny();
  return reply({ok:true,...result});
 }catch{return reply({ok:false,error:"CLAIM_UNAVAILABLE"},503)}
}
export async function GET(request:NextRequest){
 const uid=await owner(request);if(!uid)return reply({ok:false,error:"AUTH_REQUIRED"},401);
 try{
  const cursor=request.nextUrl.searchParams.get("cursor");
  if(cursor!==null&&!validGuestOrderId(cursor))return reply({ok:false,error:"CLAIM_INVALID"},400);
  const query=adminDb.collection(COLLECTION).where("uid","==",uid).orderBy(FieldPath.documentId());
  const result=await (cursor?query.startAfter(cursor):query).limit(PAGE+1).get();
  const page=result.docs.slice(0,PAGE);
  const eligible=page.filter(doc=>validGuestOrderId(doc.id)&&doc.data().uid===uid&&doc.data().orderId===doc.id&&typeof doc.data().guestActorId==="string");
  const orders=eligible.length?await adminDb.getAll(...eligible.map(doc=>adminDb.collection("Pedidos").doc(doc.id))):[];
  const byId=new Map(eligible.map(doc=>[doc.id,doc.data().guestActorId as string]));
  const items=orders.flatMap(doc=>{const value=doc.data(),actor=byId.get(doc.id);return actor&&value&&validGuestClaimOrder(doc.id,value,actor)?[projectLinkedGuestOrder(doc.id,value)]:[]});
  return reply({ok:true,items,unavailableCount:page.length-items.length,nextCursor:result.docs.length>PAGE?page.at(-1)?.id??null:null});
 }catch{return reply({ok:false,error:"CLAIM_UNAVAILABLE"},503)}
}
