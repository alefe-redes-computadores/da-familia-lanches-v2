'use strict';
const a=require('node:assert/strict'),vm=require('node:vm');
const {patchText,HELPER}=require('./dfl-r91-put-resilience.cjs');
const fixture='const signing={"if-none-match":"*"};\nasync function upload(){\n const r=await request(c,"PUT",key,cipher,transport);\n if(r.body)await r.body.cancel();\n if(!r.ok&&r.status!==412)throw Error("PRIVATE_BACKUP_WRITE_FAILED");\n const saved=await readCipher(c,key,transport),restored=decrypt(saved,secret);\n try{if(!saved.equals(cipher)||!restored.equals(plaintext))throw Error("PRIVATE_BACKUP_VERIFY_FAILED")}finally{restored.fill(0)}\n}\nif(require.main===module)main().catch(()=>{console.error("DFL_PRIVATE_R2_OPERATION_FAILED");process.exitCode=1});';
const patched=patchText(fixture);
a(patched.includes('await r91WriteCipher(c,key,cipher,transport)'));
a(patched.includes('const saved=await readCipher(c,key,transport),restored=decrypt(saved,secret);'));
a(patched.includes('restored.equals(plaintext)'));
a.throws(()=>patchText(fixture.replace('"if-none-match"','"other"')));
a.throws(()=>patchText(fixture.replace('r.status!==412','r.status!==409')));
a.throws(()=>patchText(patched));
const c={},key='synthetic-key',cipher=Buffer.from('synthetic encrypted bytes'),transport=()=>{};
const response=status=>({status,ok:status>=200&&status<300,body:{cancel:async()=>{}}});
function make(sequence,conditional=true){
 const calls=[],logs=[],delays=[];
 const context={sign:()=>({headers:{"if-none-match":conditional?"*":""}}),request:async(...args)=>{calls.push(args);const n=sequence.shift();if(n instanceof Error)throw n;return response(n);},console:{error:m=>logs.push(m)},setTimeout};
 const api=vm.runInNewContext(HELPER+'\n({write:r91WriteCipher,reason:r91CliReason})',context);
 return {calls,logs,delays,run:()=>api.write(c,key,cipher,transport,async ms=>delays.push(ms)),reason:api.reason};
}
(async()=>{
 let x=make([503,429,200]);await x.run();a.equal(x.calls.length,3);a.deepEqual(x.delays,[2000,5000]);a(x.logs.some(l=>l.includes('PUT_RECOVERED')));
 for(const [cc,method,k,b,t] of x.calls){a.equal(cc,c);a.equal(method,'PUT');a.equal(k,key);a.equal(b,cipher);a.equal(t,transport);}
 const net=new Error('private raw error');net.cause={code:'UND_ERR_SOCKET'};
 x=make([net,412]);await x.run();a.equal(x.calls.length,2);a(!x.logs.join(' ').includes('private raw error'));
 x=make([403,200]);await a.rejects(x.run(),/PRIVATE_BACKUP_WRITE_FAILED/);a.equal(x.calls.length,1);
 x=make([500,502,504,200]);await a.rejects(x.run(),/PRIVATE_BACKUP_WRITE_FAILED/);a.equal(x.calls.length,3);
 x=make([new Error('unknown secret raw'),200]);await a.rejects(x.run(),/PRIVATE_BACKUP_WRITE_FAILED/);a.equal(x.calls.length,1);a.equal(x.reason(new Error('unknown secret raw')),'UNCLASSIFIED');
 x=make([200],false);await a.rejects(x.run(),/PRIVATE_BACKUP_CONDITIONAL_REQUIRED/);a.equal(x.calls.length,0);
 a.equal(x.reason(new Error('PRIVATE_BACKUP_HASH_MISMATCH')),'PRIVATE_BACKUP_HASH_MISMATCH');
 console.log('DFL_R91_SAME_OBJECT_RETRY_PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
