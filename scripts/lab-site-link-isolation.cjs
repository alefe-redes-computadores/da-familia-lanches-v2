// Isolamento do link de acompanhamento (código real do Entregas, Firestore em memória, sem rede).
// Uso: node scripts/lab-site-link-isolation.cjs <pasta do código do Entregas>
const fs=require('fs'),path=require('path'),assert=require('assert'),ts=require('typescript'),crypto=require('crypto');
const root=path.resolve(process.argv[2]||'.'),cache={};
const docs=new Map();
const ref=(c,id)=>({id,path:`${c}/${id}`,get:async()=>snap(ref(c,id))});
const snap=r=>({id:r.id,exists:docs.has(r.path),data:()=>docs.has(r.path)?{...docs.get(r.path)}:undefined});
const adminDb={collection:c=>({doc:id=>ref(c,id),where:()=>({limit:()=>({get:async()=>({size:0,docs:[]})})})}),
  runTransaction:async fn=>fn({get:async r=>snap(r),set:(r,v)=>docs.set(r.path,v),
    create:(r,v)=>{assert(!docs.has(r.path));docs.set(r.path,v);},update:(r,v)=>docs.set(r.path,{...docs.get(r.path),...v})})};
function load(file){if(cache[file])return cache[file].exports;const m={exports:{}};cache[file]=m;
  const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;
  new Function('require','module','exports',out)(id=>{if(id==='server-only')return {};if(id==='@/lib/integration/server/admin')return {adminDb};
    const base=id.startsWith('@/')?path.join(root,id.slice(2)):id.startsWith('.')?path.join(path.dirname(file),id):null;
    if(!base)return require(id);return load(fs.existsSync(base+'.ts')?base+'.ts':path.join(base,'index.ts'));},m,m.exports);return m.exports;}
const core=load(path.join(root,'lib/tracking/gate1/core.ts'));
const storage=load(path.join(root,'lib/tracking/gate1/storage.ts'));
(async()=>{
  const c={tenant:'t',eligible_origins:['manual','dfl_site'],link_policy:'reusable_v1'};
  const input={tenant:'t',actorUid:'o',ttlMinutes:90,c};
  const H=3600_000,iso=ms=>new Date(ms).toISOString(),clock=()=>Date.now();
  docs.set('deliveries/iso1',{origin:'loja',source_system:'dfl_site',external_order_id:'PEDIDO-A',completed:false,tenant_id:'t',order_id:'A'});
  docs.set('deliveries/iso2',{origin:'loja',source_system:'dfl_site',external_order_id:'PEDIDO-B',completed:false,tenant_id:'t',order_id:'B'});
  const a1=await storage.issueGrant({...input,deliveryId:'iso1',idempotencyKey:'a'.repeat(16),reusable:true});
  const b1=await storage.issueGrant({...input,deliveryId:'iso2',idempotencyKey:'b'.repeat(16),reusable:true});
  assert.strictEqual(a1.state,'issued');assert.strictEqual(b1.state,'issued');assert.notStrictEqual(a1.token,b1.token);
  assert.strictEqual(await storage.exchangeToken('outra-loja',a1.token),null,'token não abre em outra loja');
  const sa=await storage.exchangeToken('t',a1.token);
  assert.strictEqual(await storage.querySession('outra-loja',sa.session_token,c),null,'sessão não vale em outra loja');
  assert.strictEqual(await storage.redeliveryScopeOrderId('outra-loja',sa.session_token),null);
  docs.set('deliveries/iso1',{...docs.get('deliveries/iso1'),route_id:'r1',return_to_store:{attempt_id:'x',route_id:'r1',at:iso(clock())}});
  assert.strictEqual(await storage.redeliveryScopeOrderId('t',sa.session_token),'PEDIDO-A','sessão enxerga só o próprio pedido');
  await storage.revokeGrant({tenant:'t',grantId:b1.grant_id,actorUid:'o',reason:'admin_action',idempotencyKey:'c'.repeat(16)});
  assert.strictEqual(await storage.redeliveryScopeOrderId('t',sa.session_token),'PEDIDO-A','revogar outro pedido não afeta este');
  assert.strictEqual((await storage.revokeGrant({tenant:'outra-loja',grantId:a1.grant_id,actorUid:'o',reason:'admin_action',idempotencyKey:'d'.repeat(16)})).state==='revoked',false,'outra loja não revoga');
  assert.strictEqual(await storage.redeliveryScopeOrderId('t',sa.session_token),'PEDIDO-A');
  console.log('OK isolamento do link: outra loja e outro pedido não abrem, não enxergam e não revogam');
})().catch(e=>{console.error(e);process.exit(1);});
