import "server-only";
import { createHash, createHmac } from "node:crypto";

// Only this dedicated public-media bucket and two content-addressed namespaces.
export const MAX_MEDIA_BYTES = 640 * 1024;
export const MEDIA_BACKUP_BRANCH = "dfl-media-storage-v1";
const RAW_BASE = "https://raw.githubusercontent.com/alefe-redes-computadores/da-familia-lanches-v2/";
const KEY_PATTERN = /^(?:(?:catalog|produtos|combos|categorias)\/[a-z0-9-]{1,56}-[a-f0-9]{64}|(?:campaign|banners)\/[a-z0-9][a-z0-9_-]{2,69}-(?:desktop|mobile)-[a-f0-9]{64})\.webp$/;
export const IMMUTABLE_MEDIA_CACHE = "public, max-age=31536000, immutable";
const CDN_ORIGIN = /^https:\/\/(?:media|cdn|midia)\.dafamilialanches\.com\.br$/;
export function mirrorKey(key:string) { return key.startsWith("banners/") ? "campaign/"+key.slice(8) : key; }
export function configuredCdnOrigin(env:Env=process.env):string|null {
  const value=(env.NEXT_PUBLIC_R2_PUBLIC_URL||"").trim().replace(/\/$/,"");
  return CDN_ORIGIN.test(value)?value:null;
}
const sha = (v: string | Uint8Array) => createHash("sha256").update(v).digest("hex");
const mac = (k: string | Buffer, v: string) => createHmac("sha256", k).update(v).digest();
type Env = Record<string, string | undefined>;
type Transport = typeof fetch;
type Config = { endpoint: string; bucket: string; access: string; secret: string };

export function validMediaKey(key: string): boolean { return KEY_PATTERN.test(key); }
export function validWebpBytes(bytes: Buffer): boolean {
  return bytes.length >= 20 && bytes.length <= MAX_MEDIA_BYTES &&
    bytes.toString("ascii",0,4) === "RIFF" && bytes.toString("ascii",8,12) === "WEBP" &&
    bytes.readUInt32LE(4)+8 === bytes.length && ["VP8 ","VP8L","VP8X"].includes(bytes.toString("ascii",12,16));
}
export function validMediaBytes(key: string, bytes: Buffer): boolean {
  if (!validMediaKey(key) || !validWebpBytes(bytes)) return false;
  const expected = key.slice(0,-5).split("-").pop()!;
  return sha(bytes) === expected;
}
export function r2Config(env: Env = process.env): Config | null {
  const endpoint = env.DFL_R2_ENDPOINT?.trim().replace(/\/$/, "") || "";
  const bucket = env.DFL_R2_BUCKET?.trim() || "";
  const access = env.DFL_R2_ACCESS_KEY_ID?.trim() || "";
  const secret = env.DFL_R2_SECRET_ACCESS_KEY?.trim() || "";
  // Reject credentials being sent to arbitrary endpoints or other buckets.
  if (!/^https:\/\/[a-f0-9]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com$/i.test(endpoint)
    || bucket !== "dfl-media-public" || !/^[a-f0-9]{32}$/i.test(access)
    || !/^[a-f0-9]{64}$/i.test(secret)) return null;
  return {endpoint,bucket,access,secret};
}
function signRequest(config:Config,method:"GET"|"PUT",url:URL,body:Buffer|undefined,now:Date,query="") {
  const timestamp = now.toISOString().replace(/[:-]|\.\d{3}/g,"");
  const date = timestamp.slice(0,8);
  const payload = sha(body ?? "");
  const fields: Record<string,string> = {
    host:url.host,"x-amz-content-sha256":payload,"x-amz-date":timestamp,
  };
  if(method==="PUT"){fields["cache-control"]=IMMUTABLE_MEDIA_CACHE;fields["content-type"]="image/webp";fields["if-none-match"]="*";}
  const names = Object.keys(fields).sort();
  const signed = names.join(";");
  const canonical = [method,url.pathname,query,names.map(n=>n+":"+fields[n]+"\n").join(""),signed,payload].join("\n");
  const scope = date+"/auto/s3/aws4_request";
  const toSign = ["AWS4-HMAC-SHA256",timestamp,scope,sha(canonical)].join("\n");
  const signing = mac(mac(mac(mac("AWS4"+config.secret,date),"auto"),"s3"),"aws4_request");
  const signature = mac(signing,toSign).toString("hex");
  return {url:url.href,headers:{...fields,authorization:"AWS4-HMAC-SHA256 Credential="+config.access+"/"+scope+", SignedHeaders="+signed+", Signature="+signature}};
}

export function signR2(config: Config, method: "GET"|"PUT", key: string, body: Buffer | undefined, now: Date) {
  if (!validMediaKey(key)) throw Error("MEDIA_KEY_INVALID");
  return signRequest(config,method,new URL(config.endpoint+"/"+config.bucket+"/"+key),body,now);
}
const awsEncode=(v:string)=>encodeURIComponent(v).replace(/[!'()*]/g,c=>"%"+c.charCodeAt(0).toString(16).toUpperCase());
export function signMediaList(config:Config,now:Date,cursor?:string) {
  const query=(cursor?"continuation-token="+awsEncode(cursor)+"&":"")+"list-type=2&max-keys=1000";
  const url=new URL(config.endpoint+"/"+config.bucket+"?"+query);
  return signRequest(config,"GET",url,undefined,now,query);
}
export function parseMediaList(xml:string) {
  if(!/<ListBucketResult(?:\s|>)/.test(xml)||!/<\/ListBucketResult>/.test(xml))throw Error("MEDIA_LIST_INVALID");
  const keys:string[]=[];
  for(const item of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)){
    const key=/<Key>([^<]+)<\/Key>/.exec(item[1])?.[1];
    if(key&&validMediaKey(key))keys.push(key);
  }
  const truncation=/<IsTruncated>(true|false)<\/IsTruncated>/.exec(xml)?.[1];
  if(!truncation)throw Error("MEDIA_LIST_INVALID");
  const truncated=truncation==="true";
  const cursor=/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(xml)?.[1]?.replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">");
  if(truncated&&(!cursor||cursor.length>4096))throw Error("MEDIA_LIST_CURSOR_INVALID");
  return {keys,truncated,cursor};
}
async function boundedText(response:Response,max=2*1024*1024):Promise<string> {
  if(!response.ok||!response.body){if(response.body)await response.body.cancel();throw Error("MEDIA_LIST_UNAVAILABLE")}
  const reader=response.body.getReader();let length=0;const parts:Buffer[]=[];
  try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>max){await reader.cancel();throw Error("MEDIA_LIST_LIMIT")}parts.push(Buffer.from(value))}}
  finally{reader.releaseLock()}
  return Buffer.concat(parts,length).toString("utf8");
}
export async function listR2Media(env:Env=process.env,transport:Transport=fetch):Promise<{keys:string[];complete:boolean}|null>{
  const config=r2Config(env);if(!config)return null;
  try{const keys=new Set<string>();let cursor:string|undefined;const seen=new Set<string>();
    for(let page=0;page<10;page++){
      const signed=signMediaList(config,new Date(),cursor);
      const result=parseMediaList(await boundedText(await transport(signed.url,{headers:signed.headers,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000)})));
      result.keys.forEach(k=>keys.add(k));if(!result.truncated)return {keys:[...keys],complete:true};
      if(!result.cursor||seen.has(result.cursor))throw Error("MEDIA_LIST_CURSOR_LOOP");
      seen.add(result.cursor);cursor=result.cursor;
    }return {keys:[...keys],complete:false};
  }catch{return null}
}
export async function listGitHubMedia(env:Env=process.env,transport:Transport=fetch):Promise<{keys:string[];complete:boolean}|null>{
  const token=env.DFL_GITHUB_TOKEN?.trim();if(!token)return null;
  try{const response=await transport("https://api.github.com/repos/alefe-redes-computadores/da-familia-lanches-v2/git/trees/"+MEDIA_BACKUP_BRANCH+"?recursive=1",{headers:{Accept:"application/vnd.github+json",Authorization:"Bearer "+token,"X-GitHub-Api-Version":"2022-11-28"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000)});
    const data=JSON.parse(await boundedText(response)) as {tree?:{path?:string;type?:string}[];truncated?:boolean};
    if(!Array.isArray(data.tree)||typeof data.truncated!=="boolean")return null;
    return {keys:data.tree.filter(e=>e.type==="blob"&&typeof e.path==="string"&&e.path.startsWith("public/img/")).map(e=>e.path!.slice(11)).filter(validMediaKey),complete:!data.truncated};
  }catch{return null}
}

async function boundedBytes(response: Response): Promise<Buffer | null> {
  if (!response.ok || !response.body) { if(response.body) await response.body.cancel(); return null; }
  const length = Number(response.headers.get("content-length") || "0");
  if (length > MAX_MEDIA_BYTES) { await response.body.cancel(); return null; }
  const reader = response.body.getReader();
  const chunks: Buffer[] = []; let size = 0;
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_MEDIA_BYTES) { await reader.cancel(); return null; }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks,size);
  } finally { reader.releaseLock(); }
}
async function r2Fetch(config: Config, method: "GET"|"PUT", key: string, body: Buffer | undefined, transport: Transport) {
  const signed = signR2(config,method,key,body,new Date());
  return transport(signed.url,{method,headers:signed.headers,body:body?new Uint8Array(body):undefined,
    cache:"no-store",redirect:"error",signal:AbortSignal.timeout(3500)});
}
export async function readR2(key: string, env: Env = process.env, transport: Transport = fetch): Promise<Buffer|null> {
  const config = r2Config(env);
  if (!config || !validMediaKey(key)) return null;
  try {
    const bytes = await boundedBytes(await r2Fetch(config,"GET",key,undefined,transport));
    return bytes && validMediaBytes(key,bytes) ? bytes : null;
  } catch { return null; }
}
export async function mirrorR2(key: string, bytes: Buffer, env: Env = process.env, transport: Transport = fetch): Promise<boolean> {
  const config = r2Config(env);
  if (env.DFL_R2_MEDIA_ENABLED !== "true" || !config || !validMediaBytes(key,bytes)) return false;
  try {
    const put = await r2Fetch(config,"PUT",key,bytes,transport);
    if (put.body) await put.body.cancel();
    if (!put.ok && put.status !== 412) return false;
    const verified = await readR2(key,env,transport);
    return !!verified && sha(verified) === sha(bytes);
  } catch { return false; }
}
export function backupMediaUrl(key: string): string {
  if (!validMediaKey(key)) throw Error("MEDIA_KEY_INVALID");
  return RAW_BASE + MEDIA_BACKUP_BRANCH + "/public/img/" + mirrorKey(key);
}
export async function readPublicMedia(key: string, env: Env = process.env, transport: Transport = fetch): Promise<{bytes:Buffer;source:"r2"|"github"}|null> {
  if (!validMediaKey(key)) return null;
  let primary = env.DFL_R2_MEDIA_ENABLED === "true" ? await readR2(key,env,transport) : null;
  // Canonical raw campaign references remain readable by all earlier releases.
  if(!primary&&env.DFL_R2_MEDIA_ENABLED==="true"&&key.startsWith("campaign/"))primary=await readR2("banners/"+key.slice(9),env,transport);
  if (primary) return {bytes:primary,source:"r2"};
  // Fixed repository/branch; no client supplied origin, redirects or arbitrary key.
  try {
    const response = await transport(backupMediaUrl(key),{
      cache:"no-store",redirect:"error",signal:AbortSignal.timeout(3500)});
    const bytes = await boundedBytes(response);
    return bytes && validMediaBytes(key,bytes) ? {bytes,source:"github"} : null;
  } catch { return null; }
}

/** Only advertise the resilient URL after both origins return the exact uploaded bytes. */
export async function certifyMirror(key: string, bytes: Buffer, legacyUrl: string, env: Env = process.env, transport: Transport = fetch): Promise<boolean> {
  if (env.DFL_R2_MEDIA_ENABLED !== "true" || !r2Config(env) || !validMediaBytes(key,bytes)) return false;
  const canonical = backupMediaUrl(key);
  if (legacyUrl !== canonical) return false;
  try {
    const copy = await boundedBytes(await transport(canonical,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(3500)}));
    if (!copy || sha(copy)!==sha(bytes)) return false;
    return await mirrorR2(key,bytes,env,transport);
  } catch { return false; }
}

/** Production mode is fail-closed: never publish a reference without two verified copies.
 * The fallback branch is fixed and deliberately does not contain application code. */
export async function storeRedundantMedia(key: string, bytes: Buffer, env: Env = process.env, transport: Transport = fetch): Promise<{ok:true;url:string;reused:boolean}|{ok:false;error:string}> {
  if (env.DFL_R2_MEDIA_ENABLED !== "true" || !r2Config(env) || !env.DFL_GITHUB_TOKEN?.trim()) return {ok:false,error:"MEDIA_STORAGE_NOT_CONFIGURED"};
  if (!validMediaBytes(key,bytes)) return {ok:false,error:"MEDIA_IMAGE_INVALID"};
  const cdn=env.DFL_R2_CDN_ENABLED==="true"?configuredCdnOrigin(env):null;
  if(env.DFL_R2_CDN_ENABLED==="true"&&!cdn)return {ok:false,error:"MEDIA_CDN_NOT_CONFIGURED"};
  const url = "https://api.github.com/repos/alefe-redes-computadores/da-familia-lanches-v2/contents/public/img/"+mirrorKey(key);
  const headers = {Accept:"application/vnd.github+json",Authorization:"Bearer "+env.DFL_GITHUB_TOKEN.trim(),"X-GitHub-Api-Version":"2022-11-28"};
  const request = (method:"GET"|"PUT") => transport(url+(method==="GET"?"?ref="+MEDIA_BACKUP_BRANCH:""),{
    method,headers:{...headers,...(method==="PUT"?{"Content-Type":"application/json"}:{})},
    body:method==="PUT"?JSON.stringify({message:"media: add "+key+" [skip ci]",content:bytes.toString("base64"),branch:MEDIA_BACKUP_BRANCH}):undefined,
    cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000),
  });
  try {
    const check = await request("GET");
    const reused = check.ok;
    const status = check.status;
    if(check.body) await check.body.cancel();
    if (!reused) {
      if(status!==404) return {ok:false,error:"MEDIA_BACKUP_UNAVAILABLE"};
      const saved = await request("PUT");
      const accepted = saved.ok || saved.status===409 || saved.status===422;
      if(saved.body) await saved.body.cancel();
      if(!accepted) return {ok:false,error:"MEDIA_BACKUP_WRITE_FAILED"};
    }
    // Raw delivery verification also handles a concurrent immutable writer.
    const canonical = backupMediaUrl(key);
    if (!await certifyMirror(key,bytes,canonical,env,transport)) return {ok:false,error:"MEDIA_REDUNDANCY_UNVERIFIED"};
    if(cdn){
      const cdnUrl=cdn+"/"+key;
      try{
        const response=await transport(cdnUrl,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000)});
        const type=response.headers.get("content-type")||"",cache=response.headers.get("cache-control")||"";
        const actual=await boundedBytes(response);
        if(!actual||!validMediaBytes(key,actual)||!/^image\/webp(?:;|$)/i.test(type)||!/(?:^|,\s*)max-age=31536000(?:,|$)/i.test(cache)||!/(?:^|,\s*)immutable(?:,|$)/i.test(cache))return {ok:false,error:"MEDIA_CDN_UNVERIFIED"};
      }catch{return {ok:false,error:"MEDIA_CDN_UNVERIFIED"}}
      return {ok:true,url:cdnUrl,reused};
    }
    return {ok:true,url:canonical,reused};
  } catch { return {ok:false,error:"MEDIA_BACKUP_UNAVAILABLE"}; }
}
