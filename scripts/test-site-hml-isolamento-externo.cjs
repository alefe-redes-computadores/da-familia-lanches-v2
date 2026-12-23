'use strict';
// Homologação: nenhum destino externo real, e a vitrine recebe o cardápio do servidor sem tratar dado velho como atual.
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const load=(file,imports={})=>{const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>id in imports?imports[id]:require(id));return m.exports;};
const guard=load('src/lib/hmlExternalGuard.ts');
const origin='https://dfl-site-tracking-hml.vercel.app';
for(const href of ['https://wa.me/5534999999999','https://api.whatsapp.com/send?phone=1','https://www.ifood.com.br/x','tel:+553499999999','mailto:a@b.com','/ir/whats','/ir/ifood',origin+'/99food','/keeta'])assert.equal(guard.isExternalDestination(href,origin),true,'bloqueia '+href);
for(const href of ['/','/cardapio','#topo',origin+'/conta','https://accounts.google.com/o/oauth2','https://dfl-finance.firebaseapp.com/__/auth/handler'])assert.equal(guard.isExternalDestination(href,origin),false,'mantém '+href);
const shell=fs.readFileSync('src/components/layout/AppShell.tsx','utf8');
assert.equal((shell.match(/<HmlExternalGuard\s*\/>/g)||[]).length,2,'guarda na loja e no Admin');
assert.equal((shell.match(/<HmlEnvironmentStrip\s*\/>/g)||[]).length,2,'identificação na loja e no Admin');
const api=load('src/lib/publicCatalogClient.ts');
const payload={products:[{id:'a',data:{price:1}}],addons:[],categories:[],generatedAt:new Date().toISOString()};
assert.equal(api.seededPublicCatalog(null).ready,false,'sem dado do servidor, nada de preço reserva');
const fresh=api.seededPublicCatalog({payload,servedAt:Date.now()});
assert(fresh.ready&&!fresh.stale&&fresh.payload===payload);
assert.equal(api.seededPublicCatalog({payload,servedAt:Date.now()-60_000}).stale,true,'página antiga não vira verdade atual');
assert(fs.readFileSync('src/app/page.tsx','utf8').includes('force-dynamic'),'cardápio lido a cada visita');
console.log('ok isolamento externo e cardápio inicial');
