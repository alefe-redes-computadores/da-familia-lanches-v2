'use strict';
// Explicit maintenance CLI: isolated private bucket, encrypted bytes only, no public endpoint.
const crypto=require("node:crypto"),{encrypt,decrypt,keyFromEnv,readBounded,writeExclusive,MAX}=require("./dfl-private-backup-envelope.cjs");
const BUCKET="dfl-private-backups",PREFIX="backups/dfl/";
const KEY=/^backups\/dfl\/[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}\.dflbkp$/;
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
async function readCipher(c,key,transport){
 const r=await request(c,"GET",key,undefined,transport);
 if(!r.ok||!r.body){if(r.body)await r.body.cancel();throw Error("PRIVATE_BACKUP_READ_FAILED")}
 const reader=r.body.getReader();const chunks=[];let length=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>MAX+36){await reader.cancel();throw Error("PRIVATE_BACKUP_TOO_LARGE")}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}
 const out=Buffer.concat(chunks,length);if(sha(out)!==key.slice(-71,-7))throw Error("PRIVATE_BACKUP_HASH_MISMATCH");return out;
}
async function upload(plaintext,secret,env=process.env,transport=fetch,now=new Date()){
 const c=config(env),cipher=encrypt(plaintext,secret),stamp=now.toISOString().replace(/[:-]|\.\d{3}/g,""),key=PREFIX+stamp+"-"+sha(cipher)+".dflbkp";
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
module.exports={config,sign,upload,restore};
if(require.main===module)main().catch(()=>{console.error("DFL_PRIVATE_R2_OPERATION_FAILED");process.exitCode=1});
