import assert from 'node:assert/strict';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {Miniflare}=require(path.join(process.env.RUNNER_TEMP,'dfl-edge-runtime/node_modules/miniflare'));
const host='dfl-edge-failover.fixture.workers.dev', main='https://dafamilialanches.com.br';
const mf=new Miniflare({modules:true,scriptPath:path.resolve('contingency/cloudflare-failover/worker.mjs'),compatibilityDate:'2026-07-30',bindings:{DFL_MODE:'observe',DFL_CANARY_HOST:host},outboundService:async req=>{
  const u=new URL(req.url);
  if(u.hostname==='dafamilialanches.vercel.app'){
    if(u.pathname==='/api/public/catalog')return Response.json({products:[],addons:[],categories:[],generatedAt:new Date().toISOString()});
    return new Response('origin',{headers:{'content-type':'text/html'}});
  }
  if(u.hostname==='dafamilialanches.com.br')return new Response('origin passthrough',{status:503,headers:{'x-origin-fixture':'yes'}});
  throw Error('Unexpected outbound request');
}});
try {
  for (const [route,status] of [['healthy',200],['outage',302],['recovery',200],['origin',200]]) {
    const r=await mf.dispatchFetch('https://'+host+'/__dfl-test/'+route,{redirect:'manual'});
    assert.equal(r.status,status,route);
    if(status===302)assert.equal(r.headers.get('location'),'https://contingencia.dafamilialanches.com.br/');
    await r.text();
  }
  const x=await mf.dispatchFetch(main+'/',{headers:{accept:'text/html'},redirect:'manual'});
  assert.equal(x.status,503);assert.equal(x.headers.get('x-origin-fixture'),'yes');await x.text();
  const no=await mf.dispatchFetch('https://'+host+'/__dfl-test/outage?simulate=1',{redirect:'manual'});
  assert.equal(no.status,404);await no.text();
  console.log('DFL_WORKER_RUNTIME_PASS: workerd local, canary isolation and origin passthrough');
} finally {await mf.dispose();}
