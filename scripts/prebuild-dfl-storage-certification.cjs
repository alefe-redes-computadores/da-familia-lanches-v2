'use strict';
// Explicit one-commit production certification. Ordinary builds never depend on external storage.
// No secret value, environment dump, customer data, Firestore update, or HTTP endpoint.
const target=process.env.DFL_R2_CERTIFY_COMMIT?.trim();
if(!target||process.env.VERCEL_ENV!=="production"){process.exit(0)}
if(!/^[a-f0-9]{40}$/.test(target)){console.error("DFL_R2_PREFLIGHT_INVALID_TARGET");process.exit(1)}
if(process.env.VERCEL_GIT_COMMIT_SHA!==target){console.log("DFL_R2_PREFLIGHT_SKIPPED_DIFFERENT_COMMIT");process.exit(0)}
const fs=require("node:fs"),ts=require("typescript"),crypto=require("node:crypto");
const bytes=Buffer.from("UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=","base64");
const key="catalog/dfl-storage-certification-r1-"+crypto.createHash("sha256").update(bytes).digest("hex")+".webp";
(async()=>{
 const source=fs.readFileSync("src/lib/integration/server/r2Media.ts","utf8");
 const emitted=ts.transpileModule(source,{fileName:"r2Media.ts",reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 if(emitted.diagnostics.some(d=>d.category===ts.DiagnosticCategory.Error))throw Error("CORE_COMPILE_FAILED");
 const m={exports:{}};new Function("require","module","exports",emitted.outputText)(n=>n==="server-only"?{}:n==="node:crypto"?require(n):(()=>{throw Error("IMPORT_BLOCKED")})(),m,m.exports);
 const env={...process.env,DFL_R2_MEDIA_ENABLED:"true"};
 const result=await m.exports.storeRedundantMedia(key,bytes,env);
 if(!result.ok){console.error("DFL_R2_PREFLIGHT_FAILED",String(result.error).replace(/[^A-Z_]/g,""));process.exitCode=1;return}
 const primary=await m.exports.readPublicMedia(key,env);
 const fallback=await m.exports.readPublicMedia(key,{...env,DFL_R2_MEDIA_ENABLED:"false"});
 if(primary?.source!=="r2"||fallback?.source!=="github"||!primary.bytes.equals(bytes)||!fallback.bytes.equals(bytes))throw Error("READBACK_FAILED");
 console.log("DFL_R2_PREFLIGHT_OK: exact SHA256 verified; R2 primary + GitHub independent mirror; no commerce writes");
})().catch(()=>{console.error("DFL_R2_PREFLIGHT_FAILED");process.exitCode=1});
