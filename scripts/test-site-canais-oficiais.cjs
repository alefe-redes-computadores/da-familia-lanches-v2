'use strict';
// Central de canais oficiais: padrões = links já publicados; Admin sobrescreve; nada inventado; plataformas nunca "abertas agora".
const fs=require('fs'),assert=require('assert'),ts=require('typescript');
const load=(f,map)=>{const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>map[n]);return m.exports;};
const bc=load('src/lib/businessContact.ts',{});
const oc=load('src/lib/officialChannels.ts',{'@/lib/businessContact':bc});
const d=oc.defaultChannels();
assert.deepEqual(d.map(c=>c.id),['site','whatsapp','instagram','ifood','food99-normal','food99-premium','keeta','bao']);
// padrões = exatamente o que o Footer já publicava
const footer=fs.readFileSync('src/components/layout/Footer.tsx','utf8');
for(const c of d.filter(c=>c.kind==='platform'))assert(footer.includes(c.url),'padrão publicado: '+c.id);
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
assert.equal(oc.normalizeOfficialChannels(null).length,8);assert.equal(oc.normalizeOfficialChannels('x').every(c=>c.enabled),true);
assert.equal(oc.safeChannelUrl('http://x.com'),null);assert.equal(oc.safeChannelUrl('https://u:p@x.com'),null);assert.equal(oc.safeChannelUrl('https://localhost'),null);
for(const c of d)assert(!/aberto agora|aberta agora/i.test(c.purpose),'sem afirmar abertura de plataforma externa');
// ligações
const r=f=>fs.readFileSync(f,'utf8');
assert(/useOfficialChannels/.test(footer)&&/channelState/.test(footer),'rodapé usa a central');
const pn=r('src/components/ui/PlatformPickupNotice.tsx');assert(/useOfficialChannels/.test(pn)&&/paused/.test(pn),'aviso de retirada usa a central');
assert(/OfficialChannelsAdmin/.test(r('src/app/admin/page.tsx')),'Admin monta a central');
assert(/settings", "officialChannels"/.test(r('src/hooks/useOfficialChannels.ts'))&&/settings", "officialChannels"/.test(r('src/components/admin/OfficialChannelsAdmin.tsx')),'mesmo documento de configuração');
assert(/channelSentence/.test(r('src/components/layout/DFLAssistHelpDesk.tsx')),'Bão responde com os canais configurados');
assert(/match \/settings\/\{documentId\} \{ allow read: if true; allow write: if isAdmin\(\)/.test(r('firestore.rules')),'regras: leitura pública, escrita só admin');
console.log('ok canais oficiais');
