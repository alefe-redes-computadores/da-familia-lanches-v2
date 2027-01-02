'use strict';
// Conta de teste no Admin: só na homologação, identidade Google verificada, revogável; escrita e efeitos externos continuam fechados.
const fs=require('fs'),assert=require('assert'),ts=require('typescript');
const cache={};
const load=name=>{if(cache[name])return cache[name];const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync('src/lib/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>load(n.replace('@/lib/','')));return cache[name]=m.exports;};
const h=load('hmlAdmin');
const env={NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION:'1',NEXT_PUBLIC_FIREBASE_PROJECT_ID:'dfl-finance'};
assert(h.hmlAdminEnvironment(env,'dfl-finance'));
for(const [e,p] of [[{},'dfl-finance'],[env,'da-familia-lanches'],[{...env,NEXT_PUBLIC_FIREBASE_PROJECT_ID:'da-familia-lanches'},'dfl-finance'],[{...env,DFL_MESSAGING_WORKER_URL:'https://x'},'dfl-finance'],[{...env,MERCADOPAGO_TOKEN:'x'},'dfl-finance']])assert(!h.hmlAdminEnvironment(e,p),JSON.stringify([e,p]));
const ok={email:'teste@exemplo.com',email_verified:true,firebase:{sign_in_provider:'google.com'}};
assert(h.hmlAdminIdentity(ok));
for(const c of [{...ok,email_verified:false},{...ok,firebase:{sign_in_provider:'password'}},{...ok,email:''}])assert(!h.hmlAdminIdentity(c));
assert(h.hmlAdminActive({active:true})&&!h.hmlAdminActive({active:false})&&!h.hmlAdminActive(undefined)&&!h.hmlAdminActive({active:'true'}));
// rotas que gravam ou têm efeito externo continuam só para administrador permanente
const read=f=>fs.readFileSync('src/app/api/admin/'+f+'/route.ts','utf8');
// avançar pedido: liberado à conta de teste só na HML (decisão do dono, 28/12/2026), e apenas nestas duas rotas
for(const f of ['orders/accept','orders/stage'])assert(/await isOrderOperator\(claims\)/.test(read(f)),f+' usa a autoridade de operação');
for(const f of ['orders/relay','orders/revise','messaging/retry','media','catalog','push'])assert(!/isOrderOperator/.test(read(f)),f+' não avança pedido');
for(const f of ['orders/relay','orders/revise','orders/messaging-recovery','messaging/retry','media','catalog','catalog-image','visual-campaign-image','push','combo-unit-quote'])assert(!/isAdminReader/.test(read(f)),f+' não pode aceitar conta de teste');
for(const f of ['commercial-links','visual-campaigns']){const s=read(f);assert(/authenticate\(request, true\)/.test(s.slice(s.indexOf('export async function GET'),s.indexOf('export async function POST'))));assert(!/authenticate\(request, true\)/.test(s.slice(s.indexOf('export async function POST'))),f+' POST');}
// Pix: autoridade própria, restrita à homologação pela mesma conferência (mandato do dono, 29/12/2026).
for(const f of ['orders/confirm-pix','orders/pix-moment'])assert(/await isPixOperator\(actor\)/.test(read(f)),f+' usa a autoridade de Pix');
assert(/requestNotice=permanent&&synced&&notify===true&&/.test(read('orders/confirm-pix')),'conta de teste nunca dispara aviso ao cliente');
assert(/isPixOperator = \(claims[^)]*\)[^\n]*=> isAdminReader\(claims\)/.test(fs.readFileSync('src/lib/integration/server/adminReader.ts','utf8')),'Pix segue a conferência que falha fechada fora da HML');
const rules=fs.readFileSync('firestore.rules','utf8')+fs.readFileSync('storage.rules','utf8');
assert(!/hml_admins|musehomologacao/i.test(rules),'produção intacta');
assert(!/musehomologacao/i.test(fs.readFileSync('src/lib/adminAuthorization.ts','utf8')+fs.readFileSync('firestore.hml.rules','utf8')),'liberação é configurável, não fixa');
// o mesmo teste do servidor, com banco simulado
const src=ts.transpileModule(fs.readFileSync('src/lib/integration/server/adminReader.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
let registro,bloqueado=false,leituras=0;
let operador;
const reader=(()=>{const m={exports:{}};const mocks={'server-only':{},'./admin':{adminApp:{options:{projectId:'x'}},adminDb:{doc:path=>({get:async()=>{leituras++;if(path==='hml_revoked_uids/uid-teste')return{exists:bloqueado};assert.equal(path,'hml_admins/teste@exemplo.com');return{data:()=>registro};}})}},'@/lib/adminAuthorization':{isAdminEmail:e=>e==='dono@exemplo.com'},'@/lib/hmlAdmin':h};new Function('module','exports','require',src)(m,m.exports,n=>{assert(n in mocks,n);return mocks[n];});operador=m.exports.isOrderOperator;return m.exports.isAdminReader;})();
(async()=>{
  const saved={...process.env};
  const hml=()=>Object.assign(process.env,env,{FIREBASE_SERVICE_ACCOUNT_JSON:JSON.stringify({project_id:'dfl-finance'})});
  for(const k of Object.keys(process.env))if(/^DFL_|SUPABASE|WHATSAPP|STRIPE|MERCADO|ASAAS|PAGARME/i.test(k))delete process.env[k];
  registro={active:true};
  delete process.env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION;
  assert.equal(await reader(ok),false,'fora da HML');assert.equal(leituras,0,'produção nem consulta a liberação');
  assert.equal(await operador({...ok,uid:'uid-teste'}),false,'produção: conta de teste não avança pedido');
  assert.equal(await reader({email:'dono@exemplo.com'}),true,'administrador permanente preservado');
  hml();const conta={...ok,uid:'uid-teste'};assert.equal(await reader(conta),true,'liberada');assert.equal(await operador(conta),true,'liberada avança pedido na HML');
  bloqueado=true;assert.equal(await reader(conta),false,'bloqueada por UID');bloqueado=false;
  assert.equal(await reader(ok),false,'sem UID não entra');
  registro={active:false};assert.equal(await reader(conta),false,'revogada');assert.equal(await operador(conta),false,'revogada não avança');
  registro=undefined;assert.equal(await reader(conta),false,'nunca liberada');
  process.env=saved;
  console.log('ok conta de teste no Admin (só HML)');
})().catch(e=>{console.error(e);process.exit(1);});
