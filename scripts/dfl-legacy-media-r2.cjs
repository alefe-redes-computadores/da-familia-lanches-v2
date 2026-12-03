'use strict';
// Public-media-only migration. No Firestore writes, DNS changes or secret output.
// Source bytes are from the exact build checkout. GitHub mirrors must preexist and match.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const ROOT=path.resolve(__dirname,"..");
const MANIFEST="scripts/data/dfl-legacy-media-r2.json";
const GENERATED="src/lib/generatedLegacyMedia.ts";
const RAW="https://raw.githubusercontent.com/alefe-redes-computadores/da-familia-lanches-v2/";
const BACKUP=RAW+"dfl-media-storage-v1/public/img/";
const LEGACY=RAW+"main/public/img/";
const sha=b=>crypto.createHash("sha256").update(b).digest("hex");
const key=h=>"catalog/legacy-"+h+".webp";
function sourcePath(source){
 const relative=source.startsWith("/img/")?source.slice(5):source.startsWith(LEGACY)?source.slice(LEGACY.length):null;
 if(!relative||!(/^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.webp$/.test(relative)))throw Error("INVALID_PUBLIC_SOURCE");
 return "public/img/"+relative;
}
function plan(manifest,read,{strict=true}={}){
 if(manifest.schemaVersion!==1||!Array.isArray(manifest.entries)||manifest.entries.length!==48)throw Error("INVALID_MANIFEST");
 const seen=new Set(),unique=new Map(),mapping=Object.create(null),skipped=[];
 for(const entry of manifest.entries){
  if(typeof entry.source!=="string"||seen.has(entry.source)||!(/^[a-f0-9]{64}$/.test(entry.sha256))||!Number.isInteger(entry.bytes)||entry.bytes<20||entry.bytes>640*1024)throw Error("INVALID_ENTRY");
  seen.add(entry.source);
  const file=sourcePath(entry.source);let bytes;
  try{bytes=read(file)}catch{}
  const valid=Buffer.isBuffer(bytes)&&bytes.length===entry.bytes&&bytes.toString("ascii",0,4)==="RIFF"&&bytes.toString("ascii",8,12)==="WEBP"&&bytes.readUInt32LE(4)+8===bytes.length&&sha(bytes)===entry.sha256;
  if(!valid){if(strict)throw Error("SOURCE_CHANGED "+file);skipped.push(entry.source);continue}
  const k=key(entry.sha256);mapping[entry.source]=BACKUP+k;
  if(!unique.has(k))unique.set(k,{key:k,bytes,url:BACKUP+k});
 }
 if(strict&&unique.size!==44)throw Error("INVALID_UNIQUE_COUNT");
 return {mapping,objects:[...unique.values()],skipped};
}
function mode(env){
 if(env.VERCEL_ENV!=="production")return {migrate:false,route:false};
 const target=(env.DFL_R2_MIGRATE_COMMIT||"").trim();
 if(target&&!/^[a-f0-9]{40}$/.test(target))throw Error("INVALID_MIGRATION_TARGET");
 const migrate=!!target&&target===env.VERCEL_GIT_COMMIT_SHA;
 if(migrate&&env.DFL_R2_MEDIA_ENABLED!=="true")throw Error("R2_DISABLED");
 return {migrate,route:env.DFL_R2_MEDIA_ENABLED==="true"&&env.DFL_LEGACY_MEDIA_ENABLED==="true"};
}
function loadCore(root){
 const ts=require("typescript");
 const source=fs.readFileSync(path.join(root,"src/lib/integration/server/r2Media.ts"),"utf8");
 const emitted=ts.transpileModule(source,{fileName:"r2Media.ts",reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 if(emitted.diagnostics.some(d=>d.category===ts.DiagnosticCategory.Error))throw Error("CORE_COMPILE_FAILED");
 const m={exports:{}};new Function("require","module","exports",emitted.outputText)(n=>n==="server-only"?{}:n==="node:crypto"?crypto:(()=>{throw Error("IMPORT_BLOCKED")})(),m,m.exports);return m.exports;
}
async function copy(objects,certify,env,{retries=2,delay=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 let count=0;
 for(let i=0;i<objects.length;i+=4){
  const ok=await Promise.all(objects.slice(i,i+4).map(async o=>{
   for(let attempt=0;attempt<=retries;attempt++){
    try{if(await certify(o.key,o.bytes,o.url,env))return true}catch{}
    if(attempt<retries)await delay(300*(attempt+1));
   }return false;
  }));
  count+=ok.filter(Boolean).length;
  if(ok.some(v=>!v))throw Error("MIRROR_UNVERIFIED "+count+"/"+objects.length);
 }
 return count;
}
function generated(mapping){return "// Generated at prebuild from verified public files. Default OFF.\nexport const legacyMediaMap: Readonly<Record<string,string>> = "+JSON.stringify(mapping,null,2)+";\n"}
async function main(env=process.env,root=ROOT){
 const flags=mode(env);
 // No migration or routing on ordinary/preview builds; also clears any stale local generated file.
 if(!flags.migrate&&!flags.route){fs.writeFileSync(path.join(root,GENERATED),generated({}));return}
 const manifest=JSON.parse(fs.readFileSync(path.join(root,MANIFEST),"utf8"));
 const p=plan(manifest,file=>fs.readFileSync(path.join(root,file)),{strict:flags.migrate});
 if(flags.migrate){
  const core=loadCore(root);
  const count=await copy(p.objects,core.certifyMirror,env);
  if(count!==44)throw Error("COUNT_MISMATCH");
  console.log("DFL_R2_LEGACY_MIGRATION_OK: 48 references; 44 unique objects; exact GitHub and R2 SHA256; no commerce writes");
 }
 fs.writeFileSync(path.join(root,GENERATED),generated(flags.route?p.mapping:{}));
 if(flags.route)console.log("DFL_R2_LEGACY_ROUTING: "+Object.keys(p.mapping).length+" verified references; "+p.skipped.length+" changed references preserved on original origin");
}
module.exports={sourcePath,plan,mode,copy,generated};
if(require.main===module)main().catch(e=>{console.error("DFL_R2_LEGACY_FAILED",String(e.message).replace(/[^a-zA-Z0-9_ .\/-]/g,"").slice(0,180));process.exitCode=1});
