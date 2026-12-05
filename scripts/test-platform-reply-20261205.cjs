'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function load(path,imports={},globals={}){
 const out=ts.transpileModule(fs.readFileSync(path,'utf8'),{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 assert.equal(out.diagnostics.filter(x=>x.category===ts.DiagnosticCategory.Error).length,0,path);
 const m={exports:{}};new Function('require','module','exports',...Object.keys(globals),out.outputText)(k=>Object.hasOwn(imports,k)?imports[k]:require(k),m,m.exports,...Object.values(globals));return m.exports;
}
const scheduleLib=load('src/lib/storeSchedule.ts');
const {platformReplyPolicy,PLATFORM_REPLY_MESSAGE}=load('src/lib/platformReplyPolicy.ts',{'./storeSchedule':scheduleLib});
const schedule=structuredClone(scheduleLib.DEFAULT_STORE_SETTINGS.schedule);schedule.sat.close='02:00';
const now=Date.parse('2026-12-06T04:00:00Z');
const p=platformReplyPolicy({schedule,mode:'platforms_pickup_only'},10,now);assert.deepEqual(p,{enabled:true,delaySeconds:10,revision:10,shift:'2026-12-05',scheduleVerified:true});
for(const mode of ['auto','force_open','force_closed','test_open'])assert.equal(platformReplyPolicy({mode},10,now).enabled,false);
assert.equal(platformReplyPolicy({schedule,mode:'platforms_pickup_only',platformReplyEnabled:false},10,now).enabled,false);
for(const delay of [0,10,30])assert.equal(platformReplyPolicy({schedule,mode:'platforms_pickup_only',platformReplyDelaySeconds:delay},10,now).delaySeconds,delay);
assert.equal(platformReplyPolicy({schedule,mode:'platforms_pickup_only',platformReplyDelaySeconds:-1},10,now).delaySeconds,10);
assert.equal(platformReplyPolicy({mode:'platforms_pickup_only'},10,now).enabled,false);
for(const date of ['2026-12-05T20:59:59Z','2026-12-06T05:00:00Z','2026-12-07T22:00:00Z'])assert.equal(platformReplyPolicy({schedule,mode:'platforms_pickup_only'},10,Date.parse(date)).enabled,false,date);
assert.equal(platformReplyPolicy({schedule,mode:'platforms_pickup_only'},10,Date.parse('2026-12-05T21:00:00Z')).enabled,true);
assert.equal(platformReplyPolicy({schedule,mode:'platforms_pickup_only',exceptions:[{date:'2026-12-05',closed:true}]},10,Date.parse('2026-12-05T22:00:00Z')).enabled,false);
assert.equal(platformReplyPolicy({schedule,mode:'platforms_pickup_only',exceptions:[{date:'2026-12-07',closed:false,open:'18:00',close:'23:00'}]},10,Date.parse('2026-12-07T22:00:00Z')).enabled,true);
assert.ok(PLATFORM_REPLY_MESSAGE.includes("• Da Família Lanches\nhttps://oia.99app.com/dlp9/4K0zJq"));
assert.ok(PLATFORM_REPLY_MESSAGE.includes("• Da Família Lanches Premium\nhttps://oia.99app.com/dlp9/dR7KYG"));
console.log('PLATFORM_REPLY_SCHEDULE_PASS: opening/closing, overnight, disabled weekday, exceptions, absent agenda, exact corrected store URLs');
const edgePath='docs/integration/platform-reply-20261205/index.ts.txt',code=fs.readFileSync(edgePath,'utf8');
const x=load(edgePath,{'npm:@supabase/supabase-js@2.75.0':{createClient:()=>({})}},{Deno:{env:{get:()=>''},serve:()=>{}},EdgeRuntime:{waitUntil:()=>{throw Error('unexpected send')}}});
const jid='5534999999275@s.whatsapp.net',event={instance:'dfl-clientes',event:'messages.upsert',data:{key:{remoteJid:jid,id:'fake1',fromMe:false},messageTimestamp:now/1000,message:{conversation:'Oi'}}};
const parsed=x.parseEvent(event,now);assert.equal(parsed.phone,'5534999999275');
for(const bad of [{...event,instance:'dfl-financeiro'},{...event,event:'messages.set'},{...event,data:{...event.data,messageTimestamp:now/1000-121}},{...event,data:{...event.data,key:{...event.data.key,remoteJid:'123@g.us'}}},{...event,data:{...event.data,key:{...event.data.key,remoteJid:'123@lid'}}},{...event,data:{...event.data,message:{protocolMessage:{}}}}])assert.equal(x.parseEvent(bad,now),null);
const row={key:event.data.key,messageTimestamp:event.data.messageTimestamp};
assert.equal(x.historyAllows({messages:{records:[row]}},parsed),true);
assert.equal(x.historyAllows({messages:{records:[row,{key:{...row.key,id:'human',fromMe:true},messageTimestamp:now/1000+1}]}},parsed),false);
assert.equal(x.historyAllows({messages:{records:[{...row,key:{...row.key,id:'different'}}]}},parsed),false);
assert.equal(x.historyAllows({},parsed),false);
assert.equal(x.historyAllows({messages:{records:[{...row,key:{...row.key,remoteJid:'other'}}]}},parsed),false);
const h='https://hook.invalid',s='test-secret';
assert.equal(x.existingWebhookDecision({enabled:false,url:'',events:[]},h,s),'empty');
assert.equal(x.existingWebhookDecision({enabled:true,url:'https://finance.invalid',events:['MESSAGES_UPSERT']},h,s),'existing_webhook_preserved');
assert.equal(x.existingWebhookDecision({enabled:false,url:'https://other.invalid',events:[]},h,s),'existing_webhook_preserved');
assert.equal(x.existingWebhookDecision({enabled:true,url:h,webhookByEvents:false,webhookBase64:false,events:['MESSAGES_UPSERT','SEND_MESSAGE'],headers:{'x-dfl-platform-hook':s}},h,s),'ready');
assert.equal(x.existingWebhookDecision({enabled:true,url:h,events:['MESSAGES_UPSERT','SEND_MESSAGE']},h,s),'existing_webhook_preserved');
assert.ok(code.includes('linkPreview:false')&&code.includes('reserved.error?.code==="23505"'));
assert.ok(code.includes('last.revision!==p.revision')&&code.includes('mark(contact,p.shift,"pending","claimed")'));
assert.ok(!code.includes('EVOLUTION_API_URL")||')&&!code.includes('whatsapp-webhook'));
const quoted=code.match(/const MESSAGE=("(?:[^"\\]|\\.)*");/);assert.equal(JSON.parse(quoted[1]),PLATFORM_REPLY_MESSAGE);
assert.equal((PLATFORM_REPLY_MESSAGE.match(/https:\/\//g)||[]).length,4);
const sql=fs.readFileSync('docs/integration/platform-reply-20261205/schema.sql','utf8');
assert.match(sql,/primary key\(contact_hash,shift\)/);assert.match(sql,/enable row level security/);assert.match(sql,/revoke all .* from public,anon,authenticated/);
const route=fs.readFileSync('src/app/api/integration/platform-reply-policy/route.ts','utf8');assert.ok(route.indexOf('safeSecretEquals(req.headers')<route.indexOf('adminDb.doc("settings/loja")'));
console.log('PLATFORM_REPLY_POLICY_PASS: shift, mode, 3 delays, stale/foreign/group/LID, outgoing history, no replacement of existing webhook, exact links, atomic fence, RLS, auth.');

(async()=>{
 const fakeToken='test-token-not-a-production-secret-123456';
 const config={DFL_MESSAGING_WORKER_TOKEN:fakeToken,DFL_EVOLUTION_INSTANCE:'dfl-clientes',DFL_EVOLUTION_API_URL:'https://provider.invalid',DFL_EVOLUTION_API_KEY:'synthetic-key'};
 const rows=new Map(),tasks=[],timers=[],calls=[];
 let mode=true,rev=1,replyDelay=10,human=false,uncertain=false,historyInvalid=false,webhook=null;
 let sendCount=0;
 const serverNow=Date.now();
 const at=Math.floor(serverNow/1000);
 const incoming=(phone,id='fake-message',fromMe=false)=>({instance:'dfl-clientes',event:fromMe?'send.message':'messages.upsert',data:{key:{remoteJid:phone+'@s.whatsapp.net',fromMe,id},messageTimestamp:at,message:{conversation:'synthetic'}}});
 const db={from(name){assert.equal(name,'dfl_platform_reply_v1');let action='',value,filters=[],select=false;const chain={
  insert(v){action='insert';value=v;return chain;},update(v){action='update';value=v;return chain;},select(){select=true;return chain;},limit(){return chain;},
  eq(k,v){filters.push(x=>x[k]===v);return chain;},in(k,v){filters.push(x=>v.includes(x[k]));return chain;},lte(k,v){filters.push(x=>x[k]<=v);return chain;},
  then(resolve,reject){return Promise.resolve().then(()=>{
   if(action==='insert'){const key=value.contact_hash+':'+value.shift;if(rows.has(key))return {error:{code:'23505'}};rows.set(key,{...value});return {data:[{state:value.state}]};}
   if(action==='update'){const matched=[];for(const [key,r] of rows){if(filters.every(fn=>fn(r))){rows.set(key,{...r,...value});matched.push({state:value.state});}}return {data:select?matched:null};}
   return {data:[],error:null};
  }).then(resolve,reject);}
 };return chain;}};
 const eventByPhone=new Map();
 const fakeFetch=async(url,opts={})=>{
   const u=new URL(url);
   if(u.hostname==='dafamilialanches.vercel.app'){assert.equal(opts.headers['x-dfl-messaging-worker-token'],fakeToken);return Response.json({ok:true,enabled:mode,scheduleVerified:true,delaySeconds:replyDelay,revision:rev,shift:'2026-12-05'});}
   assert.equal(u.hostname,'provider.invalid');assert.equal(opts.headers.apikey,'synthetic-key');calls.push(u.pathname);
   if(u.pathname==='/webhook/find/dfl-clientes')return Response.json(webhook);
   if(u.pathname==='/webhook/set/dfl-clientes'){webhook=JSON.parse(opts.body).webhook;return Response.json({ok:true});}
   if(u.pathname==='/chat/findMessages/dfl-clientes'){
    if(historyInvalid)return Response.json({});
    const key=JSON.parse(opts.body).where.key.remoteJid;
    const e=eventByPhone.get(key);assert.ok(e);
    const rec=[{key:e.data.key,messageTimestamp:at}];
    if(human)rec.unshift({key:{...e.data.key,id:'human-reply',fromMe:true},messageTimestamp:at+1});
    return Response.json({messages:{records:rec}});
   }
   if(u.pathname==='/message/sendText/dfl-clientes'){sendCount++;const b=JSON.parse(opts.body);assert.equal(b.linkPreview,false);assert.equal(b.text,PLATFORM_REPLY_MESSAGE);if(uncertain)throw Error('synthetic transport loss');return Response.json({key:{id:'provider-ack',fromMe:true}});}
   throw Error('unexpected '+u.pathname);
 };
 const {handler}=load(edgePath,{'npm:@supabase/supabase-js@2.75.0':{createClient:()=>db}},{Deno:{env:{get:k=>config[k]||''},serve:()=>{}},EdgeRuntime:{waitUntil:p=>tasks.push(p)},fetch:fakeFetch,setTimeout:(fn,ms)=>{timers.push({fn,ms});return 0;}});
 const secret=require('node:crypto').createHmac('sha256',fakeToken).update('dfl-platforms-autoreply-webhook-v1').digest('hex');
 const request=(body,internal=false,valid=true)=>handler(new Request('https://local.invalid',{method:'POST',headers:valid?(internal?{'x-dfl-messaging-worker-token':fakeToken}:{'x-dfl-platform-hook':secret}):{},body:JSON.stringify(body)}));
 const post=async(phone,id='test',fromMe=false)=>{const e=incoming(phone,id,fromMe);if(!fromMe&&!eventByPhone.has(e.data.key.remoteJid))eventByPhone.set(e.data.key.remoteJid,e);return (await request(e)).json();};
 const drain=async()=>{const timer=timers.shift(),task=tasks.shift();assert.ok(timer&&task);assert.equal(timer.ms,replyDelay*1000);timer.fn();await task;};
 assert.equal((await request({action:'setup'},true,false)).status,401);
 assert.equal((await (await request({action:'setup'},true)).json()).code,'ready');
 const sets=calls.filter(x=>x.includes('/webhook/set')).length;
 assert.equal((await (await request({action:'setup'},true)).json()).code,'ready');
 assert.equal(calls.filter(x=>x.includes('/webhook/set')).length,sets);
 webhook={enabled:true,url:'https://other.invalid',events:['MESSAGES_UPSERT']};
 assert.equal((await (await request({action:'setup'},true)).json()).code,'existing_webhook_preserved');assert.equal(calls.filter(x=>x.includes('/webhook/set')).length,sets);
 assert.equal((await post('5534999999001','a')).code,'accepted');assert.equal((await post('5534999999001','b')).code,'duplicate');await drain();assert.equal(sendCount,1);
 assert.equal((await post('5534999999002','c')).code,'accepted');await post('5534999999002','reply',true);await drain();assert.equal(sendCount,1);
 assert.equal((await post('5534999999003','d')).code,'accepted');human=true;await drain();human=false;assert.equal(sendCount,1);
 assert.equal((await post('5534999999004','e')).code,'accepted');mode=false;await drain();assert.equal(sendCount,1);assert.equal((await post('5534999999005','f')).code,'mode_off');mode=true;
 assert.equal((await post('5534999999006','g')).code,'accepted');rev++;await drain();assert.equal(sendCount,1);
 assert.equal((await post('5534999999007','h')).code,'accepted');historyInvalid=true;await drain();historyInvalid=false;assert.equal(sendCount,1);
 assert.equal((await post('5534999999008','i')).code,'accepted');uncertain=true;await drain();uncertain=false;assert.equal(sendCount,2);assert.equal((await post('5534999999008','j')).code,'duplicate');assert.equal(sendCount,2);
 assert.equal((await post('5534999999009','k',true)).code,'outgoing_ignored');assert.equal(tasks.length,0);
 assert.ok([...rows.values()].every(r=>!Object.hasOwn(r,'phone')&&!Object.hasOwn(r,'message')));
 assert.ok([...rows.values()].some(r=>r.state==='sent'));assert.ok([...rows.values()].some(r=>r.state==='uncertain'));
 console.log('PLATFORM_REPLY_HANDLER_PASS: authenticated setup/no replacement, 10s wait, duplicate contact, human event/history, mode/revision change, unknown history, uncertain no-retry, no stored phone/text.');
})().catch(e=>{console.error(e);process.exitCode=1;});
