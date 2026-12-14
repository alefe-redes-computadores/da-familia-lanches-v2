'use strict';
const a=require('node:assert/strict'), fs=require('node:fs'), ts=require('typescript'), {createHash}=require('node:crypto');
const rows=new Map();
const ref=(path)=>({path});
const db={collection:name=>({doc:id=>ref(name+'/'+id)}),runTransaction:async fn=>{
 const writes=[];let writing=false;
 const result=await fn({get:async r=>{a(!writing,'read after write');return {exists:rows.has(r.path),data:()=>rows.get(r.path)};},
 set:(r,d,o)=>{writing=true;writes.push([r.path,structuredClone(d),o?.merge]);}});
 for(const [p,d,m] of writes)rows.set(p,m?{...rows.get(p),...d}:d);
 return result;
}};
const out=ts.transpileModule(fs.readFileSync('src/lib/analytics/server/projector.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
a.equal(out.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
const mod={exports:{}};
new Function('require','module','exports',out.outputText)(n=>n==='server-only'?{}:n==='firebase-admin/firestore'?{Timestamp:class {},FieldPath:{}}:n==='@/lib/integration/server/admin'?{adminDb:db}:require(n),mod,mod.exports);
const project=mod.exports.projectEntregasNativeDeliveryEvent;
const id='fixture-native',state='analytics_order_state_v2/'+encodeURIComponent('dfl_entregas:delivery:'+id);
const rev=n=>'001765000000.'+String(n).padStart(9,'0');
const at='2026-08-14T15:00:00.000Z';
function event(n,value,completed=true){
 const revision=rev(n),type=completed?'delivery.completed':'delivery.created';
 const h=createHash('sha256').update(JSON.stringify({deliveryId:id,revision})).digest('hex').slice(0,24);
 return {entity_id:id,event_type:type,event_id:'evt-v1__'+type+'__'+id+'__analytics-v3-'+h,occurred_at:at,payload:{analyticsNativeDelivery:true,analyticsSourceRevision:revision,completed,completedAt:completed?at:null,createdAt:at,updatedAt:at,customerCharge:value,value,paymentMethod:'pix',origin:'manual',fulfillmentMode:'delivery'}};
}
const snapshot=()=>JSON.stringify([...rows]);
(async()=>{
 const first=event(1,41.99),newer=event(2,50),reopened=event(3,50,false);
 const result=await project(first);a.equal(result.analytics_ack,true);a.equal(result.analytics_source_revision,rev(1));
 a.equal(rows.get(state).contribution.revenue,41.99);
 const initial=snapshot();a.equal((await project(first)).analytics_ack,true);a.equal(snapshot(),initial);
 await project(newer);a.equal(rows.get(state).contribution.revenue,50);
 const updated=snapshot();
 await a.rejects(project(first),/ANALYTICS_STALE_REVISION/);a.equal(snapshot(),updated);
 await a.rejects(project(event(2,51)),/ANALYTICS_REVISION_CONFLICT/);a.equal(snapshot(),updated);
 const legacy={...first,event_id:'legacy',payload:{...first.payload}};delete legacy.payload.analyticsSourceRevision;
 await a.rejects(project(legacy),/ANALYTICS_SOURCE_REVISION_REQUIRED/);a.equal(snapshot(),updated);
 await a.rejects(project({...event(3,50),event_id:'wrong'}),/ANALYTICS_INVALID_EVENT_ID/);
 await project(reopened);a.equal(rows.get(state).contribution.revenue,0);
 a.equal(rows.get(state).contribution.sales,0);
 const daily=[...rows].filter(([k])=>k.startsWith('analytics_daily_v2/'));a.equal(daily.length,1);a.equal(daily[0][1].revenue,0);
 const current=rows.get(state);delete current.sourceRevision;current.lastSourceEventId='legacy-open';
 const oldOpen={...reopened,event_id:'legacy-open',payload:{...reopened.payload}};delete oldOpen.payload.analyticsSourceRevision;
 const baseline=snapshot();a.equal((await project(oldOpen)).reason,'unchanged');a.equal(snapshot(),baseline);
 const recovery=event(4,42);a.equal((await project(recovery)).analytics_ack,true);a.equal(rows.get(state).sourceRevision,rev(4));a.equal(rows.get(state).contribution.revenue,42);
 console.log('ANALYTICS R1 SITE: transaction projector, legacy baseline, exact replay, conflict, stale revision and reopening PASS (synthetic DB)');
})().catch(e=>{console.error(e);process.exitCode=1});
