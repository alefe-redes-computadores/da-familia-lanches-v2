import {advanceHealth,normalizeEvidence,normalizeHistory,unknownEvidence,scopes,type Scope,type Observation,type Evidence,type Snapshot,type IncidentEntry} from "./liveHealth";
const obj=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const integer=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
type ScopedObservation=Observation&{scope:Scope};
export type Publication={contract:"dfl.live-health.observations";version:1;issuedAt:number;observations:ScopedObservation[]};
export type AuthorityRecord=Snapshot&{authority:{lastIssuedAt:number;lastDigest:string};history:IncidentEntry[]};
export function parsePublication(input:unknown,now:number):Publication|null{
 const v=obj(input);
 if(!v||!exact(v,["contract","version","issuedAt","observations"])||v.contract!=="dfl.live-health.observations"||v.version!==1||!integer(v.issuedAt)||v.issuedAt>now||now-v.issuedAt>120_000||!Array.isArray(v.observations)||v.observations.length<1||v.observations.length>scopes.length)return null;
 const seen=new Set<Scope>(),observations:ScopedObservation[]=[];
 for(const inputRow of v.observations){
  const r=obj(inputRow);if(!r||!exact(r,["scope","at","outcome","definitive"])||!scopes.includes(r.scope as Scope)||!integer(r.at)||r.at>v.issuedAt||v.issuedAt-r.at>300_000||!["ok","transient","degraded","unavailable","unknown","disabled"].includes(String(r.outcome))||typeof r.definitive!=="boolean"||(r.definitive&&!["degraded","unavailable"].includes(String(r.outcome))))return null;
  const scope=r.scope as Scope;if(seen.has(scope))return null;seen.add(scope);
  observations.push({scope,at:r.at,outcome:r.outcome as Observation["outcome"],definitive:r.definitive});
 }
 return {contract:"dfl.live-health.observations",version:1,issuedAt:v.issuedAt,observations};
}
export function applyPublication(raw:unknown,p:Publication,digest:string):{kind:"applied";record:AuthorityRecord}|{kind:"duplicate"|"replay"|"rate"|"ignored"|"incompatible"}{
 if(!/^[a-f0-9]{64}$/.test(digest))return {kind:"incompatible"};
 const v=obj(raw),authority=obj(v?.authority),oldServices=obj(v?.services);
 if(raw!==null&&(!v||v.contract!=="dfl.live-health"||v.version!==1||!authority||!integer(authority.lastIssuedAt)||typeof authority.lastDigest!=="string"||!/^[a-f0-9]{64}$/.test(authority.lastDigest)||!oldServices))return {kind:"incompatible"};
 if(authority&&integer(authority.lastIssuedAt)){
  if(p.issuedAt===authority.lastIssuedAt)return {kind:authority.lastDigest===digest?"duplicate":"replay"};
  if(p.issuedAt<authority.lastIssuedAt)return {kind:"replay"};
  if(p.issuedAt-authority.lastIssuedAt<30_000&&!p.observations.some(o=>o.definitive))return {kind:"rate"};
 }
 const services={} as Record<Scope,Evidence>;
 for(const scope of scopes){
  const old=obj(oldServices?.[scope]);
  services[scope]=old&&integer(old.observedAt)?normalizeEvidence(old,scope,old.observedAt):unknownEvidence();
 }
 const history=normalizeHistory(v?.history,p.issuedAt);
 let changed=false;
 for(const o of p.observations){
  const before=services[o.scope],after=advanceHealth(before,o.scope,o);
  if(after===before)continue;
  changed=true;services[o.scope]=after;
  if(!before.incidentOpen&&after.incidentOpen)history.push({scope:o.scope,kind:"opened",at:o.at});
  if(before.incidentOpen&&!after.incidentOpen&&after.state==="operational")history.push({scope:o.scope,kind:"recovered",at:o.at});
 }
 if(!changed)return {kind:"ignored"};
 return {kind:"applied",record:{contract:"dfl.live-health",version:1,services,authority:{lastIssuedAt:p.issuedAt,lastDigest:digest},history:history.slice(-32)}};
}
