import { pixMomentOf } from "@/lib/pixMoment";
import "server-only";
import {createHash,timingSafeEqual} from "node:crypto";
import {getOrderItems,orderDateToMillis,normalizePaymentMethod} from "@/lib/orderCompat";
import {isPixOrder,pixPaid} from "@/lib/integration/pixCustomerPolicy";
const sha=(v:string)=>createHash("sha256").update(v).digest("hex");
const equal=(a:string,b:string)=>timingSafeEqual(Buffer.from(sha(a),"hex"),Buffer.from(sha(b),"hex"));
const clean=(v:unknown,max:number)=>typeof v==="string"?v.trim().slice(0,max):"";
export const validGuestOrderId=(v:unknown):v is string=>typeof v==="string"&&/^site_[a-f0-9]{40}$/.test(v);
const validKey=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{16,80}$/.test(v);
export function guestClaimIdentity(orderId:unknown,key:unknown){
 if(!validGuestOrderId(orderId)||!validKey(key))return null;
 const guestActorId="guest_"+sha(key).slice(0,24),expected="site_"+sha(guestActorId+":"+key).slice(0,40);
 return equal(orderId,expected)?{orderId,guestActorId}:null;
}
export function validGuestClaimOrder(orderId:string,order:Record<string,unknown>,guestActorId:string){
 const identity=guestClaimIdentity(orderId,order.clientRequestId);
 return Boolean(identity&&equal(identity.guestActorId,guestActorId)&&typeof order.userId==="string"&&equal(order.userId,guestActorId)&&order.customerMode==="guest"&&order.sourceSystem==="dfl_site"&&order.checkoutChannel==="site");
}
export function inspectGuestClaim(uid:string,claim:Record<string,unknown>|null,identity:{orderId:string;guestActorId:string}){
 if(!claim)return "create" as const;
 return claim.uid===uid&&claim.orderId===identity.orderId&&claim.guestActorId===identity.guestActorId?"replay" as const:"denied" as const;
}
const STATUSES=new Set(["Agendado","Pendente","Em Produção","Pronto","Saiu para Entrega","Finalizado","Cancelado"]);
/** Read-only minimized history. No capability, contact/address, internal note, route or loyalty. */
export function projectLinkedGuestOrder(orderId:string,order:Record<string,unknown>){
 const status=typeof order.status==="string"&&STATUSES.has(order.status)?order.status:"unknown";
 const total=typeof order.total==="number"&&Number.isFinite(order.total)&&order.total>=0?order.total:null;
 const createdAt=orderDateToMillis(order.data??order.createdAt)||null;
 const updatedAt=orderDateToMillis(order.statusUpdatedAt)||null;
 const method=normalizePaymentMethod(order.metodoPagamento);
 const items=getOrderItems(order).map(item=>({name:clean(item.name,160),quantity:item.quantity}));
 return {id:orderId,status,accepted:Boolean(order.acceptedAt),total,createdAt,updatedAt,deliveryMode:order.tipoEntrega==="pickup"?"pickup":order.tipoEntrega==="delivery"?"delivery":null,scheduledLabel:clean(order.scheduledLabel,100)||null,method:method==="outro"?null:method,pixMoment:pixMomentOf(order),pixConfirmed:status!=="Cancelado"&&isPixOrder(order)&&pixPaid(order),items:items.slice(0,80),itemLines:items.length};
}
