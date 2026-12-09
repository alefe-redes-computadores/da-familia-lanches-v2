// DH01–DH05: one materialized authority; independent, expiring evidence.
export const scopes=["server","orders","whatsapp","database","workers","sync","backups"] as const;
export type Scope=typeof scopes[number];
export const states=["operational","checking","degraded","unavailable","recovering","unknown","disabled"] as const;
export type HealthState=typeof states[number];
export type Evidence={state:HealthState;observedAt:number|null;validUntil:number|null;failures:number;successes:number;incidentOpen:boolean;confirmation:"none"|"consecutive"|"definitive"};
export type Snapshot={contract:"dfl.live-health";version:1;services:Record<Scope,Evidence>};
export type Observation={at:number;outcome:"ok"|"transient"|"degraded"|"unavailable"|"unknown"|"disabled";definitive?:boolean};
const ttl=(scope:Scope)=>scope==="backups"?7_200_000:600_000;
const integer=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
const record=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
export const unknownEvidence=(at:number|null=null):Evidence=>({state:"unknown",observedAt:at,validUntil:null,failures:0,successes:0,incidentOpen:false,confirmation:"none"});
export function normalizeEvidence(value:unknown,scope:Scope,now:number):Evidence{
 const v=record(value),state=v.state as HealthState,at=v.observedAt,until=v.validUntil;
 if(!integer(now)||!integer(at)||at>now||!integer(until)||until<=now||until<=at||until-at>ttl(scope)||!states.includes(state))return unknownEvidence(integer(at)&&at<=now?at:null);
 if(!integer(v.failures)||!integer(v.successes)||v.failures>1000||v.successes>1000||typeof v.incidentOpen!=="boolean"||!["none","consecutive","definitive"].includes(String(v.confirmation)))return unknownEvidence(at);
 const confirmation=v.confirmation as Evidence["confirmation"],confirmed=confirmation==="definitive"||(confirmation==="consecutive"&&v.failures>=3);
 if((state==="degraded"||state==="unavailable")&&(!confirmed||!v.incidentOpen||v.successes!==0))return unknownEvidence(at);
 if(state==="recovering"&&(!v.incidentOpen||!confirmed||v.successes!==1))return unknownEvidence(at);
 if(state==="operational"&&(v.incidentOpen||v.failures!==0||v.successes<1||confirmation!=="none"))return unknownEvidence(at);
 if(state==="checking"&&(v.incidentOpen||v.failures<1||v.failures>=3||confirmation!=="none"))return unknownEvidence(at);
 if(state==="unknown"||state==="disabled")return {...unknownEvidence(at),state,validUntil:until,...(v.incidentOpen&&confirmed?{incidentOpen:true,failures:v.failures,confirmation}: {})};
 return {state,observedAt:at,validUntil:until,failures:v.failures,successes:v.successes,incidentOpen:v.incidentOpen,confirmation};
}
export function normalizeSnapshot(raw:unknown,now=Date.now()):Snapshot{
 const v=record(raw),s=v.contract==="dfl.live-health"&&v.version===1?record(v.services):{};
 return {contract:"dfl.live-health",version:1,services:Object.fromEntries(scopes.map(scope=>[scope,normalizeEvidence(s[scope],scope,now)])) as Record<Scope,Evidence>};
}
// Reference producer reducer; duplicate observations never advance counts.
export function advanceHealth(previous:Evidence,scope:Scope,next:Observation):Evidence{
 if(!integer(next.at)||!["ok","transient","degraded","unavailable","unknown","disabled"].includes(next.outcome))return previous;
 if(previous.observedAt!==null&&next.at<=previous.observedAt)return previous;
 const old=normalizeEvidence(previous,scope,next.at),historical=previous.observedAt!==null?normalizeEvidence(previous,scope,previous.observedAt):unknownEvidence(),incident=historical.incidentOpen?historical:old,at=next.at,base={observedAt:at,validUntil:at+ttl(scope)};
 if(next.outcome==="unknown"||next.outcome==="disabled")return {...unknownEvidence(at),...base,state:next.outcome,...(incident.incidentOpen?{incidentOpen:true,failures:incident.failures,confirmation:incident.confirmation}:{})};
 if(next.outcome==="ok"){
  if(incident.incidentOpen&&old.state!=="recovering")return {...incident,...base,state:"recovering",successes:1};
  if(old.state==="recovering"&&old.observedAt!==null&&at-old.observedAt<30_000)return previous;
  return {...base,state:"operational",failures:0,successes:Math.min(1000,old.state==="operational"?old.successes+1:1),incidentOpen:false,confirmation:"none"};
 }
 if(next.definitive!==true&&old.failures>0&&old.observedAt!==null&&at-old.observedAt<30_000)return previous;
 const failures=Math.min(1000,(incident.incidentOpen?incident.failures:old.failures)+1),confirmed=next.definitive===true||failures>=3||incident.incidentOpen;
 return {...base,state:confirmed?(next.outcome==="unavailable"?"unavailable":"degraded"):"checking",failures,successes:0,incidentOpen:confirmed,confirmation:next.definitive===true||incident.confirmation==="definitive"?"definitive":confirmed?"consecutive":"none"};
}
export type PublicNotice={notice:"none"|"delayed";validUntil:number|null};
export function publicCommunicationNotice(snapshot:Snapshot,now=Date.now()):PublicNotice{
 const s=normalizeEvidence(snapshot.services.whatsapp,"whatsapp",now);
 return s.incidentOpen&&["degraded","unavailable","recovering"].includes(s.state)?{notice:"delayed",validUntil:s.validUntil}:{notice:"none",validUntil:null};
}

export type IncidentEntry={scope:Scope;kind:"opened"|"recovered";at:number};
export function normalizeHistory(raw:unknown,now=Date.now()):IncidentEntry[]{
 if(!Array.isArray(raw))return [];
 return raw.slice(-32).flatMap(item=>{
  const v=record(item);
  return scopes.includes(v.scope as Scope)&&(v.kind==="opened"||v.kind==="recovered")&&integer(v.at)&&v.at<=now?[{scope:v.scope as Scope,kind:v.kind,at:v.at}]:[];
 });
}
