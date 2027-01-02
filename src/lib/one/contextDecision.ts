/**
 * ONE context decision v1. Pure candidate selection; no rendering, mutations,
 * timers, paid provider or shared personal data. Surface owns actual actions.
 */
export type Reason='protection'|'explicit'|'blocker'|'continuity'|'economy'|'discovery'
export type Presence='silent'|'suggest'|'confirm'
export type ContextDecision = Readonly<{
  id:string; scope:string; reason:Reason; presence:Presence; relevance:number;
  evidenceId:string; evidenceRevision:number; validUntil:number;
  action:'read'|'mutation'; requiresPermission?:string;
}>
export type DecisionContext = Readonly<{
  enabled:boolean; scope:string; now:number; sensitive:boolean; criticalModal:boolean;
  permissions:ReadonlySet<string>; dismissed:ReadonlySet<string>;
  evidence:ReadonlyMap<string,{revision:number;revoked:boolean}>;
}>
const order:Record<Reason,number>={protection:0,explicit:1,blocker:2,continuity:3,economy:4,discovery:5}
const compare=(a:string,b:string)=>a<b?-1:a>b?1:0
export function selectContextDecision(input:readonly ContextDecision[],ctx:DecisionContext):ContextDecision|undefined {
  if(!ctx.enabled||ctx.sensitive||ctx.criticalModal||!Number.isFinite(ctx.now))return undefined
  // One identifier cannot represent two competing or conflicting actions.
  const ids=new Set<string>(),duplicates=new Set<string>()
  for(const c of input){if(ids.has(c.id))duplicates.add(c.id);ids.add(c.id)}
  let winner:ContextDecision|undefined
  for(const c of input) {
    if(!c.id||duplicates.has(c.id)||c.scope!==ctx.scope||ctx.dismissed.has(c.id)||
        !Object.prototype.hasOwnProperty.call(order,c.reason)||
        !['silent','suggest','confirm'].includes(c.presence)||
        !['read','mutation'].includes(c.action)||
        !Number.isFinite(c.relevance)||!Number.isFinite(c.validUntil)||ctx.now>=c.validUntil||
        !Number.isSafeInteger(c.evidenceRevision)||c.evidenceRevision<1||
        (c.requiresPermission&&!ctx.permissions.has(c.requiresPermission))||
        (c.action==='mutation'&&c.presence!=='confirm'))continue
    const evidence=ctx.evidence.get(c.evidenceId)
    if(!evidence||evidence.revoked||evidence.revision!==c.evidenceRevision)continue
    if(!winner||order[c.reason]<order[winner.reason]||
       order[c.reason]===order[winner.reason]&&(c.relevance>winner.relevance||
       c.relevance===winner.relevance&&compare(c.id,winner.id)<0))winner=c
  }
  return winner
}
export type FactAudience='public'|'team'
export type FactState='confirmed'|'undecided'|'revoked'
export type InstitutionalFact=Readonly<{
  id:string; scope:string; revision:number; audience:FactAudience;
  state:FactState; startsAt:number; endsAt:number; sourceId:string; value?:string;
}>
export type FactResult={state:'unknown'|'undecided'|'confirmed'; value?:string; revision?:number}
export function resolveInstitutionalFact(
  input:readonly InstitutionalFact[],
  context:{id:string;scope:string;audience:FactAudience;now:number}
):FactResult {
  // Newest revision wins *before* evaluating visibility/expiry; never revive
  // a revoked, expired, internal or conflicting earlier publication.
  if(!Number.isFinite(context.now))return {state:'unknown'}
  const rows=input.filter(f=>f.id===context.id&&f.scope===context.scope&&Number.isSafeInteger(f.revision)&&f.revision>0)
  if(!rows.length)return {state:'unknown'}
  const rev=rows.reduce((m,f)=>Math.max(m,f.revision),0)
  const current=rows.filter(f=>f.revision===rev)
  const f=current[0]
  const signature=(v:InstitutionalFact)=>JSON.stringify([v.audience,v.state,v.startsAt,v.endsAt,v.sourceId,v.value??null])
  if(current.some(v=>signature(v)!==signature(f))||!f.sourceId||
    !Number.isFinite(f.startsAt)||!Number.isFinite(f.endsAt)||f.startsAt>=f.endsAt||
    context.now<f.startsAt||context.now>=f.endsAt||
    !['public','team'].includes(f.audience)||
    (context.audience==='public'&&f.audience!=='public')||
    !['confirmed','undecided','revoked'].includes(f.state)||f.state==='revoked')return {state:'unknown'}
  if(f.state==='undecided')return {state:'undecided',revision:rev}
  if(typeof f.value!=='string'||!f.value.trim())return {state:'unknown'}
  return {state:'confirmed',value:f.value,revision:rev}
}
export type VoiceVariant=Readonly<{
  id:string; eventKind:string; channel:string; version:number; severity:'normal'|'critical';
  approved:boolean; tone:'direct'|'warm'; requiredFacts:readonly string[];
}>
export type VoiceReceipt=Readonly<{eventId:string;variantId:string;version:number;channel:string}>
export function chooseVoiceVariant(
  variants:readonly VoiceVariant[],
  input:{eventId:string;eventKind:string;channel:string;severity:'normal'|'critical';facts:ReadonlySet<string>;
    recentIds:readonly string[];previous?:VoiceReceipt}
):VoiceReceipt|undefined {
  if(!input.eventId)return
  const eligible=variants.filter(v=>v.approved&&v.eventKind===input.eventKind&&v.channel===input.channel&&
    v.severity===input.severity&&(input.severity!=='critical'||v.tone==='direct')&&
    Number.isSafeInteger(v.version)&&v.version>0&&v.requiredFacts.every(f=>input.facts.has(f)))
  if(input.previous){
    const p=input.previous
    if(p.eventId!==input.eventId||p.channel!==input.channel||
       !eligible.some(v=>v.id===p.variantId&&v.version===p.version))return
    return p // persisted receipt preserves re-send; never re-roll a retired template.
  }
  const recent=new Set(input.recentIds.slice(-3))
  const fresh=eligible.filter(v=>!recent.has(v.id))
  const pool=(fresh.length?fresh:eligible).slice().sort((a,b)=>compare(a.id,b.id)||b.version-a.version)
  if(!pool.length)return
  // FNV-1a consistent across devices. Receipt must be persisted by producer.
  let hash=2166136261
  for(const c of input.eventId+'|'+input.channel){hash=Math.imul(hash^c.charCodeAt(0),16777619)}
  const v=pool[(hash>>>0)%pool.length]
  return {eventId:input.eventId,variantId:v.id,version:v.version,channel:input.channel}
}
