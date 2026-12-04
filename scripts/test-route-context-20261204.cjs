#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const patch=require('../docs/integration/route-context-20261204/worker-v80-render-patch.json');
const source=fs.readFileSync('src/lib/integration/departureRouteContext.ts','utf8');
const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
assert.equal(output.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
const mod={exports:{}};new Function('exports','module',output.outputText)(mod.exports,mod);
const context=mod.exports.departureRouteContext;
const render=new Function('template','payload','heading','nameLead','addressLines','switch(template){'+patch.patched+'default:throw Error("unexpected");}');
const run=(template,payload)=>render(template,payload,'PEDIDO','Cliente, ',()=>[]);
function departure(n,template='delivery.started'){
 const data={source_event_type:'delivery.out_for_delivery',planned_stop:n,total_stops:5,stops_ahead:n-1,is_next_stop:n===1};
 return run(template,{...data,...context(data)});
}
assert.match(departure(1,'delivery.next_stop'),/primeira parada prevista/);
assert.match(departure(2),/segunda parada prevista.*uma parada antes/);
assert.match(departure(3),/terceira parada prevista.*2 paradas antes/);
assert.match(run('delivery.started',{first_stop:false,planned_stop:3,pending_stop_rank:3,stops_ahead:2,total_stops:5}),/terceira parada prevista/);
assert.match(run('delivery.next_stop',{source_event_type:'delivery.next_stop',previous_stop_completed:true}),/finalizou a parada anterior/);
assert.doesNotMatch(run('delivery.started',{stops_ahead:1,planned_stop:3,first_stop:false,pending_stop_rank:2,total_stops:5}),/parada prevista/);
assert.deepEqual(context({source_event_type:'delivery.out_for_delivery',planned_stop:1,total_stops:5,stops_ahead:0,is_next_stop:false}),{});
assert.deepEqual(context({source_event_type:'delivery.position_changed',planned_stop:2,total_stops:5,stops_ahead:1,is_next_stop:false}),{});
assert.doesNotMatch(run('delivery.started',{}),/primeira parada/);
assert.match(run('delivery.started',{stops_ahead:2}),/Avisaremos quando chegar a sua vez/);
const persistence=fs.readFileSync('src/lib/integration/server/reversePersistence.ts','utf8');
const projection=fs.readFileSync('src/lib/integration/server/messagingProjection.ts','utf8');
assert.ok(persistence.includes('planned_stop: event.payload.stopPosition ?? null')&&persistence.includes('total_stops: event.payload.totalStops ?? null'));
assert.ok(projection.includes('...departureRouteContext(data)'));
if(process.argv[2]) {
 const worker=fs.readFileSync(process.argv[2],'utf8');
 assert.equal(worker.split(patch.original).length,2,'exact deployed block must match uniquely');
 const next=worker.replace(patch.original,patch.patched);
 assert.equal(ts.createSourceFile('index.ts',next,ts.ScriptTarget.Latest,true).parseDiagnostics.length,0);
 if(process.argv[3])fs.writeFileSync(process.argv[3],next,{flag:'wx'});
}
console.log('Route context: site projection and real v80 render replacement, ordinal, fallback and next-stop OK');
