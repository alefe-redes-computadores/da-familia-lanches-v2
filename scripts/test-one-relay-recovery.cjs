'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), ts=require('typescript'), path=require('node:path'),crypto=require('node:crypto');
const fixture=require('./fixtures/one-order-roundtrip-v1.json').forward;
let data, projectionFails=false, response, requests=0;
const ref={get:async()=>snapshot(),id:fixture.event_id};
const snapshot=()=>({exists:true,data:()=>structuredClone(data)});
const adminDb={collection:()=>({doc:()=>ref}),runTransaction:async fn=>fn({get:async()=>snapshot(),update:(r,value)=>{data={...data,...value}}})};
const config={enabled:true,targetUrl:'https://fixture.invalid',signingSecret:'fixture-only-secret',workerId:'same-worker',maxAttempts:3,lockTimeoutMs:30000,requestTimeoutMs:1000};
const mocks={'server-only':{},'node:crypto':crypto,'./admin':{adminDb},'firebase/firestore':{doc:()=>{throw Error('client writes forbidden in relay lab')}},'@/lib/firebase':{db:{}},'./config':{getRelayConfig:()=>config,assertRelayRuntimeReady:c=>c},
 './messagingProjection':{ensureCommercialMessagingIntent:async()=>{if(projectionFails)throw Error('fixture message unavailable');return {}}},
 './messagingFastLane':{drainMessagingIntentFastLane:async()=>({attempted:false})},
 '@/lib/analytics/server/projector':{projectOrderEvent:async()=>{}},'next/server':{after:()=>{}}};
const cache=new Map();
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;
 const m={exports:{}};cache.set(file,m);
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',code)(name=>{if(name in mocks)return mocks[name];if(name.startsWith('.'))return load(path.resolve(path.dirname(file),name)+'.ts');throw Error('Unexpected module '+name)},m,m.exports);return m.exports;}
const base='src/lib/integration/server/';
const out=load(base+'outboxRepository.ts'),relay=load(base+'relay.ts');
global.fetch=async (url,opts)=>{requests++;assert.equal(new URL(url).pathname,'/api/integration/events');assert.deepEqual(JSON.parse(opts.body),fixture);assert.equal(opts.headers['x-dfl-signature'],'sha256='+crypto.createHmac('sha256',config.signingSecret).update(opts.headers['x-dfl-timestamp']+'.'+opts.body).digest('hex'));if(response instanceof Error)throw response;return response()};
const valid=(id=fixture.event_id)=>()=>new Response(JSON.stringify({ok:true,accepted:true,already_processed:false}),{status:201,headers:{'content-type':'application/json','x-dfl-event-id':id}});
const reset=()=>{data={...fixture,status:'pending',attempts:0,created_at:fixture.occurred_at,updated_at:fixture.occurred_at};projectionFails=false;requests=0};
(async()=>{
 for(const bad of [()=>new Response('<html>proxy</html>',{status:200}),()=>new Response(null,{status:204}),()=>new Response('{}',{status:200}),valid('wrong-id'),()=>new Response(JSON.stringify({ok:false,accepted:false}),{status:200}),new Error('fixture unavailable')]){
  reset();response=bad;assert.equal((await relay.drainIntegrationOutboxEvent(fixture.event_id)).sent,0);assert.equal(data.status,'failed');assert.equal(data.transport_acknowledged_at,undefined);
 }
 reset();response=valid();projectionFails=true;assert.equal((await relay.drainIntegrationOutboxEvent(fixture.event_id)).sent,0);assert.equal(data.status,'failed');assert.ok(data.transport_acknowledged_at);assert.equal(requests,1);
 projectionFails=false;data.next_attempt_at=new Date(0).toISOString();assert.equal((await relay.drainIntegrationOutboxEvent(fixture.event_id)).sent,1);assert.equal(data.status,'sent');assert.equal(requests,1,'no POST after durable ACK');
 reset();const first=await out.claimOutboxEvent(fixture.event_id,config);data.locked_at=new Date(0).toISOString();const second=await out.claimOutboxEvent(fixture.event_id,config);assert.equal(second.record.attempts,2);assert.equal(await out.markOutboxTransportAcknowledged(first,config.workerId,200,new Date().toISOString()),false);assert.equal(await out.markOutboxSent(first,config.workerId),false);await out.markOutboxFailed(first,config.workerId,'old',config.maxAttempts);assert.equal(data.status,'processing');
 data.attempts=config.maxAttempts;assert.equal(await out.claimOutboxEvent(fixture.event_id,config),null);assert.equal(data.status,'processing','active final attempt not revoked');data.locked_at=new Date(0).toISOString();assert.equal(await out.claimOutboxEvent(fixture.event_id,config),null);assert.equal(data.status,'dead_letter');
 console.log('ONE Site real relay: 6 bad ACK/outage scenarios, signed POST, durable ACK retry and lease renewal PASS (HTTP/Firestore doubles)');
})().catch(e=>{console.error(e);process.exitCode=1});
