'use strict';
// Revisar itens com um Entregas que ainda não tem a capacidade: nada é reservado, gravado ou deixado pendente.
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const load=(file,imports)=>{const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>id in imports?imports[id]:require(id));return m.exports;};
const fence=load('src/lib/integration/server/commercialRevisionFence.ts',{'server-only':{},'./config':{assertRelayRuntimeReady:()=>({targetUrl:'https://entregas.invalid/api/integration/events',requestTimeoutMs:1000,signingSecret:'x'})},'./signature':{integrationSignature:()=>'s'}});
(async()=>{
 const calls=[];const answer=status=>{global.fetch=async(url,init)=>{calls.push([String(url),init.method]);if(!status)throw Error('rede');return {status};};};
 answer(404);assert.equal(await fence.revisionFenceSupported(),false);
 answer(405);assert.equal(await fence.revisionFenceSupported(),true);
 answer(0);assert.equal(await fence.revisionFenceSupported(),true,'falha de rede não vira "sem suporte"');
 assert(calls.every(([url,method])=>method==='GET'&&url==='https://entregas.invalid/api/integration/commercial-revision-fence'),'sonda sem efeito');
 const route=fs.readFileSync('src/app/api/admin/orders/revise/route.ts','utf8');
 assert(route.indexOf('REVISION_UNSUPPORTED')<route.indexOf('tx.create(pending'),'bloqueia antes de criar pendência');
 assert(/if\(supported\)await sendRevisionFence\(fence,"release"\)/.test(route),'pendência órfã pode ser encerrada');
 const ui=fs.readFileSync('src/components/layout/AdminOrderRevision.tsx','utf8');
 assert(ui.includes('capability:true')&&ui.includes('depois da atualização do app Entregas'),'o Admin explica antes de abrir o formulário');
 console.log('ok revisar itens sem a capacidade no Entregas');
})().catch(error=>{console.error(error);process.exit(1);});
