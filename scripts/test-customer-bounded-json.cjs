'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),m={exports:{}};
new Function('module','exports',ts.transpileModule(fs.readFileSync('src/lib/server/readBoundedJson.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports);
const read=m.exports.readBoundedJson;
const request=(body,headers={'content-type':'application/json'})=>new Request('https://fixture.invalid',{method:'POST',headers,body,...(body instanceof ReadableStream?{duplex:'half'}:{})});
(async()=>{
 assert.deepEqual(await read(request('{"optIn":true}'),32),{ok:true,value:{optIn:true}});
 assert.equal((await read(request('{"x":'),32)).status,400);
 assert.equal((await read(request('null',{'content-type':'text/plain'}),32)).status,415);
 assert.equal((await read(request('x',{'content-type':'application/json','content-length':'5000'}),32)).status,413);
 assert.equal((await read(request('"áááá"'),8)).status,413);
 let cancelled=false;const stream=new ReadableStream({pull(c){c.enqueue(new Uint8Array(32));},cancel(){cancelled=true;}});
 assert.equal((await read(request(stream),40)).status,413);assert.equal(cancelled,true);
 assert.equal((await read(request(new Uint8Array([0xff])),32)).status,400);
 for(const file of ['src/app/api/customer/email-preferences/route.ts','src/app/api/customer/push/route.ts']){const src=fs.readFileSync(file,'utf8');assert.match(src,/await readBoundedJson/);assert.doesNotMatch(src,/await req\.text\(\)/);}
 console.log('CUSTOMER_BOUNDED_JSON_PASS: byte limits, streaming cancel, content type, UTF8 and malformed body');
})().catch(e=>{console.error(e);process.exitCode=1});
