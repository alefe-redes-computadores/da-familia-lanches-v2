'use strict';
/* Actual storage core and routes, deterministic mock transport; no credentials, writes or network. */
const assert=require("node:assert/strict"),fs=require("node:fs"),crypto=require("node:crypto"),ts=require("typescript");
const rd=p=>fs.readFileSync(p,"utf8");
const load=(path,extra={})=>{
 const emitted=ts.transpileModule(rd(path),{fileName:path,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 assert.equal(emitted.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,path);
 const m={exports:{}};new Function("require","module","exports",emitted.outputText)(name=>name==="server-only"?{}:Object.hasOwn(extra,name)?extra[name]:name==="node:crypto"?require(name):(()=>{throw Error("unexpected import "+name)})(),m,m.exports);return m.exports;
};
const core=load("src/lib/integration/server/r2Media.ts");
const refs=load("src/lib/mediaReference.ts");
const campaigns=load("src/lib/visualCampaigns.ts");
const env={DFL_R2_MEDIA_ENABLED:"true",DFL_R2_ENDPOINT:"https://"+"a".repeat(32)+".r2.cloudflarestorage.com",DFL_R2_BUCKET:"dfl-media-public",DFL_R2_ACCESS_KEY_ID:"b".repeat(32),DFL_R2_SECRET_ACCESS_KEY:"c".repeat(64),DFL_GITHUB_TOKEN:"fixture-only"};
// Valid 1x1 lossless WebP. No customer data.
const bytes=Buffer.from("UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=","base64");
const hash=crypto.createHash("sha256").update(bytes).digest("hex");
const key="catalog/probe-"+hash+".webp";
const campaign="campaign/natal-da-familia-2026-desktop-"+hash+".webp";
const backup=core.backupMediaUrl(key);
let n=0;const check=async(label,fn)=>{await fn();n++;console.log("PASS",label)};
const response=(status,body=null)=>new Response(body,{status});
function fake(options={}){
 const calls=[];let github=options.backup===false?null:bytes, r2=options.r2===false?null:bytes;
 const transport=async(url,init={})=>{
  const u=new URL(url),method=init.method||"GET";calls.push({url,method,init});
  assert.equal(init.redirect,"error");assert.equal(init.cache,"no-store");assert(init.signal instanceof AbortSignal);
  if(u.hostname==="api.github.com"){
    assert.equal(init.headers.Authorization,"Bearer fixture-only");
    if(method==="GET"){assert.equal(u.searchParams.get("ref"),"dfl-media-storage-v1");return response(options.gitStatus|| (github?200:404));}
    assert.equal(method,"PUT");const data=JSON.parse(init.body);assert.equal(data.branch,"dfl-media-storage-v1");assert(!data.sha);
    if(options.gitWriteFail)return response(503);
    github=Buffer.from(data.content,"base64");return response(201);
  }
  if(u.hostname==="raw.githubusercontent.com"){
   assert(!init.headers?.Authorization);assert(u.pathname.includes("/dfl-media-storage-v1/public/img/"));
   if(options.rawFail)throw Error("offline");
   return github?response(200,options.rawCorrupt?Buffer.alloc(bytes.length):github):response(404);
  }
  assert.equal(u.origin,env.DFL_R2_ENDPOINT);assert(u.pathname.startsWith("/dfl-media-public/"));
  assert(init.headers.authorization.startsWith("AWS4-HMAC-SHA256 Credential="));
  assert(!init.headers.authorization.includes(env.DFL_R2_SECRET_ACCESS_KEY));
  if(options.r2Fail)throw Error("offline");
  if(method==="PUT"){
    assert.equal(init.headers["if-none-match"],"*");assert.equal(init.headers["cache-control"],"public, max-age=31536000, immutable");
    if(options.putFail)return response(503);
    if(r2)return response(412);
    r2=Buffer.from(init.body);return response(200);
  }
  if(options.readFail)return response(503);
  if(options.oversize)return response(200,Buffer.alloc(core.MAX_MEDIA_BYTES+1));
  return r2?response(200,options.corruptR2?Buffer.alloc(bytes.length):r2):response(404);
 };
 return {transport,calls};
}
(async()=>{
 await check("valid WebP and full digest",()=>{assert(core.validWebpBytes(bytes));assert(core.validMediaBytes(key,bytes));assert(core.validMediaBytes(campaign,bytes));assert(!core.validMediaBytes(key,Buffer.concat([bytes,Buffer.from("x")])));assert(!core.validMediaKey("catalog/probe-"+hash.slice(0,12)+".webp"))});
 await check("bad type, size, traversal and invalid namespace rejected",()=>{for(const k of ["../x.webp","private/x.webp",key+"?x",key.replace("catalog","vault"),key.replace("probe","p/robe")])assert(!core.validMediaKey(k),k);assert(!core.validWebpBytes(Buffer.alloc(core.MAX_MEDIA_BYTES+1)));assert(!core.validWebpBytes(Buffer.from("RIFFaaaaWEBPaaaaaaa")))});
 await check("bucket and endpoint locked to DFL",()=>{assert(core.r2Config(env));for(const patch of [{DFL_R2_BUCKET:"vault"},{DFL_R2_ENDPOINT:"https://evil.example"},{DFL_R2_ENDPOINT:env.DFL_R2_ENDPOINT+"/other"},{DFL_R2_SECRET_ACCESS_KEY:"x"}])assert.equal(core.r2Config({...env,...patch}),null)});
 await check("SigV4 path style, payload and conditional write",()=>{const v=core.signR2(core.r2Config(env),"PUT",key,bytes,new Date("2026-12-03T12:00:00Z"));assert.equal(v.url,env.DFL_R2_ENDPOINT+"/dfl-media-public/"+key);assert.equal(v.headers["x-amz-date"],"20261203T120000Z");assert.equal(v.headers["x-amz-content-sha256"],hash);assert.match(v.headers.authorization,/\/20261203\/auto\/s3\/aws4_request, SignedHeaders=cache-control;content-type;host;if-none-match;x-amz-content-sha256;x-amz-date, Signature=[a-f0-9]{64}$/)});
 await check("disabled mode does not write or read R2",async()=>{const f=fake();assert.equal(await core.mirrorR2(key,bytes,{...env,DFL_R2_MEDIA_ENABLED:"false"},f.transport),false);assert.equal((await core.readPublicMedia(key,{...env,DFL_R2_MEDIA_ENABLED:"false"},f.transport)).source,"github");assert.equal(f.calls.length,1);assert.equal(f.calls[0].method,"GET")});
 await check("new upload stores isolated GitHub backup and R2, verifies raw and full digest",async()=>{const f=fake({backup:false,r2:false});assert.deepEqual(await core.storeRedundantMedia(key,bytes,env,f.transport),{ok:true,url:backup,reused:false});assert.deepEqual(f.calls.map(c=>c.method),["GET","PUT","GET","PUT","GET"])});
 await check("retry reuses both copies without overwriting",async()=>{const f=fake();assert.deepEqual(await core.storeRedundantMedia(key,bytes,env,f.transport),{ok:true,url:backup,reused:true});assert.deepEqual(f.calls.map(c=>c.method),["GET","GET","PUT","GET"]);assert(!f.calls.some(c=>c.method==="PUT"&&c.url.includes("api.github.com")))});
 await check("R2 is preferred without consulting backup",async()=>{const f=fake({rawFail:true});assert.equal((await core.readPublicMedia(key,env,f.transport)).source,"r2");assert.equal(f.calls.length,1)});
 await check("R2 outage, 404 or corrupted bytes uses independent backup",async()=>{for(const o of [{r2Fail:true},{r2:false},{corruptR2:true},{oversize:true}]){const f=fake(o);const r=await core.readPublicMedia(key,env,f.transport);assert.equal(r.source,"github");assert.deepEqual(r.bytes,bytes);assert.equal(f.calls.length,2)}});
 await check("both origins down returns null, no invented media",async()=>{const f=fake({r2Fail:true,rawFail:true});assert.equal(await core.readPublicMedia(key,env,f.transport),null)});
 await check("no success if independent copy missing or corrupted",async()=>{for(const o of [{rawFail:true},{rawCorrupt:true},{gitStatus:403},{backup:false,gitWriteFail:true}]){const f=fake(o);assert.equal((await core.storeRedundantMedia(key,bytes,env,f.transport)).ok,false);assert(!f.calls.some(c=>c.url.includes("r2.cloudflarestorage.com")))}});
 await check("no published URL on failed R2 write/read-back",async()=>{for(const o of [{putFail:true,r2:false},{readFail:true},{corruptR2:true}]){const f=fake(o),r=await core.storeRedundantMedia(key,bytes,env,f.transport);assert.equal(r.ok,false);assert(!("url" in r))}});
 await check("config missing or malformed file causes zero transport operations",async()=>{const f=fake();assert.equal((await core.storeRedundantMedia(key,bytes,{...env,DFL_GITHUB_TOKEN:""},f.transport)).ok,false);assert.equal((await core.storeRedundantMedia(key,Buffer.alloc(30),env,f.transport)).ok,false);assert.equal(await core.readPublicMedia("../vault",env,f.transport),null);assert.equal(f.calls.length,0)});
 await check("immutable canonical reference remains compatible with older application",()=>{assert.equal(refs.resilientMediaSource(backup),"/api/public/media/"+key);assert.equal(refs.resilientMediaSource(core.backupMediaUrl(campaign)),"/api/public/media/"+campaign);assert(campaigns.validCampaignImage(core.backupMediaUrl(campaign)));for(const old of ["/img/campaign/black-friday-da-familia.webp",backup.replace("dfl-media-storage-v1","main"),backup+"?x",backup.replace("raw.githubusercontent.com","evil.example")])assert.equal(refs.resilientMediaSource(old),old)});
 const route=load("src/app/api/public/media/[kind]/[file]/route.ts",{"@/lib/integration/server/r2Media":{...core,readPublicMedia:async k=>k===key?{bytes,source:"r2"}:null}});
 await check("public route returns immutable WebP, never caches error",async()=>{let r=await route.GET(new Request("https://example.test"),{params:Promise.resolve({kind:"catalog",file:key.split("/")[1]})});assert.equal(r.status,200);assert.equal(r.headers.get("content-type"),"image/webp");assert.match(r.headers.get("cache-control"),/immutable/);assert.equal(r.headers.get("x-content-type-options"),"nosniff");assert.deepEqual(Buffer.from(await r.arrayBuffer()),bytes);r=await route.GET(new Request("https://example.test"),{params:Promise.resolve({kind:"catalog",file:"absent-"+hash+".webp"})});assert.equal(r.status,503);assert.equal(r.headers.get("cache-control"),"no-store");r=await route.GET(new Request("https://example.test"),{params:Promise.resolve({kind:"vault",file:key.split("/")[1]})});assert.equal(r.status,404)});
 await check("admin auth and legacy OFF path preserved, both clients have local fallback",()=>{for(const p of ["src/app/api/admin/catalog-image/route.ts","src/app/api/admin/visual-campaign-image/route.ts"]){const s=rd(p);assert(s.includes("verifyIdToken")&&s.includes("isAdminEmail")&&s.includes("DFL_R2_MEDIA_ENABLED")&&s.includes("storeRedundantMedia")&&s.includes("legacy-only"));assert(s.indexOf("await authenticate(request)")<s.indexOf("await storeRedundantMedia"));}for(const p of ["src/components/ui/CatalogImage.tsx","src/components/layout/VisualCampaignBanner.tsx"]){const s=rd(p);assert(s.includes("resilientMediaSource")&&s.includes("onError"));assert(!s.includes("DFL_R2_SECRET_ACCESS_KEY"))}});
 await check("actual admin handlers authenticate before storage and preserve upload response contracts",async()=>{
   const original={...process.env},originalFetch=global.fetch;
   try {
     Object.assign(process.env,env,{DFL_GITHUB_OWNER:"alefe-redes-computadores",DFL_GITHUB_REPO:"da-familia-lanches-v2",DFL_GITHUB_BRANCH:"main"});
     let stores=0,broken=false,legacyCalls=0;
     const mocks={"next/server":{NextResponse:{json:(data,init)=>Response.json(data,init)}},"@/lib/integration/server/adminAuth":{adminAuth:{verifyIdToken:async(token,revoked)=>{assert.equal(revoked,true);return {email:token==="owner"?"admin@fixture.test":"guest@fixture.test"}}}},"@/lib/adminAuthorization":{isAdminEmail:e=>e==="admin@fixture.test"},"@/lib/integration/server/r2Media":{...core,storeRedundantMedia:async(k,b)=>{stores++;assert(core.validMediaBytes(k,b));return broken?{ok:false,error:"MEDIA_REDUNDANCY_UNVERIFIED"}:{ok:true,url:core.backupMediaUrl(k),reused:false}}}};
     global.fetch=async(url,init)=>{legacyCalls++;assert.equal(new URL(url).hostname,"api.github.com");assert.equal(new URL(url).searchParams.get("ref"),"main");return response(200)};
     for(const kind of ["catalog","campaign"]){
       const route=load("src/app/api/admin/"+(kind==="catalog"?"catalog-image":"visual-campaign-image")+"/route.ts",mocks);
       const req=(token,fileBytes=bytes)=>{const form=new FormData();form.append("file",new File([fileBytes],"probe.webp",{type:"image/webp"}));form.append("productId","Produto Á");form.append("campaignId","natal-2026");form.append("variant","mobile");return new Request("https://fixture.test",{method:"POST",headers:token?{authorization:"Bearer "+token}:{},body:form})};
       const before=stores;let result=await route.POST(req(""));assert.equal(result.status,401);result=await route.POST(req("guest"));assert.equal(result.status,401);result=await route.POST(req("owner",Buffer.alloc(30)));assert.equal(result.status,415);assert.equal(stores,before);
       result=await route.POST(req("owner"));assert.equal(result.status,200);let data=await result.json();assert.equal(data.redundancy,"verified");assert.match(data[kind==="catalog"?"path":"url"],/dfl-media-storage-v1/);assert.equal(stores,before+1);assert.equal(legacyCalls,0);
       broken=true;result=await route.POST(req("owner"));assert.equal(result.status,503);data=await result.json();assert(!data.path&&!data.url);assert.equal(legacyCalls,0);broken=false;
       process.env.DFL_R2_MEDIA_ENABLED="false";result=await route.POST(req("owner"));assert.equal(result.status,200);data=await result.json();assert.equal(data.redundancy,"legacy-only");assert.match(data[kind==="catalog"?"path":"url"],/\/main\/public\/img\//);process.env.DFL_R2_MEDIA_ENABLED="true";legacyCalls=0;
     }
   } finally {global.fetch=originalFetch;for(const k of Object.keys(process.env))if(!(k in original))delete process.env[k];Object.assign(process.env,original);}
 });
 console.log("DFL Storage Resilience R1: "+n+" contracts approved; 0 network, 0 production writes");
})().catch(e=>{console.error(e);process.exit(1)});
