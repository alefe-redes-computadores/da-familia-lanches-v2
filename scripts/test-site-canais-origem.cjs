'use strict';
// Rotas comerciais próprias, origem, cupom de primeira compra e respostas prontas (sem rede, sem envio).
const fs=require('fs'),assert=require('assert'),ts=require('typescript');
const cache={};
const load=name=>{if(cache[name])return cache[name];const m={exports:{}};cache[name]=m.exports;new Function('module','exports','require',ts.transpileModule(fs.readFileSync('src/lib/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>load(n.replace('@/lib/','')));return cache[name]=m.exports;};
const oc=load('officialChannels'),routes=load('channelRoutes'),links=load('commercialLinks'),coupon=load('welcomeCoupon'),replies=load('channelReplies'),schedule=load('storeSchedule');
const channels=oc.defaultChannels();
// destino: só canal externo ativo e com link
assert.equal(routes.channelDestination(channels,'keeta').url,'https://url-eu.mykeeta.com/holO5cUz');
for(const id of ['site','bao','ifood-premium','nada','__proto__'])assert.equal(routes.channelDestination(channels,id).url,null,id);
const paused=oc.normalizeOfficialChannels({channels:{keeta:{temporarilyUnavailable:true,note:'Volto já'},ifood:{enabled:false}}});
assert.deepEqual(routes.channelDestination(paused,'keeta'),{url:null,reason:'unavailable',note:'Volto já'});
assert.equal(routes.channelDestination(paused,'ifood').url,null);
// contadores: lista fechada; link de campanha não pode usar o prefixo reservado
assert(routes.isChannelStatCode('canal-de-instagram')&&routes.isChannelStatCode('canal-keeta')&&routes.isChannelStatCode('canal-de-direto'));
// rotas curtas: origem registrada e parâmetros preservados
assert.deepEqual(routes.entryRedirectPath('insta',new URLSearchParams('utm=bio&origem=direto')),{path:'/?utm=bio&origem=instagram',origin:'instagram'});
assert.equal(routes.entryRedirectPath('pedir',new URLSearchParams('')).path,'/?origem=direto');
assert.equal(routes.entryRedirectPath('pedir',new URLSearchParams('origem=whatsapp')).origin,'whatsapp');
assert.equal(routes.entryRedirectPath('pedir',new URLSearchParams('origem=golpe')).origin,'direto');
assert.equal(routes.withQuery('https://exemplo.com.br/a?x=1',new URLSearchParams('x=2&y=3')),'https://exemplo.com.br/a?x=1&y=3');
for(const route of ['pedir','insta','whats','ifood','ifood-premium','99food','99food-premium','keeta'])assert(fs.existsSync('src/app/'+route+'/route.ts'),route);
assert(!fs.existsSync('src/app/natal'),'Natal só com decisão do proprietário');
assert(/status: 302/.test(fs.readFileSync('src/lib/integration/server/channelRedirect.ts','utf8')));
for(const code of ['canal-x','instagram','canal-de-google'])assert(!routes.isChannelStatCode(code),code);
assert.equal(links.normalizeCommercialLinks([{code:'canal-keeta',productId:'p'}]).length,0);
assert.equal(links.sanitizeCampaignOrigin(routes.entryCode('whatsapp')),'canal-de-whatsapp');
assert(routes.isPreviewBot('WhatsApp/2.23')&&routes.isPreviewBot('facebookexternalhit/1.1')&&!routes.isPreviewBot('Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile Instagram'));
// cupom: valor e regras vêm do cadastro; pausado, vencido ou futuro não é anunciado
const now=Date.parse('2026-12-22T12:00:00Z');
const rules=coupon.currentWelcomeCoupon({ativo:true,tipo:'percent',valor:10,primeiraCompra:true,stackWithPromotions:false},now);
assert.equal(coupon.welcomeCouponSentence(rules),'Cupom BEMVINDO10: 10% de desconto na primeira compra. Não vale sobre itens que já estão em promoção. Entre na sua conta para usar.');
assert.match(coupon.welcomeCouponSentence(coupon.currentWelcomeCoupon({ativo:true,tipo:'percent',valor:15,minOrder:30},now)),/15% .*R\$ 30,00/);
for(const off of [null,{ativo:false,valor:10},{ativo:true,valor:10,validade:'2026-01-01T00:00:00Z'},{ativo:true,valor:10,inicio:'2027-01-01T00:00:00Z'}])assert.equal(coupon.currentWelcomeCoupon(off,now),null);
// horários: agenda do Admin
const settings=schedule.normalizeStoreSettings(undefined);
assert.equal(replies.weeklyHoursSentence(settings),'Quinta a Domingo, das 18:00 às 23:00.');
const built=replies.buildChannelReplies({origin:'https://exemplo.test',channels:paused,hours:'',pickupOnly:true,coupon:''});
const all=built.map(r=>r.text).join('\n');
assert(!/ifood|holO5cUz|\d{2}:\d{2}|\d+%/i.test(all),'sem canal pausado/desativado, horário ou desconto inventado');
assert(all.includes('https://exemplo.test/pedir?origem=whatsapp')&&all.includes('https://exemplo.test/insta')&&all.includes('https://exemplo.test/99food')&&/retirar no balcão/.test(all));
assert(!built.some(r=>r.id==='cupom'));
// ligações e ausência de envio automático
const r=f=>fs.readFileSync(f,'utf8');
assert(/channelDestination/.test(r('src/app/ir/[canal]/page.tsx'))&&/settings\/officialChannels/.test(r('src/lib/integration/server/channelRedirect.ts')));
assert(!/applyCoupon|setCoupon\(code/.test(r('src/components/home/OriginWelcome.tsx'))&&/OriginWelcome/.test(r('src/app/HomeView.tsx')),'cupom visível, nunca aplicado sozinho');
assert(/isChannelStatCode/.test(r('src/app/api/public/campaign-event/route.ts')));
assert(/currentWelcomeCoupon/.test(r('src/components/layout/DFLAssistHelpDesk.tsx')));
assert(!/BEMVINDO10[^\n]{0,40}10%/.test(r('src/components/layout/DFLAssistHelpDesk.tsx')),'percentual não é fixo no texto');
assert(!/fetch\([^)]*(graph\.facebook|api\.whatsapp)/.test(r('src/components/admin/ChannelRepliesAdmin.tsx')));
// boas-vindas: só apresentação; público, período e texto configuráveis, desconto sempre do cupom
const welcome=load('welcomeCampaign');
const base=welcome.normalizeWelcome(undefined);
assert(welcome.welcomeApplies(base,'instagram','2026-12-22')&&!welcome.welcomeApplies(base,'whatsapp','2026-12-22'));
assert(welcome.welcomeApplies({...base,audience:'todos'},'direto','2026-12-22'));
assert(!welcome.welcomeApplies({...base,enabled:false},'instagram','2026-12-22'));
assert(!welcome.welcomeApplies({...base,endsOn:'2026-12-01'},'instagram','2026-12-22')&&!welcome.welcomeApplies({...base,startsOn:'2027-01-01'},'instagram','2026-12-22'));
assert.equal(welcome.visitorOrigin('canal-de-whatsapp'),'whatsapp');for(const c of [null,'bio-natal','whatsapp','canal-de-x'])assert.equal(welcome.visitorOrigin(c),'direto');
assert(!('discount' in base)&&!('value' in base));
assert.equal(welcome.originInsight([]),'');
assert.equal(welcome.originInsight([{origin:'whatsapp',label:'WhatsApp',views:9,orders:4,completed:3,revenue:90},{origin:'instagram',label:'Instagram',views:5,orders:1,completed:1,revenue:20}]),'WhatsApp trouxe 3 de 4 pedidos concluídos pelos seus links.');
console.log('ok canais, origem, cupom e respostas prontas');
