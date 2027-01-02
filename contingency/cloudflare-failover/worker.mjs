// DFL Edge Failover — public storefront only. No authentication or order writes.
// Route Worker: fetch(request) reaches the existing origin. Never fetch a private
// request at an alternate hostname; redirects have a fixed public destination.
const HOSTS = new Set(['dafamilialanches.com.br','www.dafamilialanches.com.br']);
const ORIGIN = 'https://dafamilialanches.vercel.app';
const ALTERNATE = 'https://contingencia.dafamilialanches.com.br/';
const KEY = 'dfl-public-health-v1';
const MAX_AGE = 16 * 60 * 1000;
const TIMEOUT = 8000;
const SECTIONS = /^(?:\/(?:ofertas-da-familia|promocoes|combos-tradicionais|combos-artesanais|lanches|lanches-artesanais|bebidas|hot-dogs)(?:\/[a-z0-9-]{1,120})?\/?|\/)$/;
const CAMPAIGN = /^(?:utm_(?:source|medium|campaign|term|content|id)|gclid|fbclid)$/;
const badStatus = status => status === 402 || (status >= 500 && status <= 599);
const headers = {'Cache-Control':'private, no-store, max-age=0','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'};
export function isPublicNavigation(request) {
  const url = new URL(request.url), h = request.headers;
  if (!HOSTS.has(url.hostname) || url.protocol!=='https:' || url.port || request.method!=='GET' || !SECTIONS.test(url.pathname)) return false;
  if (h.has('authorization') || h.has('cookie') || h.has('range') || h.has('rsc') || h.has('next-router-prefetch') || h.has('next-router-state-tree') || h.has('next-url') || h.has('x-nextjs-data') || h.has('x-http-method-override')) return false;
  if (/\bprefetch\b|\bprerender\b/i.test((h.get('purpose')||'')+' '+(h.get('sec-purpose')||''))) return false;
  const mode=h.get('sec-fetch-mode'), dest=h.get('sec-fetch-dest');
  if (mode && mode!=='navigate' || dest && dest!=='document') return false;
  if (!/(?:^|,)\s*text\/html(?:\s*[,;]|$)/i.test(h.get('accept')||'')) return false;
  if (url.search.length>1024 || [...url.searchParams.keys()].some(k=>!CAMPAIGN.test(k))) return false;
  return true;
}
function redirectFallback() {
  return new Response(null,{status:302,headers:{...headers,Location:ALTERNATE,'X-DFL-Failover':'active'}});
}
function failed() {return new Response('Serviço temporariamente indisponível.',{status:502,headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}});}
function validState(value,now=Date.now()) {
  return value && value.version===1 && ['up','down','unknown'].includes(value.status) &&
    Number.isSafeInteger(value.checkedAt) && value.checkedAt<=now+30000 && now-value.checkedAt<=MAX_AGE &&
    Number.isSafeInteger(value.successes) && value.successes>=0 && value.successes<=2 &&
    Number.isSafeInteger(value.failures) && value.failures>=0 && value.failures<=2 &&
    ['none','catalog','origin','unknown'].includes(value.reason);
}
async function readHealth(env,now=Date.now()) {
  try {const s=await env.DFL_HEALTH?.get(KEY,{type:'json',cacheTtl:30});return validState(s,now)?s:null;}
  catch{return null;}
}
export function nextHealth(previous,signal,now) {
  const old=validState(previous,now)?previous:null;
  if (!['up','catalog','origin','unknown'].includes(signal)) throw Error('INVALID_HEALTH_SIGNAL');
  if (signal==='unknown') return {version:1,status:'unknown',reason:'unknown',checkedAt:now,successes:0,failures:0};
  if (signal==='up') {
    const successes=Math.min(2,(old?.successes??0)+1);
    return {version:1,status:successes===2?'up':old?.status==='down'?'down':'unknown',reason:successes===2?'none':old?.status==='down'?old.reason:'unknown',checkedAt:now,successes,failures:0};
  }
  const failures=Math.min(2,(old?.reason===signal?old.failures:0)+1);
  return {version:1,status:failures===2?'down':'unknown',reason:signal,checkedAt:now,successes:0,failures};
}
function boundedSignal(parent,ms=TIMEOUT) {
  const c=new AbortController();const abort=()=>c.abort();
  if(parent?.aborted)c.abort();else parent?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,ms);
  return {signal:c.signal,close(){clearTimeout(timer);parent?.removeEventListener('abort',abort);}};
}
async function getOrigin(request,transport,timeout=false) {
  // Preserve incoming URL, headers, method, body and redirect response; no replay.
  // Cloudflare routes with same-host fetch go to the original application origin.
  if(!timeout)return transport(request,{redirect:'manual'});
  const t=boundedSignal(request.signal);
  try {return await transport(request,{redirect:'manual',signal:t.signal,cf:{cacheTtl:0,cacheEverything:false}});}
  finally {t.close();}
}
export async function handle(request,env={},transport=fetch,now=Date.now()) {
  const url=new URL(request.url);
  if (!HOSTS.has(url.hostname)) return new Response('Not found',{status:404,headers});
  if (!isPublicNavigation(request) || env.DFL_MODE!=='active') return getOrigin(request,transport,false);
  let response;
  try {response=await getOrigin(request,transport,true);}
  catch {return redirectFallback();}
  if (badStatus(response.status)) {
    try {await response.body?.cancel();} catch {}
    return redirectFallback();
  }
  // Never override 3xx, 4xx, throttling, access-denied or unexpected content types.
  if (response.status===200 && /\btext\/html\b/i.test(response.headers.get('content-type')||'')) {
    const health=await readHealth(env,now);
    // A direct successful HTML response overrides stale origin-down signals.
    // Only two confirmed catalogue failures may override a healthy HTML shell.
    if(health?.status==='down' && health.reason==='catalog'){
      try {await response.body?.cancel();} catch {}
      return redirectFallback();
    }
  }
  return response;
}
async function check(url,transport,kind) {
  const t=boundedSignal(null);
  let response;
  try {
    response=await transport(url,{method:'GET',redirect:'manual',signal:t.signal,headers:{Accept:kind==='home'?'text/html':'application/json','Cache-Control':'no-cache'},cf:{cacheTtl:0,cacheEverything:false}});
    if(badStatus(response.status))return 'down';
    if(response.status!==200)return 'unknown';
    if(kind==='home')return /\btext\/html\b/i.test(response.headers.get('content-type')||'')?'up':'unknown';
    if(!/\bapplication\/json\b/i.test(response.headers.get('content-type')||''))return 'unknown';
    if(!response.body)return 'unknown';
    const reader=response.body.getReader();const decoder=new TextDecoder();let body='',size=0;
    try {
      for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1024*1024){await reader.cancel();return 'unknown';}body+=decoder.decode(value,{stream:true});}
      body+=decoder.decode();
    }finally{reader.releaseLock();}
    const data=JSON.parse(body);
    if(data.degraded===true)return 'down';
    // Empty store catalogue may be a deliberate owner decision, not an outage.
    return Array.isArray(data.products)&&Array.isArray(data.addons)&&Array.isArray(data.categories)&&typeof data.generatedAt==='string'&&Number.isFinite(Date.parse(data.generatedAt))?'up':'unknown';
  }catch(e){return e instanceof SyntaxError?'unknown':'down';}
  finally {t.close();try{if(response?.body&&!response.body.locked)await response.body.cancel();}catch{}}
}
export async function monitor(env,transport=fetch,now=Date.now()) {
  if(!env.DFL_HEALTH)return {status:'unconfigured'};
  // O cardápio é consultado em endereço único: a borda guarda as respostas públicas, e uma cópia guardada
  // esconderia a queda da origem. A página inicial mede o que o cliente recebe (e pode vir da borda).
  const [home,catalog]=await Promise.all([check(ORIGIN+'/',transport,'home'),check(ORIGIN+'/api/public/catalog?monitor='+now,transport,'catalog')]);
  const signal=home==='down'?'origin':home!=='up'?'unknown':catalog==='down'?'catalog':catalog==='up'?'up':'unknown';
  const old=await readHealth(env,now);
  // Reject out-of-order or repeated scheduler ticks; no more than one update per 4min.
  if(old&&now-old.checkedAt<4*60*1000)return old;
  const state=nextHealth(old,signal,now);
  await env.DFL_HEALTH.put(KEY,JSON.stringify(state),{expirationTtl:3600});
  console.log('DFL_HEALTH',JSON.stringify({status:state.status,reason:state.reason,checkedAt:state.checkedAt}));
  return state;
}

// Canary is restricted to an explicitly configured worker.dev hostname.
// No simulation control on production domains, no real order or origin mutation.
export async function canary(request,env,transport=fetch) {
  const u=new URL(request.url);
  if(typeof env.DFL_CANARY_HOST!=='string' ||
    !/^dfl-edge-failover\.[a-z0-9-]+\.workers\.dev$/.test(env.DFL_CANARY_HOST) ||
    u.hostname!==env.DFL_CANARY_HOST || u.protocol!=='https:' || u.port || u.search ||
    request.method!=='GET' || request.headers.has('authorization')) return null;
  const modes=new Set(['/__dfl-test/healthy','/__dfl-test/outage','/__dfl-test/recovery','/__dfl-test/origin']);
  if(!modes.has(u.pathname))return null;
  if(u.pathname==='/__dfl-test/origin'){
    const [home,catalog]=await Promise.all([check(ORIGIN+'/',transport,'home'),check(ORIGIN+'/api/public/catalog',transport,'catalog')]);
    return Response.json({test:'origin-read-only',home,catalog},{status:home==='up'&&catalog==='up'?200:503,headers});
  }
  const input=new Request('https://dafamilialanches.com.br/',{headers:{Accept:'text/html','Sec-Fetch-Mode':'navigate','Sec-Fetch-Dest':'document'}});
  const healthy=()=>new Response('DFL: origem saudável (simulação).',{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
  const testEnv={DFL_MODE:'active'};
  if(u.pathname==='/__dfl-test/outage')return handle(input,testEnv,async()=>new Response('simulated outage',{status:503}));
  if(u.pathname==='/__dfl-test/recovery'){
    const now=Date.now();let s=nextHealth(null,'catalog',now-900000);
    s=nextHealth(s,'catalog',now-600000);s=nextHealth(s,'up',now-300000);s=nextHealth(s,'up',now);
    testEnv.DFL_HEALTH={get:async()=>s};
  }
  return handle(input,testEnv,async()=>healthy());
}

export default {
  async fetch(request,env){
    const sample=await canary(request,env);
    return sample??handle(request,env);
  },
  scheduled(controller,env,ctx){ctx.waitUntil(monitor(env,fetch,controller.scheduledTime));}
};
