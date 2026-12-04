'use strict';
// Explicit maintenance CLI: isolated private bucket, encrypted bytes only, no public endpoint.
const crypto=require("node:crypto"),{encrypt,decrypt,keyFromEnv,readBounded,writeExclusive,MAX}=require("./dfl-private-backup-envelope.cjs");
const BUCKET="dfl-backup",PREFIX="backups/dfl/";
const KEY=/^backups\/dfl\/(?:manifests\/)?[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}\.dflbkp$/;
const sha=b=>crypto.createHash("sha256").update(b).digest("hex"),mac=(k,v)=>crypto.createHmac("sha256",k).update(v).digest();
function config(env=process.env){
 const endpoint=(env.DFL_PRIVATE_R2_ENDPOINT||"").trim().replace(/\/$/,""),access=(env.DFL_PRIVATE_R2_ACCESS_KEY_ID||"").trim(),secret=(env.DFL_PRIVATE_R2_SECRET_ACCESS_KEY||"").trim();
 if(env.DFL_PRIVATE_R2_BUCKET!==BUCKET||!/^https:\/\/[a-f0-9]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com$/i.test(endpoint)||!/^[a-f0-9]{32}$/i.test(access)||!/^[a-f0-9]{64}$/i.test(secret)||access===env.DFL_R2_ACCESS_KEY_ID||secret===env.DFL_R2_SECRET_ACCESS_KEY)throw Error("PRIVATE_BACKUP_CONFIG_INVALID");
 return {endpoint,access,secret};
}
function sign(c,method,key,bytes,now=new Date()){
 if(!KEY.test(key)||!["GET","PUT"].includes(method))throw Error("PRIVATE_BACKUP_KEY_INVALID");
 const url=new URL(c.endpoint+"/"+BUCKET+"/"+key),timestamp=now.toISOString().replace(/[:-]|\.\d{3}/g,""),day=timestamp.slice(0,8),payload=sha(bytes||"");
 const headers={host:url.host,"x-amz-content-sha256":payload,"x-amz-date":timestamp};
 if(method==="PUT")Object.assign(headers,{"cache-control":"private, no-store","content-type":"application/octet-stream","if-none-match":"*"});
 const names=Object.keys(headers).sort(),signed=names.join(";"),canonical=[method,url.pathname,"",names.map(n=>n+":"+headers[n]+"\n").join(""),signed,payload].join("\n"),scope=day+"/auto/s3/aws4_request";
 const signature=mac(mac(mac(mac(mac("AWS4"+c.secret,day),"auto"),"s3"),"aws4_request"),["AWS4-HMAC-SHA256",timestamp,scope,sha(canonical)].join("\n")).toString("hex");
 return {url:url.href,headers:{...headers,authorization:"AWS4-HMAC-SHA256 Credential="+c.access+"/"+scope+", SignedHeaders="+signed+", Signature="+signature}};
}
async function request(c,method,key,bytes,transport){const s=sign(c,method,key,bytes);return transport(s.url,{method,headers:s.headers,body:bytes?new Uint8Array(bytes):undefined,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(90000)})}
async function readCipherOnce(c,key,transport){
 const r=await request(c,"GET",key,undefined,transport);
 if(!r.ok){if(r.body)await r.body.cancel().catch(()=>{});const e=Error("PRIVATE_BACKUP_HTTP_"+r.status);e.retryable=[408,429,500,502,503,504].includes(r.status);throw e;}
 if(!r.body)throw Error("PRIVATE_BACKUP_EMPTY_BODY");
 const reader=r.body.getReader();const chunks=[];let length=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>MAX+36){await reader.cancel();throw Error("PRIVATE_BACKUP_TOO_LARGE")}chunks.push(Buffer.from(value))}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
 const out=Buffer.concat(chunks,length);if(sha(out)!==key.slice(-71,-7))throw Error("PRIVATE_BACKUP_HASH_MISMATCH");return out;
}
// R17: bounded retries for idempotent reads only. Never retry a corrupt ciphertext,
// authentication failure, invalid config, oversized data, or a PUT.
const transientCodes=new Set(["ECONNRESET","ECONNREFUSED","EPIPE","ETIMEDOUT","EAI_AGAIN","ENETUNREACH","EHOSTUNREACH","UND_ERR_SOCKET","UND_ERR_CONNECT_TIMEOUT","UND_ERR_HEADERS_TIMEOUT","UND_ERR_BODY_TIMEOUT","UND_ERR_RES_CONTENT_LENGTH_MISMATCH"]);
function readFailure(e){
 if(e?.retryable===true&&/^PRIVATE_BACKUP_HTTP_(408|429|500|502|503|504)$/.test(e.message))return {retry:true,reason:e.message};
 if(e?.name==="TimeoutError")return {retry:true,reason:"NETWORK_TIMEOUT"};
 const code=e?.cause?.code??e?.code;
 if(transientCodes.has(code))return {retry:true,reason:code};
 if(e?.cause instanceof AggregateError&&e.cause.errors.length&&e.cause.errors.every(x=>transientCodes.has(x?.code)))return {retry:true,reason:"NETWORK_AGGREGATE"};
 return {retry:false,reason:/^PRIVATE_BACKUP_[A-Z0-9_]{1,80}$/.test(e?.message??"")?e.message:"UNCLASSIFIED"};
}
// R17.3: independent libcurl HTTP/1.1 GET path, bounded 2 MiB ranges.
// No authorization headers in argv, disk, stdout or journal. No PUT retries.
const {spawnSync}=require("node:child_process");
const RANGE=2*1024*1024,HEADER_LIMIT=65536;
function rangeError(reason,retry=false){const e=Error(reason);e.rangeRetry=retry;return e;}
function parseCurlResponse(out){
 if(!Buffer.isBuffer(out))throw rangeError("RANGE_RESPONSE");
 const end=out.indexOf("\r\n\r\n");
 if(end<0||end>HEADER_LIMIT)throw rangeError("RANGE_HEADERS");
 const lines=out.subarray(0,end).toString("ascii").split("\r\n");
 const status=/^HTTP\/1\.[01] ([0-9]{3})(?: .*)?$/.exec(lines.shift()||"");
 if(!status)throw rangeError("RANGE_STATUS");
 const n=Number(status[1]);
 if(n!==206&&n!==200)throw rangeError("RANGE_HTTP_"+n,[408,429,500,502,503,504,520,521,522,523,524,525,526,527].includes(n));
 const headers=Object.create(null);
 for(const line of lines){
  const i=line.indexOf(":");if(i<1)throw rangeError("RANGE_HEADERS");
  const k=line.slice(0,i).toLowerCase();
  if(k==="content-range"||k==="content-length"||k==="content-encoding"){
   if(k in headers)throw rangeError("RANGE_DUPLICATE_HEADER");
   headers[k]=line.slice(i+1).trim();
  }
 }
 if(headers["content-encoding"]&&headers["content-encoding"].toLowerCase()!=="identity")throw rangeError("RANGE_ENCODING");
 const body=out.subarray(end+4);
 if(body.length<1||body.length>RANGE)throw rangeError("RANGE_SIZE");
 if(headers["content-length"]!==undefined&&headers["content-length"]!==String(body.length))throw rangeError("RANGE_LENGTH");
 return {status:n,headers,body};
}
function curlRange(c,key,start,end,spawn=spawnSync){
 const s=sign(c,"GET",key,undefined);
 // Values originate from validated private endpoint and SigV4 signer.
 const pairs=Object.entries({...s.headers,range:"bytes="+start+"-"+end,"accept-encoding":"identity"});
 const quote=x=>{if(typeof x!=="string"||/[\r\n"\\]/.test(x))throw rangeError("RANGE_CONFIG");return '"'+x+'"';};
 const conf=["url = "+quote(s.url),...pairs.map(([k,v])=>"header = "+quote(k+": "+v))].join("\n")+"\n";
 const result=spawn("/usr/bin/curl",["-q","--config","-","--http1.1","--noproxy","*","--proto","=https","--silent","--show-error","--include","--connect-timeout","12","--max-time","60","--max-filesize",String(RANGE)],{input:conf,env:{PATH:"/usr/bin:/bin",LC_ALL:"C"},maxBuffer:RANGE+HEADER_LIMIT+4096,timeout:68000,windowsHide:true});
 if(result.error){
  const code=result.error.code;
  throw rangeError(code==="ETIMEDOUT"?"RANGE_PROCESS_TIMEOUT":"RANGE_PROCESS_ERROR",code==="ETIMEDOUT");
 }
 if(result.status!==0)throw rangeError("RANGE_CURL_"+(Number.isInteger(result.status)?result.status:"SIGNAL"),[5,6,7,18,28,52,55,56,92].includes(result.status));
 return parseCurlResponse(result.stdout);
}
async function readCipherRanges(c,key,runner=curlRange,delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 let start=0,total=null;const parts=[];
 while(total===null||start<total){
  const end=total===null?start+RANGE-1:Math.min(start+RANGE-1,total-1);
  let response;
  for(let attempt=1;attempt<=3;attempt++){
   try{response=await runner(c,key,start,end);break;}
   catch(e){
    const reason=/^RANGE_[A-Z0-9_]+$/.test(e?.message||"")?e.message:"RANGE_UNEXPECTED";
    if(!e?.rangeRetry||attempt===3){console.error("DFL_R2_RANGE_FAILED offset="+start+" attempt="+attempt+" reason="+reason);throw e;}
    console.error("DFL_R2_RANGE_RETRY offset="+start+" attempt="+attempt+" reason="+reason);
    await delay(attempt===1?2000:5000);
   }
  }
  if(!response||!Buffer.isBuffer(response.body))throw rangeError("RANGE_RESPONSE");
  const {status,headers,body}=response;
  if(status===200){
   if(start!==0||total!==null||headers["content-range"]!==undefined||body.length>RANGE||body.length<36)throw rangeError("RANGE_UNEXPECTED_200");
   total=body.length;
  }else if(status===206){
   const m=/^bytes ([0-9]+)-([0-9]+)\/([0-9]+)$/.exec(headers["content-range"]||"");
   if(!m)throw rangeError("RANGE_CONTENT_RANGE");
   const [from,to,length]=m.slice(1).map(Number);
   if(![from,to,length].every(Number.isSafeInteger)||length<36||length>MAX+36||from!==start||to!==Math.min(end,length-1)||body.length!==to-from+1||(total!==null&&length!==total))throw rangeError("RANGE_CONTENT_RANGE");
   total=length;
  }else throw rangeError("RANGE_STATUS");
  if(body.length<1||body.length>RANGE||start+body.length>total)throw rangeError("RANGE_SIZE");
  parts.push(body);start+=body.length;
 }
 const out=Buffer.concat(parts,total);
 if(sha(out)!==key.slice(-71,-7))throw Error("PRIVATE_BACKUP_HASH_MISMATCH");
 console.error("DFL_R2_RANGE_VERIFIED bytes="+out.length+" parts="+parts.length);
 return out;
}
async function restoreRange(key,secret,env=process.env,runner=curlRange,delay){
 const c=config(env);if(!KEY.test(key))throw Error("PRIVATE_BACKUP_KEY_INVALID");
 return decrypt(await readCipherRanges(c,key,runner,delay),secret);
}
async function readCipher(c,key,transport){
 for(let attempt=1;attempt<=3;attempt++){
  try{return await readCipherOnce(c,key,transport);}
  catch(e){
   const f=readFailure(e);
   if(f.retry&&transport===fetch){console.error("DFL_R2_GET_RANGE_FALLBACK reason="+f.reason);return readCipherRanges(c,key);}
   if(!f.retry||attempt===3){console.error("DFL_R2_GET_FAILED attempt="+attempt+" reason="+f.reason);throw e;}
   console.error("DFL_R2_GET_RETRY attempt="+attempt+" reason="+f.reason);
   await new Promise(resolve=>setTimeout(resolve,attempt===1?2000:5000));
  }
 }
 throw Error("PRIVATE_BACKUP_RETRY_EXHAUSTED");
}
async function upload(plaintext,secret,env=process.env,transport=fetch,now=new Date()){
 const c=config(env),cipher=encrypt(plaintext,secret),stamp=now.toISOString().replace(/[:-]|\.\d{3}/g,""),key=(env.DFL_BACKUP_OBJECT_KIND==="manifest"?PREFIX+"manifests/":PREFIX)+stamp+"-"+sha(cipher)+".dflbkp";
 const r=await request(c,"PUT",key,cipher,transport);
 if(r.body)await r.body.cancel();
 if(!r.ok&&r.status!==412)throw Error("PRIVATE_BACKUP_WRITE_FAILED");
 const saved=await readCipher(c,key,transport),restored=decrypt(saved,secret);
 try{if(!saved.equals(cipher)||!restored.equals(plaintext))throw Error("PRIVATE_BACKUP_VERIFY_FAILED")}finally{restored.fill(0)}
 return {key,encryptedBytes:cipher.length};
}
async function restore(key,secret,env=process.env,transport=fetch){const c=config(env);if(!KEY.test(key))throw Error("PRIVATE_BACKUP_KEY_INVALID");return decrypt(await readCipher(c,key,transport),secret)}
async function main(){const [mode,a,b]=process.argv.slice(2);if((mode==="upload"&&(!a||b))||(mode==="restore"&&(!a||!b))||!["upload","restore"].includes(mode))throw Error("PRIVATE_BACKUP_USAGE");const secret=keyFromEnv();try{
 if(mode==="upload"){const source=readBounded(a,MAX);try{const result=await upload(source,secret);console.log("DFL_PRIVATE_BACKUP_VERIFIED",result.key,result.encryptedBytes)}finally{source.fill(0)}}
 else{const plaintext=await restore(a,secret);try{writeExclusive(b,plaintext);console.log("DFL_PRIVATE_RESTORE_VERIFIED",plaintext.length)}finally{plaintext.fill(0)}}
 }finally{secret.fill(0)}}
module.exports={config,sign,upload,restore,restoreRange,_rangeTest:{parseCurlResponse,curlRange,readCipherRanges}};
if(require.main===module)main().catch(()=>{console.error("DFL_PRIVATE_R2_OPERATION_FAILED");process.exitCode=1});
