'use strict';
// Central de canais oficiais: padrões = links já publicados; Admin sobrescreve; nada inventado; plataformas nunca "abertas agora".
const fs=require('fs'),assert=require('assert'),ts=require('typescript');
const load=(f,map)=>{const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>map[n]);return m.exports;};
const env=isHml=>{const info={'@/lib/buildInfo':{IS_HML:isHml}};const contact=load('src/lib/businessContact.ts',info);return {contact,channels:load('src/lib/officialChannels.ts',{...info,'@/lib/businessContact':contact})};};
// Homologação: nenhum canal, contato ou chave Pix real, nem o padrão nem o colado no Admin.
const hml=env(true);
assert(!/997178336|dafamilia_patos/.test(JSON.stringify(hml.contact.BUSINESS_CONTACT)),'contato real na homologação');
assert(hml.channels.defaultChannels().every(c=>c.url===null||/\.hml\.invalid\//.test(c.url)),'canal real na homologação');
assert(hml.channels.normalizeOfficialChannels({channels:{ifood:{url:'https://www.ifood.com.br/real'}}}).every(c=>c.url===null||/\.hml\.invalid\//.test(c.url)),'link do Admin não vale na homologação');
const {contact:bc,channels:oc}=env(false);
const d=oc.defaultChannels();
assert.deepEqual(d.map(c=>c.id),['site','whatsapp','instagram','ifood','ifood-premium','food99-normal','food99-premium','keeta','bao']);
// padrões = exatamente os links já publicados (a lista fica aqui; as telas não repetem endereços)
const published={ifood:'https://www.ifood.com.br/delivery/patos-de-minas-mg/da-familia-lanches-caramuru/9aadff75-b014-4e7f-a9b4-b3e478e38af8?UTM_Medium=share','food99-normal':'https://oia.99app.com/dlp9/4K0zJq','food99-premium':'https://oia.99app.com/dlp9/dR7KYG',keeta:'https://url-eu.mykeeta.com/holO5cUz','ifood-premium':null};
for(const c of d.filter(c=>c.kind==='platform'))assert.equal(c.url,published[c.id],'padrão publicado: '+c.id);
const footer=fs.readFileSync('src/components/layout/Footer.tsx','utf8');
for(const f of ['src/components/layout/Footer.tsx','src/components/ui/PlatformPickupNotice.tsx'])assert(!/oia\.99app|mykeeta|ifood\.com\.br/.test(fs.readFileSync(f,'utf8')),'link repetido fora da central: '+f);
// iFood Premium: não aparece sem link; aparece quando o gestor informa um link seguro
assert(!oc.visibleChannels(d).some(c=>c.id==='ifood-premium'));
assert(oc.visibleChannels(oc.normalizeOfficialChannels({channels:{'ifood-premium':{url:'https://exemplo.com.br/premium'}}})).some(c=>c.id==='ifood-premium'));
assert(!oc.visibleChannels(oc.normalizeOfficialChannels({channels:{'ifood-premium':{url:'javascript:1'}}})).some(c=>c.id==='ifood-premium'));
assert.equal(oc.channelById(d,'whatsapp').url,bc.BUSINESS_CONTACT.whatsappUrl);
// normalização
let n=oc.normalizeOfficialChannels({channels:{ifood:{enabled:false},keeta:{temporarilyUnavailable:true,note:'Sem entregador hoje'},food99_x:{enabled:false},instagram:{url:'javascript:alert(1)'},'food99-normal':{url:'https://exemplo.com.br/loja'}}});
assert.equal(oc.channelState(oc.channelById(n,'ifood')),'disabled');
assert.equal(oc.channelState(oc.channelById(n,'keeta')),'unavailable');
assert.equal(oc.channelById(n,'instagram').url,bc.BUSINESS_CONTACT.instagramUrl,'link inseguro é ignorado');
assert.equal(oc.channelById(n,'food99-normal').url,'https://exemplo.com.br/loja');assert.equal(oc.channelById(n,'food99-normal').customUrl,true);
assert(!oc.visibleChannels(n).some(c=>c.id==='ifood'),'desativado some');
assert(oc.visibleChannels(n).some(c=>c.id==='keeta'),'pausado continua listado (como indisponível)');
assert.match(oc.channelSentence(oc.channelById(n,'keeta')),/indisponível por enquanto/);
assert.equal(oc.channelSentence(oc.channelById(n,'ifood')),'');
assert.equal(oc.normalizeOfficialChannels(null).length,9);assert.equal(oc.normalizeOfficialChannels('x').every(c=>c.enabled),true);
assert.equal(oc.safeChannelUrl('http://x.com'),null);assert.equal(oc.safeChannelUrl('https://u:p@x.com'),null);assert.equal(oc.safeChannelUrl('https://localhost'),null);
for(const c of d)assert(!/aberto agora|aberta agora/i.test(c.purpose),'sem afirmar abertura de plataforma externa');
// ligações
const r=f=>fs.readFileSync(f,'utf8');
assert(/useOfficialChannels/.test(footer)&&/channelState/.test(footer),'rodapé usa a central');
const pn=r('src/components/ui/PlatformPickupNotice.tsx'),tiles=r('src/components/ui/PlatformChannels.tsx');assert(/useOfficialChannels/.test(pn)&&/groupPlatforms/.test(pn)&&/PlatformChannels/.test(pn)&&/paused/.test(tiles),'aviso de retirada usa a central');
for(const f of ['src/components/layout/Footer.tsx','src/components/home/NossaFamilia.tsx','src/components/layout/DFLAssistHelpDesk.tsx'])assert(/PlatformChannels/.test(r(f)),'mesmo seletor de lojas em '+f);
// uma plataforma por marca, lojas individuais preservadas, sem cadastro fundido
{const {groupPlatforms,platformStoreName}=require('./lib/ts-module-loader.cjs').loadTs('src/lib/officialChannels.ts');
 const lib=require('./lib/ts-module-loader.cjs').loadTs('src/lib/officialChannels.ts'),all=lib.defaultChannels();
 const found=groupPlatforms(all);assert.deepEqual(found.map(g=>[g.name,g.stores.length]),[['iFood',1],['99Food',2],['Keeta',1]]);
 assert.equal(new Set(found.flatMap(g=>g.stores.map(s=>s.channel.url))).size,4,'cada loja com o próprio link');
 assert.equal(platformStoreName('99Food · Premium'),'Da Família Lanches Premium');
 const two=lib.normalizeOfficialChannels({channels:{'ifood-premium':{url:'https://www.ifood.com.br/delivery/segunda'},'food99-premium':{temporarilyUnavailable:true},keeta:{enabled:false}}});
 const after=groupPlatforms(two);assert.equal(after.some(g=>g.name==='Keeta'),false,'desativada não aparece');
 assert.equal(after.find(g=>g.name==='99Food').stores.filter(s=>!s.paused).length,1,'pausada não conta como acesso válido');}
assert(/OfficialChannelsAdmin/.test(r('src/app/admin/page.tsx')),'Admin monta a central');
// A central tem entrada própria (antes ficava no fim de "Loja e horários" e não era encontrada).
assert(/tab === "canais"/.test(r('src/app/admin/page.tsx'))&&/\["canais", "Canais oficiais"/.test(r('src/components/admin/ManagementDirectory.tsx'))&&/target:"canais"/.test(r('src/components/admin/AdminQuickSwitcher.tsx')),'central encontrável pela Gestão e pelo acesso rápido');
assert(/settings", "officialChannels"/.test(r('src/hooks/useOfficialChannels.ts'))&&/settings", "officialChannels"/.test(r('src/components/admin/OfficialChannelsAdmin.tsx')),'mesmo documento de configuração');
assert(/channelSentence/.test(r('src/components/layout/DFLAssistHelpDesk.tsx')),'Bão responde com os canais configurados');
assert(/match \/settings\/\{documentId\} \{ allow read: if true; allow write: if isAdmin\(\)/.test(r('firestore.rules')),'regras: leitura pública, escrita só admin');
console.log('ok canais oficiais');
