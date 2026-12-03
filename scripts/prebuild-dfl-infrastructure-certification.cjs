'use strict';
// Exact-commit live technical canary; no catalog or Firestore mutations.
const target=(process.env.DFL_R3_CERTIFY_COMMIT||"").trim();
if(!target||process.env.VERCEL_ENV!=="production")process.exit(0);
if(!/^[a-f0-9]{40}$/.test(target)){console.error("DFL_R3_PREFLIGHT_INVALID_TARGET");process.exit(1)}
if(target!==process.env.VERCEL_GIT_COMMIT_SHA){console.log("DFL_R3_PREFLIGHT_SKIPPED_DIFFERENT_COMMIT");process.exit(0)}
const fs=require("node:fs"),ts=require("typescript"),crypto=require("node:crypto");
const bytes=Buffer.from("UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=","base64"),hash=crypto.createHash("sha256").update(bytes).digest("hex");
const keys=["produtos/dfl-storage-certification-r3-"+hash+".webp","combos/dfl-storage-certification-r3-"+hash+".webp","banners/dfl-storage-certification-r3-desktop-"+hash+".webp","categorias/dfl-storage-certification-r3-"+hash+".webp"];
(async()=>{
 const source=fs.readFileSync("src/lib/integration/server/r2Media.ts","utf8"),emitted=ts.transpileModule(source,{fileName:"r2Media.ts",reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 if(emitted.diagnostics.some(d=>d.category===ts.DiagnosticCategory.Error))throw Error("CORE_COMPILE_FAILED");
 const m={exports:{}};new Function("require","module","exports",emitted.outputText)(n=>n==="server-only"?{}:n==="node:crypto"?crypto:(()=>{throw Error("IMPORT_BLOCKED")})(),m,m.exports);
 const core=m.exports,env={...process.env,DFL_R2_MEDIA_ENABLED:"true",DFL_R2_CDN_ENABLED:"false"},config=core.r2Config(env);if(!config)throw Error("R2_CONFIG");
 for(const key of keys){
  let saved;
  for(let i=0;i<3;i++){saved=await core.storeRedundantMedia(key,bytes,env);if(saved.ok)break;await new Promise(r=>setTimeout(r,500*(i+1)))}
  if(!saved?.ok)throw Error("COPY_UNVERIFIED");
  const signed=core.signR2(config,"GET",key,undefined,new Date()),response=await fetch(signed.url,{headers:signed.headers,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)});
  if(!response.ok||response.headers.get("content-type")!=="image/webp"||response.headers.get("cache-control")!==core.IMMUTABLE_MEDIA_CACHE||!Buffer.from(await response.arrayBuffer()).equals(bytes))throw Error("R2_METADATA_UNVERIFIED");
  const primary=await core.readPublicMedia(key,env),backup=await core.readPublicMedia(key,{...env,DFL_R2_MEDIA_ENABLED:"false"});
  if(primary?.source!=="r2"||backup?.source!=="github"||!primary.bytes.equals(bytes)||!backup.bytes.equals(bytes))throw Error("READBACK_UNVERIFIED");
 }
 const [r2,gh]=await Promise.all([core.listR2Media(env),core.listGitHubMedia(env)]);
 if(!r2?.complete||!gh?.complete||keys.some(k=>!r2.keys.includes(k)||!gh.keys.includes(core.mirrorKey(k))))throw Error("INVENTORY_UNVERIFIED");
 const banner=await core.readPublicMedia(core.mirrorKey(keys[2]),env);if(banner?.source!=="r2"||!banner.bytes.equals(bytes))throw Error("BANNER_COMPAT_UNVERIFIED");
 console.log("DFL_R3_PREFLIGHT_OK: 4 prefixes; exact R2 MIME and immutable cache; GitHub mirror and live inventory; no commerce writes");
})().catch(e=>{console.error("DFL_R3_PREFLIGHT_FAILED",String(e.message).replace(/[^A-Z_]/g,"").slice(0,60));process.exitCode=1});
