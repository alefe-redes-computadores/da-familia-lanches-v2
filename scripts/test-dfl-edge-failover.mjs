import assert from 'node:assert/strict';
import {isPublicNavigation,handle,nextHealth,monitor,canary} from '../contingency/cloudflare-failover/worker.mjs';
const main='https://dafamilialanches.com.br', alternate='https://contingencia.dafamilialanches.com.br/';
const t=1796650000000;
const nav=(path='/',options={})=>new Request(main+path,{headers:{Accept:'text/html','Sec-Fetch-Mode':'navigate','Sec-Fetch-Dest':'document',...options.headers},...Object.fromEntries(Object.entries(options).filter(([k])=>k!=='headers'))});
const html=()=>new Response('healthy',{headers:{'content-type':'text/html','set-cookie':'session=opaque; Secure'}});
const state=(reason='catalog',checkedAt=t)=>({version:1,status:'down',reason,checkedAt,successes:0,failures:2});
const kv=(s)=>({get:async()=>s,put:async()=>{}});
const active={DFL_MODE:'active'};
for(const path of ['/','/?utm_source=google','/lanches','/lanches/uai','/bebidas/fanta-1l','/promocoes/combo-5-uai'])assert.equal(isPublicNavigation(nav(path)),true,path);
for(const path of ['/admin','/admin/orders','/api/public/catalog','/api/customer/push','/_next/static/abc.js','/rastrear/abc','/tracking/secret','/meus-pedidos','/checkout','/cart','/sitemap.xml','/robots.txt','/.well-known/acme-challenge/abc','/?token=private','/?_rsc=abc','/lanches/../checkout','/lanches/%2fsecret'])assert.equal(isPublicNavigation(nav(path)),false,path);
for(const h of [{Cookie:'session=opaque'},{Authorization:'Bearer fixture'},{Accept:'application/json'},{RSC:'1'},{'Next-Router-Prefetch':'1'},{'Sec-Purpose':'prefetch'},{Range:'bytes=0-3'},{'Sec-Fetch-Mode':'cors'},{'Sec-Fetch-Dest':'empty'}])assert.equal(isPublicNavigation(nav('/',{headers:h})),false,JSON.stringify(h));
for(const method of ['POST','PUT','DELETE','HEAD','OPTIONS','PATCH'])assert.equal(isPublicNavigation(nav('/',{method})),false,method);
let origin=html();assert.equal(await handle(nav(),active,async()=>origin,t),origin);
for(const status of [402,500,502,503,504,520,521,522,523,524,525,526,527]){const r=await handle(nav('/?utm_source=google'),active,async()=>new Response('down',{status}),t);assert.equal(r.status,302);assert.equal(r.headers.get('location'),alternate);assert.match(r.headers.get('cache-control'),/no-store/);assert.equal(r.headers.get('referrer-policy'),'no-referrer');}
for(const status of [301,302,307,308,400,401,403,404,409,422,429]){const origin=new Response('preserve',{status,headers:{Location:'https://example.invalid/','set-cookie':'fixture=1'}});assert.equal(await handle(nav(),active,async()=>origin,t),origin);}
assert.equal((await handle(nav(),active,async()=>{throw Error('network')},t)).headers.get('location'),alternate);
for(const req of [nav('/api/orders',{method:'POST',body:'{"order":"test"}'}),nav('/checkout'),nav('/tracking/private'),nav('/admin'),nav('/',{headers:{Cookie:'session=opaque'}}),nav('/?token=secret')]){
 let calls=0;const origin=new Response('original',{status:503});const r=await handle(req,active,async(input,opts)=>{calls++;assert.equal(input,req);assert.equal(opts.redirect,'manual');return origin;},t);assert.equal(r,origin);assert.equal(calls,1);
}
const passthrough=new Response('original',{status:503});
assert.equal(await handle(nav(),{DFL_MODE:'observe'},async()=>passthrough,t),passthrough);
assert.equal(await handle(nav(),{},async()=>passthrough,t),passthrough);
assert.equal((await handle(new Request(alternate),active,async()=>{throw Error('recursive')},t)).status,404);
assert.equal((await handle(nav(),{...active,DFL_HEALTH:kv(state())},async()=>html(),t)).status,302);
assert.equal((await handle(nav(),{...active,DFL_HEALTH:kv(state('origin'))},async()=>html(),t)).status,200);
assert.equal((await handle(nav(),{...active,DFL_HEALTH:kv(state('catalog',t-17*60000))},async()=>html(),t)).status,200);
assert.equal((await handle(nav(),{...active,DFL_HEALTH:{get:async()=>{throw Error('quota')}}},async()=>html(),t)).status,200);
let s=nextHealth(null,'catalog',t);assert.equal(s.status,'unknown');s=nextHealth(s,'catalog',t+300000);assert.equal(s.status,'down');
s=nextHealth(s,'up',t+600000);assert.equal(s.status,'down');s=nextHealth(s,'up',t+900000);assert.equal(s.status,'up');assert.equal(s.reason,'none');
s=nextHealth(state(),'unknown',t+300000);assert.equal(s.status,'unknown');
s=nextHealth(state('catalog',t-17*60000),'catalog',t);assert.equal(s.status,'unknown');
let stored=null, writes=0;const env={DFL_HEALTH:{get:async()=>stored,put:async(key,value,opts)=>{assert.equal(key,'dfl-public-health-v1');assert.equal(opts.expirationTtl,3600);stored=JSON.parse(value);writes++;}}};
let down=true;const requests=[];const transport=async (url,opts)=>{requests.push(url);assert.equal(opts.redirect,'manual');assert.equal(opts.method,'GET');return new URL(url).pathname.startsWith('/api/public/catalog')?down?new Response('down',{status:503}):Response.json({products:[],addons:[],categories:[],generatedAt:new Date(t).toISOString()}):html();};
await monitor(env,transport,t);assert.equal(stored.status,'unknown');await monitor(env,transport,t+300000);assert.equal(stored.status,'down');assert.equal(stored.reason,'catalog');
down=false;await monitor(env,transport,t+600000);assert.equal(stored.status,'down');await monitor(env,transport,t+900000);assert.equal(stored.status,'up');assert.equal(writes,4);
await monitor(env,transport,t+900001);assert.equal(writes,4);
assert(requests.every(url=>url==='https://dafamilialanches.vercel.app/'||/^https:\/\/dafamilialanches\.vercel\.app\/api\/public\/catalog\?monitor=\d+$/.test(url)));
// Cada consulta do cardápio tem endereço próprio: nunca é respondida por uma cópia guardada na borda.
const probes=requests.filter(url=>url.includes('?monitor='));assert(probes.length>0&&new Set(probes).size===probes.length);
assert.equal((await monitor({},transport,t)).status,'unconfigured');
const unauthorized=async(url)=>new URL(url).pathname.startsWith('/api/public/catalog')?new Response('protected',{status:403}):html();
await monitor(env,unauthorized,t+1200000);assert.equal(stored.status,'unknown');
assert.equal((await handle(nav(),{...active,DFL_HEALTH:kv(stored)},async()=>html(),t+1200000)).status,200);
console.log('DFL_FAILOVER_POLICY_PASS: public navigation, origin errors, no replay, no private redirects, 2-step recovery, stale/unknown safe, observe mode');

const host='dfl-edge-failover.fixture.workers.dev', ce={DFL_CANARY_HOST:host,DFL_MODE:'observe'};
assert.equal((await canary(new Request('https://'+host+'/__dfl-test/healthy'),ce)).status,200);
assert.equal((await canary(new Request('https://'+host+'/__dfl-test/outage'),ce)).headers.get('location'),alternate);
assert.equal((await canary(new Request('https://'+host+'/__dfl-test/recovery'),ce)).status,200);
assert.equal(await canary(new Request(main+'/__dfl-test/outage'),ce),null);
assert.equal(await canary(new Request('https://'+host+'/__dfl-test/outage?x=1'),ce),null);
assert.equal(await canary(new Request('https://'+host+'/__dfl-test/outage',{method:'POST'}),ce),null);
assert.equal(await canary(new Request('https://'+host+'/__dfl-test/outage'),{}),null);
assert.equal((await canary(new Request('https://'+host+'/__dfl-test/origin'),ce,transport)).status,200);
console.log('DFL_FAILOVER_CANARY_ISOLATION_PASS');
