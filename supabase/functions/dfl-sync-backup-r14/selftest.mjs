import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {makeHandler} from "./handler.mjs";
const token="a".repeat(64), digest=createHash("sha256").update(token).digest("hex");
const url="https://example.invalid/functions/v1/dfl-sync-backup-r14";
const raw='{"number":90071992547409931234567890,"escaped":"a\\nb"}';
let calls=0;
const env=(n)=>n==="SUPABASE_SECRET_KEYS"?'{"default":"sb_secret_fixture"}':undefined;
const mock=async (u, opts)=>{
  calls++;
  assert.equal(u,"https://bwggczkzsqcdeayyysmx.supabase.co/rest/v1/rpc/dfl_sync_backup_export_r14");
  assert.equal(opts.method,"POST");assert.equal(opts.body,"{}");assert.equal(opts.redirect,"error");
  assert.equal(opts.headers.apikey,"sb_secret_fixture");assert.equal(opts.headers.authorization,undefined);
  return new Response(JSON.stringify(raw));
};
const h=makeHandler(digest,env,mock);
const req=(t, method="GET",suffix="")=>new Request(url+suffix,{method,headers:t?{authorization:"Bearer "+t}:{}});
assert.equal((await h(req())).status,401);
assert.equal((await h(req("b".repeat(64)))).status,401);
assert.equal((await h(req(token,"POST"))).status,405);
assert.equal((await h(req(token,"GET","?table=transactions"))).status,404);
assert.equal((await h(req(token,"GET","/extra"))).status,404);
assert.equal((await makeHandler("invalid",env,mock)(req(token))).status,401);
assert.equal(calls,0);
const ok=await h(req(token));assert.equal(ok.status,200);assert.equal(await ok.text(),raw);
assert.match(ok.headers.get("cache-control"),/no-store/);assert.equal(calls,1);
assert.equal((await makeHandler(digest,()=>undefined,mock)(req(token))).status,503);
assert.equal(calls,1);
for (const bad of [new Response("oops",{status:500}),new Response(JSON.stringify({bad:1})),new Response(JSON.stringify("x".repeat(9*1024*1024)))]) {
  assert.equal((await makeHandler(digest,env,async()=>bad)(req(token))).status,503);
}
const legacy=makeHandler(digest,n=>n==="SUPABASE_SERVICE_ROLE_KEY"?"eyJfixture":undefined,async(u,o)=>{
  assert.equal(o.headers.apikey,"eyJfixture");assert.equal(o.headers.authorization,"Bearer eyJfixture");
  return new Response(JSON.stringify(raw));
});
assert.equal(await (await legacy(req(token))).text(),raw);
console.log("DFL_R14_EDGE_AUTH_SELFTEST_OK");
