'use strict';
const assert=require("node:assert/strict"),fs=require("node:fs"),crypto=require("node:crypto"),ts=require("typescript");
const {sourcePath,plan,mode,copy,generated}=require("./dfl-legacy-media-r2.cjs");
const snapshot=JSON.parse(fs.readFileSync("scripts/data/dfl-legacy-media-r2.json","utf8"));
const live=plan(snapshot,p=>fs.readFileSync(p),{strict:false});
console.log("Public snapshot check:",Object.keys(live.mapping).length,"unchanged;",live.skipped.length,"changed/missing (left on original)");
assert.equal(Object.keys(live.mapping).length+live.skipped.length,48);
// Keep this regression independent of future commercial image replacements.
// Deterministic RIFF fixtures are for storage-plan tests, not image rendering.
const base=Buffer.from("UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=","base64");
const group=new Map(),files=new Map();
const m={schemaVersion:1,entries:snapshot.entries.map(e=>{
 if(!group.has(e.sha256)){const chunk=Buffer.alloc(12);chunk.write("TEST");chunk.writeUInt32LE(4,4);chunk.writeUInt32LE(group.size,8);const b=Buffer.concat([base,chunk]);b.writeUInt32LE(b.length-8,4);group.set(e.sha256,b)}
 const b=group.get(e.sha256);files.set(sourcePath(e.source),b);
 return {source:e.source,bytes:b.length,sha256:crypto.createHash("sha256").update(b).digest("hex")};
})};
const read=p=>{const b=files.get(p);if(!b)throw Error("missing fixture");return b};const expected=plan(m,read);
let n=0;const check=async(label,fn)=>{await fn();n++;console.log("PASS",label)};
const target="a".repeat(40),env={VERCEL_ENV:"production",VERCEL_GIT_COMMIT_SHA:target,DFL_R2_MIGRATE_COMMIT:target,DFL_R2_MEDIA_ENABLED:"true"};
const sha=b=>crypto.createHash("sha256").update(b).digest("hex");
(async()=>{
 await check("48 original references and 44 exact content addressed objects",()=>{assert.equal(Object.keys(expected.mapping).length,48);assert.equal(expected.objects.length,44);for(const o of expected.objects){assert.equal(o.key,"catalog/legacy-"+sha(o.bytes)+".webp");assert(o.url.endsWith(o.key))}});
 await check("only original DFL public paths allowed",()=>{for(const s of ["/img/../x.webp","/img/%2e%2e/x.webp","/img/a.webp?x","https://evil.test/main/public/img/a.webp","/img/a.png"])assert.throws(()=>sourcePath(s));assert.equal(sourcePath("/img/a.webp"),"public/img/a.webp")});
 await check("changed or missing sources fail migration before writes; live routing skips only changed source",()=>{const first=sourcePath(m.entries[0].source);const changed=p=>p===first?Buffer.from("changed"):read(p);assert.throws(()=>plan(m,changed),/SOURCE_CHANGED/);const p=plan(m,changed,{strict:false});assert.equal(p.skipped.length,1);assert.equal(Object.keys(p.mapping).length,47);assert(!Object.hasOwn(p.mapping,m.entries[0].source))});
 await check("exact commit and production gates, independent routing flag",()=>{assert.deepEqual(mode({}),{migrate:false,route:false});assert.deepEqual(mode({...env,VERCEL_ENV:"preview",DFL_LEGACY_MEDIA_ENABLED:"true"}),{migrate:false,route:false});assert.deepEqual(mode(env),{migrate:true,route:false});assert.deepEqual(mode({...env,VERCEL_GIT_COMMIT_SHA:"b".repeat(40),DFL_LEGACY_MEDIA_ENABLED:"true"}),{migrate:false,route:true});assert.throws(()=>mode({...env,DFL_R2_MEDIA_ENABLED:"false"}));assert.throws(()=>mode({...env,DFL_R2_MIGRATE_COMMIT:"invalid"}))});
 await check("real plan copied once per hash, bounded concurrent and retries",async()=>{let active=0,peak=0;const calls=new Map();const result=await copy(expected.objects,async(k,b,u)=>{active++;peak=Math.max(peak,active);await Promise.resolve();active--;assert.equal(k,"catalog/legacy-"+sha(b)+".webp");assert(u.endsWith(k));let count=(calls.get(k)||0)+1;calls.set(k,count);return count>1},env,{delay:async()=>{}});assert.equal(result,44);assert.equal(calls.size,44);assert(peak<=4);assert([...calls.values()].every(v=>v===2))});
 await check("unverified copy blocks subsequent batches and success",async()=>{let calls=0;await assert.rejects(()=>copy(expected.objects,async()=>{calls++;return false},env,{delay:async()=>{}}),/MIRROR_UNVERIFIED/);assert.equal(calls,12)});
 await check("exact allowlist and fallback chain, OFF map empty",()=>{const load=(src,imports={})=>{const out=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;const m={exports:{}};new Function("require","module","exports",out)(n=>imports[n],m,m.exports);return m.exports};const off=load(generated({}));const on=load(generated(expected.mapping));const code=fs.readFileSync("src/lib/legacyMediaReference.ts","utf8");const a=load(code,{"./generatedLegacyMedia":off}),b=load(code,{"./generatedLegacyMedia":on});const s=m.entries[0].source,u=expected.mapping[s];assert.equal(a.legacyMediaBackup(s),s);assert.equal(b.legacyMediaBackup(s),u);for(const v of [s+"?x","__proto__","https://evil.test/a.webp"])assert.equal(b.legacyMediaBackup(v),v);assert.deepEqual(b.mediaFallbacks("/api/public/media/test",u,s),["/api/public/media/test",u,s]);assert.deepEqual(b.mediaFallbacks(s,s,s),[s])});
 console.log("DFL Storage Resilience R2: "+n+" contracts approved; 0 network, 0 production writes");
})().catch(e=>{console.error(e);process.exitCode=1});
