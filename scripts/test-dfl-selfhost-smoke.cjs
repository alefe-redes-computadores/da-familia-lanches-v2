'use strict';
// Local runtime portability only. Never test real orders or use production credentials.
const a=require('node:assert/strict');
const {spawn}=require('node:child_process');
const port=34567,origin='http://127.0.0.1:'+port;
const env={...process.env,NODE_ENV:'production',HOSTNAME:'127.0.0.1',PORT:String(port),FIRESTORE_EMULATOR_HOST:'127.0.0.1:9',GCLOUD_PROJECT:'demo-dfl-ci',DFL_LIVE_HEALTH_READ_ENABLED:'false',DFL_LIVE_HEALTH_PUBLISH_ENABLED:'false',NEXT_PUBLIC_DFL_LIVE_HEALTH_ENABLED:'false',DFL_SITE_TRACKING_ENABLED:'1'};
for(const k of Object.keys(env))if(k.startsWith('VERCEL_')||/SECRET|TOKEN|PASSWORD|PRIVATE_KEY|SERVICE_ACCOUNT_JSON|API_KEY/.test(k))delete env[k];
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{env,stdio:['ignore','inherit','inherit']});
const get=(path,options={})=>fetch(origin+path,{...options,redirect:'manual',signal:AbortSignal.timeout(6000)});
(async()=>{
 let ready=false;
 for(let i=0;i<40;i++){try{const r=await get('/api/health');if(r.ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,500));}
 a(ready,'runtime did not start');
 const health=await get('/api/health');a.equal(health.status,200);const h=await health.json();a.equal(h.ok,true);a.equal(h.service,'dfl-site');a.equal(h.version,'local');a.match(health.headers.get('cache-control'),/no-store/);
 const publicNotice=await get('/api/public/communication-health');a.equal(publicNotice.status,200);a.deepEqual(await publicNotice.json(),{notice:'none',validUntil:null});
 const admin=await get('/api/admin/live-health');a.equal(admin.status,401);a.match(admin.headers.get('cache-control'),/no-store/);
 const publisher=await get('/api/internal/live-health/receipt',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});a.equal(publisher.status,503);a.equal((await publisher.json()).code,'OFF');
 const tracking=await get('/acompanhar',{headers:{host:'dafamilialanches.com.br'}});a.equal(tracking.status,200);a.match(tracking.headers.get('content-security-policy')||'',/frame-ancestors 'none'/);a.match(tracking.headers.get('cache-control')||'',/no-store/);a.equal(tracking.headers.get('referrer-policy'),'no-referrer');
 const adminHost=await get('/',{headers:{host:'admin.dafamilialanches.com.br'}});a.equal(adminHost.status,200);a.match(adminHost.headers.get('x-robots-tag')||'',/noindex/);
 console.log('DFL_SELFHOST_RUNTIME_SMOKE_PASS');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.kill('SIGTERM'));
