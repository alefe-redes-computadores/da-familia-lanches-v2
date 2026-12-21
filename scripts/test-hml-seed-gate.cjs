// Seed/reset da homologação: bloqueado por padrão, só no Firebase de homologação, sem integrações produtivas, só dados sintéticos.
const fs=require('fs'),assert=require('assert'),ts=require('typescript'),vm=require('vm');
const src=fs.readFileSync('src/lib/hmlSeed/policy.ts','utf8');
const js=ts.transpileModule(src,{compilerOptions:{module:'commonjs',target:'es2020'}}).outputText;
const m={exports:{}};vm.runInNewContext(js,{module:m,exports:m.exports});const P=m.exports;
const ok={DFL_HML_SEED_ENABLED:'1',NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION:'1',NEXT_PUBLIC_FIREBASE_PROJECT_ID:'dfl-finance'};
assert.equal(P.hmlSeedGate({},'dfl-finance').allowed,false,'padrão: bloqueado');
assert.equal(P.hmlSeedGate(ok,'dfl-finance').allowed,true,'homologação liberada');
assert.equal(P.hmlSeedGate({...ok,DFL_HML_SEED_ENABLED:'0'},'dfl-finance').allowed,false,'flag desligada');
assert.equal(P.hmlSeedGate({...ok,DFL_HML_SEED_ENABLED:undefined},'dfl-finance').allowed,false);
assert.equal(P.hmlSeedGate({...ok,NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION:''},'dfl-finance').allowed,false,'sem marca de build HML');
assert.equal(P.hmlSeedGate({...ok,NEXT_PUBLIC_FIREBASE_PROJECT_ID:'da-familia-lanches'},'da-familia-lanches').allowed,false,'produção bloqueada');
assert.equal(P.hmlSeedGate(ok,'da-familia-lanches').allowed,false,'credencial admin de produção bloqueada');
assert.equal(P.hmlSeedGate(ok,undefined).allowed,false,'sem projeto admin identificado');
assert.equal(P.hmlSeedGate({...ok,NEXT_PUBLIC_FIREBASE_PROJECT_ID:'outro'},'outro').allowed,false,'qualquer outro projeto bloqueado');
for(const k of ['DFL_MESSAGING_INGEST_URL','NEXT_PUBLIC_SUPABASE_URL','DFL_BOT_PIX_SYNC_ENABLED','DFL_SITE_TRACKING_AUTO_WORKER_ENABLED','WHATSAPP_TOKEN','STRIPE_SECRET_KEY'])assert.equal(P.hmlSeedGate({...ok,[k]:'x'},'dfl-finance').allowed,false,'integração produtiva configurada: '+k);
assert.equal(P.hmlSeedGate({...ok,DFL_BOT_PIX_SYNC_ENABLED:'0'},'dfl-finance').allowed,true,'flag desligada não bloqueia');
const now=Date.UTC(2026,11,21);const docs=[...P.buildConfigDocs(now),...P.buildOrders(now,'uid-teste-123')];
assert(docs.length>=25,'dados suficientes');
for(const d of docs){assert.equal(d.data.hmlSynthetic,true,'marcado sintético: '+d.path);assert(!P.FORBIDDEN_WRITE_PREFIXES.some(p=>d.path.startsWith(p)),'caminho proibido '+d.path);assert(!/@(gmail|hotmail|outlook)\./i.test(JSON.stringify(d.data)),'sem e-mail real');}
const orders=docs.filter(d=>d.path.startsWith('Pedidos/'));assert(orders.every(o=>/^Pedidos\/HML-\d+$/.test(o.path)&&o.data.userId==='uid-teste-123'));
assert(new Set(orders.map(o=>o.data.tipoEntrega)).size>=2&&new Set(orders.map(o=>o.data.metodoPagamento)).size>=3&&new Set(orders.map(o=>o.data.status)).size>=5,'variedade de pedidos');
assert(docs.filter(d=>d.path.startsWith('Cupons/')).length>=5,'cupons válidos e de erro');
assert(P.validUid('abc123_-XY')&&!P.validUid('a/b')&&!P.validUid('x'));
const route=fs.readFileSync('src/app/api/internal/hml-seed/route.ts','utf8');
assert(route.indexOf('hmlSeedGate(')<route.indexOf('verifyIdToken')&&route.indexOf('hmlSeedGate(')<route.indexOf('adminDb.'),'gate antes de auth e de qualquer acesso ao banco');
assert(route.includes('isAdminEmail')&&route.includes("'NOT_FOUND'"));
assert(!/integration_|fetch\(|relay|outbox|messag/i.test(route.replace(/FORBIDDEN_WRITE_PREFIXES/g,'')),'rota sem integrações');
console.log('ok hml seed gate');
