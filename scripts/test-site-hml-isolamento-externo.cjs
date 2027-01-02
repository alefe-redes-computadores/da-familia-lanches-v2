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
api.hydratePublicCatalog({payload,servedAt:Date.now()-60_000});
assert.equal(api.readPublicCatalog().stale,true,'página antiga não vira verdade atual');
assert(fs.readFileSync('src/app/page.tsx','utf8').includes('force-dynamic'),'cardápio lido a cada visita');
// Gate permanente (AGENTS.md): nada que nasce na homologação chega à produção.
assert.equal(guard.isExternalDestination('https://da-familia-lanches.firebaseapp.com/x',origin),true,'login de produção fora');
assert.equal(guard.mayShareInHml({url:origin+'/produto/x'},origin),true);
assert.equal(guard.mayShareInHml({text:'Pedido 123, Rua X'},origin),false,'texto solto não é compartilhado');
assert.equal(guard.mayShareInHml({url:'https://dafamilialanches.com.br'},origin),false);
const egress=load('src/lib/hmlEgress.ts');
for(const [url,method] of [['https://bwggczkzsqcdeayyysmx.supabase.co/functions/v1/dfl-messaging-ingest','POST'],['https://bwggczkzsqcdeayyysmx.supabase.co/x','GET'],['https://dafamilialanches.com.br/api/x','POST'],['https://admin.dafamilialanches.com.br/admin','GET'],['https://media.dafamilialanches.com.br/a.webp','PUT'],['https://api.github.com/repos/a/b/contents/x','PUT'],['https://api.resend.com/emails','POST'],['https://dfl-entregas.vercel.app/api/integration/events','POST'],['https://graph.facebook.com/v1','POST'],['https://x.r2.cloudflarestorage.com/a','PUT']])
  assert.equal(egress.hmlAllowsRequest(url,method),false,'saída bloqueada '+method+' '+url);
for(const [url,method] of [['https://dfl-entregas-tracking-hml.vercel.app/api/integration/events','POST'],['https://firestore.googleapis.com/v1/x','POST'],['https://oauth2.googleapis.com/token','POST'],['https://media.dafamilialanches.com.br/a.webp','GET'],['https://api.github.com/repos/a/b/releases','GET'],['http://127.0.0.1:8080/x','POST'],['https://messaging.hml.invalid/x','POST']])
  assert.equal(egress.hmlAllowsRequest(url,method),true,'saída necessária '+method+' '+url);
assert.equal(egress.hmlAllowsRequest('https://cache.vercel.example/x','POST',new Set(['cache.vercel.example'])),true,'cache da plataforma');
assert.equal(egress.hmlAllowsRequest('https://iad1.suspense-cache.vercel-infra.com/v1/suspense-cache/x','POST'),true,'cache de dados da plataforma');
for(const url of ['https://suspense-cache.vercel-infra.com.example.com/x','https://api.vercel-infra.com/x','https://a.b.suspense-cache.vercel-infra.com/x'])
  assert.equal(egress.hmlAllowsRequest(url,'POST'),false,'só o cache é liberado: '+url);
let sent=0;const target={fetch:async()=>{sent++;return 'ok';}};
assert.equal(egress.installHmlEgressGuard({},target),false,'produção intacta');
assert.equal(egress.installHmlEgressGuard({NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION:'1'},target),true);
assert(fs.readFileSync('src/instrumentation.ts','utf8').includes('installHmlEgressGuard(process.env'),'barreira ligada quando o servidor sobe');
const contact=(hml)=>{const c=load('src/lib/businessContact.ts',{'@/lib/buildInfo':{IS_HML:hml}});c.setLiveContact({whatsappUrl:'https://wa.me/5534999999999'});return c.businessWhatsAppUrl();};
assert.match(contact(true),/\.invalid\//,'contato real salvo no teste não é usado');
assert.equal(contact(false),'https://wa.me/5534999999999');
const worker=(host,search)=>{let config=null;const self={location:{hostname:host,href:'https://'+host+'/admin-sw.js'+search,origin:'https://'+host},addEventListener(){}};
  new Function('self','importScripts','firebase','caches',fs.readFileSync('public/admin-sw.js','utf8'))(self,()=>{},{initializeApp:c=>{config=c;},messaging:()=>({onBackgroundMessage(){}})},{});return config;};
assert.equal(worker('admin.dafamilialanches.com.br','').projectId,'da-familia-lanches','produção igual');
assert.equal(worker('dfl-site-tracking-hml.vercel.app',''),null,'teste sem configuração não liga avisos');
assert.equal(worker('dfl-site-tracking-hml.vercel.app','?apiKey=a&authDomain=b&projectId=dfl-finance&messagingSenderId=c&appId=d').projectId,'dfl-finance');
(async()=>{await assert.rejects(target.fetch('https://bwggczkzsqcdeayyysmx.supabase.co/x',{method:'POST'}),/HML_EGRESS_BLOCKED/);assert.equal(await target.fetch('https://firestore.googleapis.com/x'),'ok');assert.equal(sent,1);console.log('ok barreira do servidor');})().catch(e=>{console.error(e);process.exit(1);});
console.log('ok isolamento externo e cardápio inicial');

// Centro de Homologação: alcançável pelo painel autenticado só na homologação; o cliente não ganha atalho.
{
  const fs2 = require("node:fs"), path2 = require("node:path");
  assert.match(fs2.readFileSync("src/components/admin/ManagementDirectory.tsx", "utf8"), /NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION === "1" \? \[\["homologacao"/, "entrada condicionada à homologação");
  const walk = (dir) => fs2.readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path2.join(dir, e.name)) : [path2.join(dir, e.name)]);
  const linked = walk("src/components").concat(walk("src/app")).filter((file) => /\.tsx$/.test(file) && /(href=|assign\(|push\()\{?["']\/hml/.test(fs2.readFileSync(file, "utf8")));
  assert.deepEqual(linked, ["src/app/admin/page.tsx"], "só o painel leva ao Centro");
  console.log("OK Centro de Homologação só pelo painel autenticado");
}
