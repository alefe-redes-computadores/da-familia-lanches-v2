'use strict';
// Candidate generator only: no network, credentials, writes to original, or service control.
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const BASE='6c6ab1384fc9f983eef14deb57957f66b607de39558288309f25a5671fb349ac';
const HELPER=String.raw`// R9.1: retry the same conditional PUT, same ciphertext, same key.
// 412 is only accepted into the existing mandatory GET/decrypt/byte comparison.
const r91TransientCodes=new Set(["ECONNRESET","ECONNREFUSED","EPIPE","ETIMEDOUT","EAI_AGAIN","ENETUNREACH","EHOSTUNREACH","UND_ERR_SOCKET","UND_ERR_CONNECT_TIMEOUT","UND_ERR_HEADERS_TIMEOUT","UND_ERR_BODY_TIMEOUT"]);
function r91TransportFailure(e){
 const code=typeof e?.cause?.code==="string"?e.cause.code:typeof e?.code==="string"?e.code:"";
 if(e?.name==="TimeoutError")return {retry:true,reason:"NETWORK_TIMEOUT"};
 if(r91TransientCodes.has(code))return {retry:true,reason:code};
 return {retry:false,reason:"UNCLASSIFIED_TRANSPORT"};
}
async function r91WriteCipher(c,key,cipher,transport,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 if(sign(c,"PUT",key,cipher).headers["if-none-match"]!=="*")throw Error("PRIVATE_BACKUP_CONDITIONAL_REQUIRED");
 for(let attempt=1;attempt<=3;attempt++){
  let f;
  try{
   const r=await request(c,"PUT",key,cipher,transport);
   const status=r.status;
   if(r.body)await r.body.cancel().catch(()=>{});
   if(r.ok||status===412){
    if(attempt>1)console.error("DFL_R91_PUT_RECOVERED attempt="+attempt+" status="+status);
    return;
   }
   f={retry:[408,429,500,502,503,504].includes(status),reason:Number.isInteger(status)&&status>=100&&status<=599?"HTTP_"+status:"INVALID_HTTP_STATUS"};
  }catch(e){f=r91TransportFailure(e);}
  if(!f.retry||attempt===3){
   console.error("DFL_R91_PUT_FAILED attempt="+attempt+" reason="+f.reason);
   throw Error("PRIVATE_BACKUP_WRITE_FAILED");
  }
  console.error("DFL_R91_PUT_RETRY attempt="+attempt+" reason="+f.reason);
  await wait(attempt===1?2000:5000);
 }
 throw Error("PRIVATE_BACKUP_WRITE_FAILED");
}
function r91CliReason(e){
 const m=typeof e?.message==="string"?e.message:"";
 const known=new Set(["PRIVATE_BACKUP_CONFIG_INVALID","PRIVATE_BACKUP_KEY_INVALID","PRIVATE_BACKUP_WRITE_FAILED","PRIVATE_BACKUP_VERIFY_FAILED","PRIVATE_BACKUP_HASH_MISMATCH","PRIVATE_BACKUP_EMPTY_BODY","PRIVATE_BACKUP_TOO_LARGE","PRIVATE_BACKUP_RETRY_EXHAUSTED","PRIVATE_BACKUP_CONDITIONAL_REQUIRED","PRIVATE_BACKUP_USAGE","PRIVATE_BACKUP_READ_FAILED"]);
 if(known.has(m)||/^PRIVATE_BACKUP_HTTP_[1-5][0-9]{2}$/.test(m))return m;
 const f=r91TransportFailure(e);
 return f.retry?f.reason:"UNCLASSIFIED";
}
`;
function once(s,a,b,label){assert.equal(s.split(a).length,2,'R91_ANCHOR_'+label);return s.replace(a,b);}
function patchText(s){
 assert.match(s,/"if-none-match"\s*:\s*"\*"/,'conditional signing absent');
 s=once(s,'async function upload(',HELPER+'async function upload(','UPLOAD_FUNCTION');
 s=once(s,' const r=await request(c,"PUT",key,cipher,transport);\n if(r.body)await r.body.cancel();\n if(!r.ok&&r.status!==412)throw Error("PRIVATE_BACKUP_WRITE_FAILED");',' await r91WriteCipher(c,key,cipher,transport);','PUT_BLOCK');
 s=once(s,'if(require.main===module)main().catch(()=>{console.error("DFL_PRIVATE_R2_OPERATION_FAILED");process.exitCode=1});','if(require.main===module)main().catch(e=>{console.error("DFL_PRIVATE_R2_OPERATION_FAILED reason="+r91CliReason(e));process.exitCode=1});','CLI_CATCH');
 return s;
}
function generate(src,dest){
 assert.notEqual(fs.realpathSync(src),dest);
 const st=fs.lstatSync(src);assert(st.isFile()&&!st.isSymbolicLink()&&st.size<131072);
 assert(!fs.existsSync(dest)&&dest.endsWith('.cjs'));
 const raw=fs.readFileSync(src);assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),BASE,'R91_INSTALLED_HASH_DIVERGENCE');
 const patched=patchText(raw.toString('utf8'));
 fs.writeFileSync(dest,patched,{flag:'wx',mode:0o600});
 const check=spawnSync(process.execPath,['--check',dest],{stdio:'ignore',timeout:10000});
 if(check.status!==0){fs.unlinkSync(dest);throw Error('R91_CANDIDATE_SYNTAX_FAILED');}
 assert.equal(crypto.createHash('sha256').update(fs.readFileSync(src)).digest('hex'),BASE);
 console.log('DFL_R91_CANDIDATE_READY sha256='+crypto.createHash('sha256').update(patched).digest('hex'));
}
module.exports={patchText,HELPER,BASE};
if(require.main===module){try{assert.equal(process.argv.length,4);generate(process.argv[2],process.argv[3]);}catch{console.error('DFL_R91_CANDIDATE_BLOCKED');process.exitCode=1;}}
