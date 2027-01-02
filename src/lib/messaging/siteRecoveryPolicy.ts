import {phoneCanonicalE164BR} from '@/lib/phoneBR';
import {r11SiteMessageGate} from '@/lib/integration/server/messagingR11Policy';
import {r24MessageStateGuard,normalizedR24Status} from '@/lib/integration/server/r24MessageStateGuard';
type Raw=Record<string,unknown>;
export type SiteRecoveryStage={eventType:string;sourceEventType:string;occurredAt:string;label:string};
const obj=(v:unknown):Raw=>v&&typeof v==='object'&&!Array.isArray(v)?v as Raw:{};
const text=(v:unknown)=>typeof v==='string'?v.trim():'';
const millis=(v:unknown):number=>{
 if(typeof v==='string')return Date.parse(v);
 if(v&&typeof v==='object'&&'toMillis' in v&&typeof v.toMillis==='function')return v.toMillis();
 return NaN;
};
const day=(v:number)=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(v);
export function siteRecoveryPhone(order:Raw){const c=obj(order.customerSnapshot);return phoneCanonicalE164BR(text(c.phoneE164)||text(c.phone)||text(order.userPhone));}
export function siteRecoveryStages(order:Raw,env:Record<string,string|undefined>,now=Date.now()):SiteRecoveryStage[]{
 if(env.DFL_BOT_RECOVERY_ENABLED!=='true'||order.sourceSystem!=='dfl_site'||order.whatsappNotificationsOptOut===true||order.whatsappOptOut===true||order.messagingOptOut===true||order.whatsappNotificationsConsentRevokedAt)return [];
 const phone=siteRecoveryPhone(order),created=millis(order.createdAt||order.created_at);
 const valid=(v:number)=>Number.isFinite(v)&&v>=created-30000&&v<=now+30000&&day(v)===day(now);
 if(!phone||!Number.isFinite(created)||!valid(created))return [];
 const status=normalizedR24Status(order.status),pickup=order.tipoEntrega==='pickup';
 const at=millis(order.statusUpdatedAt),logAt=millis(order.deliveryTrackingLastEventAt),completed=millis(order.deliveryOperationalCompletedAt);
 // The observed geometry is separate from notification proof. Never infer a
 // notification from a position snapshot, or reuse proof from a different route.
 const revised=typeof order.deliveryTrackingPositionRevision==='string';
 const activeProof=!revised||(order.deliveryTrackingPositionState==='active'&&
   typeof order.deliveryRouteId==='string'&&order.deliveryTrackingLastEventRouteId===order.deliveryRouteId);
 const logType=revised?order.deliveryTrackingLastEventType:order.deliveryTrackingEvent;
 const options:SiteRecoveryStage[]=[];
 const add=(eventType:string,sourceEventType:string,stamp:number,label:string)=>{
  if(!valid(stamp))return;
  if(r24MessageStateGuard(eventType,order,sourceEventType)||r11SiteMessageGate({eventType,sourceEventType,phone,order:{...order,whatsappNotificationsConsent:true,whatsappNotificationsConsentAt:new Date(now).toISOString()},env}))return;
  options.push({eventType,sourceEventType,occurredAt:new Date(stamp).toISOString(),label});
 };
 if(/cancel|reembols|devolv/.test(status))return [];
 if(pickup&&status==='finalizado')add('order.pickup_completed','order.updated',at,'Retirada concluída');
 else if(!pickup&&order.deliveryOperationalCompleted===true&&order.deliveryTrackingEvent==='delivery.completed')add('delivery.completed','delivery.completed',completed,'Entrega concluída');
 else if(!pickup&&activeProof&&logType==='delivery.next_stop'&&order.deliveryIsNextStop===true&&order.deliveryStopsAhead===0)add('delivery.next_stop','delivery.next_stop',logAt,'Próxima parada');
 else if(!pickup&&activeProof&&logType==='delivery.out_for_delivery')add('delivery.started','delivery.out_for_delivery',logAt,'Saída para entrega');
 else if(status==='pronto')add('order.ready','order.updated',at,pickup?'Pronto para retirada':'Pedido pronto');
 else if(status==='em producao')add('order.production','order.updated',at,'Início do preparo');
 else if(['pendente','agendado'].includes(status))add('order.created','order.created',created,'Recebimento do pedido');
 return options;
}
export function siteRecoveryMatches(order:Raw,data:Raw,env:Record<string,string|undefined>,now=Date.now()):boolean{
 return typeof order.siteConsentRevision==='string'&&order.siteConsentRevision===data.site_consent_revision&&
   siteRecoveryStages(order,env,now).some(s=>s.eventType===data.messaging_event_type&&s.sourceEventType===data.source_event_type&&s.occurredAt===data.recovery_stage_at);
}
