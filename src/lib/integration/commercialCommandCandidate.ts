/**
 * Candidate contract only, NOT a transport or mutation authority.
 * Activation requires bilateral approval, authenticated binding, transaction,
 * canonical commercial recalculation, audit/inbox/outbox and projection readback.
 */
const FIELDS=["customer.name","customer.phone","delivery.address.street","delivery.address.number","delivery.address.district","delivery.address.complement","delivery.address.reference","delivery.address.city","delivery.address.cep","customerNote","items","delivery.mode","schedule","delivery.fee","discount","payment.method","payment.changeFor"] as const;
export type CommercialField=typeof FIELDS[number];
const fieldSet=new Set<string>(FIELDS);
const textFields=new Set<string>(FIELDS.filter(field=>field.startsWith("delivery.address.")||field==="customer.name"||field==="customer.phone"||field==="customerNote"));
const clearable=new Set<string>(["delivery.address.complement","delivery.address.reference","customerNote","schedule","payment.changeFor"]);
export type CommercialOperation={field:CommercialField;op:"replace";value:unknown}|{field:CommercialField;op:"clear"};
export type CommercialCommandCandidate={commandId:string;orderId:string;deliveryId:string;expectedCommercialVersion:number;operations:CommercialOperation[];actor:{id:string;role:string};reason:string;correlationId:string};
const record=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==="object"&&!Array.isArray(v));
const exact=(v:Record<string,unknown>,fields:readonly string[])=>Object.keys(v).length===fields.length&&fields.every(field=>Object.prototype.hasOwnProperty.call(v,field));
const str=(v:unknown,max:number):v is string=>typeof v==="string"&&v.length>0&&v.length<=max&&v.trim()===v;
const id=(v:unknown):v is string=>str(v,160)&&/^[A-Za-z0-9_-]+$/.test(v);
const version=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
const money=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1000000&&Math.abs(v*100-Math.round(v*100))<1e-7;
function validValue(field:CommercialField,value:unknown){
 if(textFields.has(field)){if(!str(value,field==="customerNote"?300:160))return false;return true;}
 if(field==="delivery.mode")return value==="delivery"||value==="pickup";
 if(field==="payment.method")return value==="pix"||value==="cartao"||value==="dinheiro";
 if(field==="delivery.fee"||field==="discount"||field==="payment.changeFor")return money(value);
 if(field==="schedule")return typeof value==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00-03:00$/.test(value)&&Number.isFinite(Date.parse(value));
 // Items must pass the existing catalog/price/add-on authority before any mutation.
 if(field==="items")return Array.isArray(value)&&value.length>0&&value.length<=80&&value.every(item=>record(item)&&exact(item,["productId","quantity","addonIds","observation"])&&id(item.productId)&&typeof item.quantity==="number"&&Number.isInteger(item.quantity)&&item.quantity>=1&&item.quantity<=30&&Array.isArray(item.addonIds)&&item.addonIds.length<=80&&item.addonIds.every(id)&&new Set(item.addonIds).size===item.addonIds.length&&typeof item.observation==="string"&&item.observation.length<=180);
 return false;
}
export function parseCommercialCommandCandidate(input:unknown):CommercialCommandCandidate{
 if(!record(input)||!exact(input,["commandId","orderId","deliveryId","expectedCommercialVersion","operations","actor","reason","correlationId"]))throw Error("COMMAND_SHAPE");
 if(!id(input.commandId)||!id(input.orderId)||!id(input.deliveryId)||!id(input.correlationId)||!version(input.expectedCommercialVersion)||input.expectedCommercialVersion>=Number.MAX_SAFE_INTEGER||!str(input.reason,300))throw Error("COMMAND_FIELDS");
 if(!record(input.actor)||!exact(input.actor,["id","role"])||!id(input.actor.id)||!id(input.actor.role))throw Error("COMMAND_ACTOR");
 if(!Array.isArray(input.operations)||input.operations.length<1||input.operations.length>FIELDS.length)throw Error("COMMAND_OPERATIONS");
 const seen=new Set<string>();const operations:CommercialOperation[]=[];
 for(const raw of input.operations){
  if(!record(raw)||typeof raw.field!=="string"||!fieldSet.has(raw.field)||seen.has(raw.field))throw Error("COMMAND_FIELD");
  const field=raw.field as CommercialField;seen.add(field);
  if(raw.op==="clear"&&exact(raw,["field","op"])&&clearable.has(field)){operations.push({field,op:"clear"});continue;}
  if(raw.op==="replace"&&exact(raw,["field","op","value"])&&validValue(field,raw.value)){operations.push({field,op:"replace",value:raw.value});continue;}
  throw Error("COMMAND_VALUE");
 }
 return {commandId:input.commandId,orderId:input.orderId,deliveryId:input.deliveryId,expectedCommercialVersion:input.expectedCommercialVersion,operations,actor:{id:input.actor.id,role:input.actor.role},reason:input.reason,correlationId:input.correlationId};
}
function canonical(value:unknown):unknown{
 if(Array.isArray(value))return value.map(canonical);
 if(record(value))return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
 return value;
}
export function canonicalCommercialCommand(command:CommercialCommandCandidate):string{
 // Independent operations on distinct fields may be reordered without changing intent.
 return JSON.stringify(canonical({...command,operations:[...command.operations].sort((a,b)=>a.field<b.field?-1:a.field>b.field?1:0)}));
}
type Context={orderId:string;deliveryId:string;commercialVersion:number;authorizedActor:{id:string;role:string};allowedFields:ReadonlySet<CommercialField>;terminal:boolean;paymentConfirmed:boolean;logisticsLocked:boolean;previousReceipt?:{fingerprint:string;version:number}};
export function inspectCommercialCommandCandidate(command:CommercialCommandCandidate,context:Context){
 if(command.orderId!==context.orderId||command.deliveryId!==context.deliveryId||command.actor.id!==context.authorizedActor.id||command.actor.role!==context.authorizedActor.role)return{kind:"denied" as const};
 const fingerprint=canonicalCommercialCommand(command);
 if(context.previousReceipt)return context.previousReceipt.fingerprint===fingerprint?{kind:"replay" as const,version:context.previousReceipt.version}:{kind:"idempotency_conflict" as const};
 if(!version(context.commercialVersion)||context.commercialVersion>=Number.MAX_SAFE_INTEGER)return{kind:"invalid_authority" as const};
 if(command.expectedCommercialVersion!==context.commercialVersion)return{kind:"version_conflict" as const,version:context.commercialVersion};
 if(context.terminal||command.operations.some(op=>!context.allowedFields.has(op.field)))return{kind:"denied" as const};
 // Conservative initial envelope: never authorize financial or route-sensitive writes after a confirmed payment or irreversible logistics.
 if(command.operations.some(op=>context.paymentConfirmed&&["items","delivery.mode","delivery.fee","discount","payment.method","payment.changeFor"].includes(op.field)||context.logisticsLocked&&(op.field.startsWith("delivery.")||op.field==="items"||op.field==="schedule")))return{kind:"locked" as const};
 return{kind:"requires_authoritative_validation" as const,nextVersion:context.commercialVersion+1,fingerprint,changedFields:command.operations.map(op=>op.field)};
}
export function inspectCommercialProjectionCandidate(appliedVersion:number,incomingVersion:number,identityMatches:boolean){
 if(!identityMatches||!version(appliedVersion)||!version(incomingVersion)||incomingVersion===0)return"denied";
 if(incomingVersion<=appliedVersion)return"already_applied";
 return incomingVersion===appliedVersion+1?"apply_explicit_patch":"reconcile_snapshot";
}
export function commercialSyncStageCandidate(evidence:{siteVersion?:number;outboxVersion?:number;acceptedVersion?:number;projectedVersion?:number;expectedVersion:number;identityMatches:boolean}){
 if(!evidence.identityMatches||!version(evidence.expectedVersion)||evidence.expectedVersion===0)return"unconfirmed";
 const expected=evidence.expectedVersion;
 if(evidence.siteVersion!==expected)return"requested";
 if(evidence.outboxVersion!==expected)return"site_confirmed";
 if(evidence.acceptedVersion!==expected)return"queued";
 if(evidence.projectedVersion!==expected)return"receiver_accepted";
 return"projection_confirmed";
}
