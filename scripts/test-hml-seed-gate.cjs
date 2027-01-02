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
const orders=docs.filter(d=>d.path.startsWith('Pedidos/'));assert(orders.every(o=>/^Pedidos\/HML-\d+$/.test(o.path)));
// Um dono, um nome e um telefone: a conta de teste nunca recebe pedido em nome de outra pessoa.
const owners=new Map();for(const o of orders){const k=o.data.userId,v=o.data.userName+'|'+o.data.userPhone;assert(!owners.has(k)||owners.get(k)===v,'mesmo dono com identidades diferentes');owners.set(k,v);}
assert.equal(new Set(owners.values()).size,owners.size,'donos diferentes não dividem identidade');assert(owners.size>=3,'há pedidos de outras contas para conferir isolamento');
const mine=orders.filter(o=>o.data.userId==='uid-teste-123');assert.equal(new Set(mine.map(o=>o.data.status)).size,7,'a conta de teste continua com todos os estados');
assert(new Set(orders.map(o=>o.data.tipoEntrega)).size>=2&&new Set(orders.map(o=>o.data.metodoPagamento)).size>=3&&new Set(orders.map(o=>o.data.status)).size>=5,'variedade de pedidos');
assert(docs.filter(d=>d.path.startsWith('Cupons/')).length>=5,'cupons válidos e de erro');
assert(P.validUid('abc123_-XY')&&!P.validUid('a/b')&&!P.validUid('x'));
// Cenário "cupom futuro" não envelhece: o fictício intocado que já começou volta ao futuro; escolha feita no Admin fica.
const d0=86400000,fake={hmlSynthetic:true};
const futuro=docs.find(d=>d.path==='Cupons/HMLFUTURO').data;assert(futuro.inicio.__ms-now>=300*d0,'futuro continua futuro durante a homologação');
assert.equal(P.agedFutureCoupon(fake,now-d0,now),now+P.FUTURE_COUPON_DAYS*d0,'o que já começou é renovado');
assert.equal(P.agedFutureCoupon(fake,now+200*d0,now),null,'o que ainda está longe não muda');
assert.equal(P.agedFutureCoupon({...fake,startsAt:1},now-d0,now),null,'data escolhida no Admin fica');
assert.equal(P.agedFutureCoupon({},now-d0,now),null,'cupom não fictício nunca é tocado');
const route=fs.readFileSync('src/app/api/internal/hml-seed/route.ts','utf8');
assert(route.indexOf('hmlBuildEnabled(env())')<route.indexOf('verifyIdToken'),'rota inexistente (404) antes de qualquer autenticação');
assert(route.indexOf('hmlSeedGate(')<route.indexOf('adminDb.'),'gate completo antes de qualquer acesso ao banco');
assert(/mayResetJourney\(customerUid/.test(route)&&route.includes('ACCOUNT_NOT_REGISTERED'),'reset/seed só para conta cadastrada');
assert(route.includes('isAdminEmail')&&route.includes("'NOT_FOUND'"));
assert(!/integration_|fetch\(|relay|outbox|messag/i.test(route.replace(/FORBIDDEN_WRITE_PREFIXES/g,'')),'rota sem integrações');
assert.equal(P.hmlBuildEnabled({}),false);assert.equal(P.hmlBuildEnabled({DFL_HML_SEED_ENABLED:'1'}),false);assert.equal(P.hmlBuildEnabled({DFL_HML_SEED_ENABLED:'1',NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION:'1'}),true);
assert.equal(P.mayResetJourney('abc123',new Set()),false,'UID isolado não autoriza');assert.equal(P.mayResetJourney('abc123',new Set(['abc123'])),true);
assert(P.maskEmail('fulano@exemplo.invalid').startsWith('fu***@')&&!P.maskEmail('fulano@exemplo.invalid').includes('fulano'));
assert(P.SCENARIOS.length>=5);
// Firebase do navegador: produção por padrão; homologação só identificada; nunca cai em produção.
const sel=(()=>{const m2={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/firebaseConfigSelect.ts','utf8'),{compilerOptions:{module:'commonjs',target:'es2020'}}).outputText,{module:m2,exports:m2.exports});return m2.exports.selectFirebaseConfig})();
const prod={apiKey:'p',authDomain:'da-familia-lanches.firebaseapp.com',projectId:'da-familia-lanches',appId:'p'};
assert.equal(sel(prod,{}).projectId,'da-familia-lanches','sem marca HML: produção intacta');
assert.equal(sel(prod,{NEXT_PUBLIC_FIREBASE_PROJECT_ID:'dfl-finance',NEXT_PUBLIC_FIREBASE_API_KEY:'k',NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN:'d',NEXT_PUBLIC_FIREBASE_APP_ID:'a'}).projectId,'da-familia-lanches','variáveis sem a marca HML são ignoradas');
const hmlEnv={NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION:'1',NEXT_PUBLIC_FIREBASE_API_KEY:'k',NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN:'dfl-finance.firebaseapp.com',NEXT_PUBLIC_FIREBASE_PROJECT_ID:'dfl-finance',NEXT_PUBLIC_FIREBASE_APP_ID:'a'};
assert.equal(sel(prod,hmlEnv).projectId,'dfl-finance');
assert.notEqual(sel(prod,{...hmlEnv,NEXT_PUBLIC_FIREBASE_PROJECT_ID:'da-familia-lanches'}).projectId,'da-familia-lanches','HML nunca usa produção');
assert.notEqual(sel(prod,{...hmlEnv,NEXT_PUBLIC_FIREBASE_API_KEY:''}).projectId,'da-familia-lanches','config incompleta falha fechada');
assert(fs.readFileSync('src/lib/firebaseAuth.ts','utf8').includes('selectFirebaseConfig('),'firebaseAuth usa o seletor');
const page=fs.readFileSync('src/app/hml/page.tsx','utf8');assert(page.includes('notFound()')&&page.includes('DFL_HML_SEED_ENABLED'),'centro inexistente fora da HML');
{const css=fs.readFileSync('src/components/hml/HmlCenter.module.css','utf8'),cmp=fs.readFileSync('src/components/hml/HmlCenter.tsx','utf8'),rt2=fs.readFileSync('src/app/api/internal/hml-seed/route.ts','utf8');
 assert(/\.page\{[^}]*background:#faf9f5/.test(css)&&/\.page h1\{[^}]*color:#191916/.test(css),'contraste do Centro independente do tema');
 assert(!/version\?\.env/.test(cmp)&&cmp.includes('Homologação isolada (HML)'),'ambiente identificado como HML, sem rótulo ambíguo');
 assert(rt2.includes('countForeign')&&cmp.includes('Documentos não fictícios'),'status mostra documentos não fictícios');}
{const cmp2=fs.readFileSync('src/components/hml/HmlCenter.tsx','utf8'),css2=fs.readFileSync('src/components/hml/HmlCenter.module.css','utf8');
 assert(cmp2.includes('DflToast')&&/tone: 'progress'/.test(cmp2)&&/tone: 'success'/.test(cmp2)&&/tone: 'error'/.test(cmp2),'ONE TOAST: progresso, sucesso e erro');
 assert(/\.toastHost\{position:fixed/.test(css2),'toast visível sem rolar a tela');}
// Grafia canônica do Site: com outra, cliente, Admin e fidelidade contam diferente.
assert(orders.every(o=>['delivery','pickup'].includes(o.data.tipoEntrega)&&['Pendente','Em Produção','Pronto','Saiu para Entrega','Finalizado','Agendado','Cancelado'].includes(o.data.status)&&o.data.itens.every(i=>i.name&&i.quantity>0&&i.price>0)),'pedidos fictícios canônicos');
// Painel factual: o estado do acompanhamento vem da configuração, e a leitura não grava nem envia nada.
{const panel=fs.readFileSync('src/lib/hmlSeed/panel.ts','utf8');
 assert(!/state: 'off', note/.test(route)&&route.includes('homologationPanels('),'o painel não fixa o acompanhamento como desligado');
 assert(panel.includes('trackingReadiness()')&&!/\.(set|update|delete|create|add)\(|fetch\(/.test(panel),'painel só lê');
 assert(!/process\.env\.[A-Z_]*(SECRET|KEY)[A-Z_]*(?!\?\.trim\(\)\))[,}]/.test(panel),'segredo nunca sai no painel');}
console.log('ok hml seed gate');

// Cardápio fictício: publicado com disponibilidade explícita e marca sintética.
{const fs2=require('fs'),ts2=require('typescript'),assert2=require('assert');
const load=(file)=>{const m={exports:{}};new Function('module','exports','require',ts2.transpileModule(fs2.readFileSync(file,'utf8'),{compilerOptions:{module:ts2.ModuleKind.CommonJS,target:ts2.ScriptTarget.ES2022}}).outputText)(m,m.exports,(id)=>load(require('path').join(require('path').dirname(file),id)+'.ts'));return m.exports;};
const docs=load('src/lib/hmlSeed/catalog.ts').buildCatalogDocs();
assert2(docs.length>=50,'cardápio completo');
assert2(docs.every(d=>/^Catalogo(Produtos|Adicionais|Categorias)\//.test(d.path)&&d.data.hmlSynthetic===true&&(d.path.startsWith('CatalogoCategorias/')||typeof d.data.disponivel==='boolean')));
// Cenários comerciais necessários à homologação: categorias, preço anterior, pausado, combo, adicionais e os três estados de ingredientes.
const products=docs.filter(d=>d.path.startsWith('CatalogoProdutos/')).map(d=>d.data);
assert2(docs.filter(d=>d.path.startsWith('CatalogoCategorias/')).length>=6&&products.some(p=>p.oldPrice>p.price)&&products.some(p=>p.disponivel===false)&&products.some(p=>p.bundleItems?.length)&&docs.some(d=>d.path.startsWith('CatalogoAdicionais/')));
// A própria regra comercial precisa aceitar as retiradas semeadas (senão a tela não as mostra).
const rem=load('src/lib/catalogRemovableIngredients.ts');
const removable=products.filter(p=>p.removableIngredients?.length);
assert2(removable.length>=5&&removable.every(p=>rem.parseCatalogRemovableIngredients(p.removableIngredients,p.detailsItems,p.category,p.bundleItems).length===p.removableIngredients.length),'retiradas válidas');
assert2(products.some(p=>p.noRemovalsAllowed)&&products.some(p=>p.detailsItems&&!p.ingredientsComplete&&!p.bundleItems),'sem retirada e ainda não revisado');
// Homologação vazia se recompõe sozinha, mas nunca sobrescreve cadastro nem um reset intencional; produção fica fora.
const boot=fs2.readFileSync('src/lib/hmlSeed/bootstrap.ts','utf8');
assert2(/hmlSeedGate\(/.test(boot)&&/cleared === true\) return false/.test(boot)&&/limit\(1\)\)\)\.empty\) return false/.test(boot)&&/!current\[i\]\.exists/.test(boot),'carga automática protegida');
const route=fs2.readFileSync('src/app/api/internal/hml-seed/route.ts','utf8');
assert2(/action === 'seed-catalog'/.test(route)&&/current\[i\]\.data\(\)\?\.\[HML_MARK\] === true/.test(route),'cadastro manual preservado');
// Homologação sem contato real nos cartazes e com o preço confirmado do Bão
assert2(products.every(p=>!/^\/img\/(combo-|promo)/.test(p.image))&&products.find(p=>p.id==='bao').price===12,'cardápio fictício sem cartaz com telefone e com o Bão a R$ 12');
const fixes=load('src/lib/hmlSeed/catalog.ts').hmlCatalogCorrections();
assert2(fixes.length>=17&&fixes.every(f=>f.path.startsWith('CatalogoProdutos/')&&f.from!==f.to),'correção cobre cartazes e preço do Bão');
assert2(/data\?\.\[HML_MARK\] !== true \|\| data\[fix\.field\] !== fix\.from/.test(require('node:fs').readFileSync('src/lib/hmlSeed/bootstrap.ts','utf8')),'edição do Admin e cadastro real nunca são sobrescritos');
console.log('ok cardapio ficticio da homologacao');}
