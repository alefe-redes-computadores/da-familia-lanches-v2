import assert from 'node:assert/strict';
import {monitor} from '../contingency/cloudflare-failover/worker.mjs';
let recorded;
const state=await monitor({DFL_HEALTH:{get:async()=>null,put:async(k,v)=>{recorded=JSON.parse(v);}}},fetch,Date.now());
assert.equal(state.successes,1,'Unauthenticated Vercel alias home/catalog probe must succeed');
assert.equal(state.reason,'unknown');assert.deepEqual(recorded,state);
console.log('DFL_PUBLIC_ORIGIN_MONITOR_PASS: actual public alias, no credentials, no remote KV or writes');
