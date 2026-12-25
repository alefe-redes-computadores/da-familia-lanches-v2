// Campanhas sazonais (CP01–CP06): período com horário, arquivo, mensagens simples e modelos sem ativação.
'use strict';
const fs=require('fs'),assert=require('assert'),ts=require('typescript');
const cache={};
function load(file){if(cache[file])return cache[file];const m={exports:{}};cache[file]=m.exports;
  new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9}}).outputText)(m,m.exports,id=>load(id.replace('@/','src/')+'.ts'));return cache[file]=m.exports}
const c=load('src/lib/visualCampaigns.ts'),m=load('src/lib/campaignMessages.ts');
const natal=c.DEFAULT_VISUAL_CAMPAIGNS.find(x=>x.id==='natal-da-familia-2026');
assert.equal(natal.status,'draft','modelo nunca ativa sozinho');
const on={...natal,status:'active',startsOn:'2026-12-24',endsOn:'2026-12-25',startTime:'18:00',endTime:'23:00'};
for(const [day,clock,expected] of [['2026-12-24','17:59',false],['2026-12-24','18:00',true],['2026-12-25','09:00',true],['2026-12-25','23:00',false],['2026-12-26','09:00',false]])
  assert.equal(c.isCampaignInPeriod(on,day,clock),expected,day+' '+clock);
assert.equal(c.chooseVisualCampaign([{...on,archived:true}],'2026-12-25','12:00'),null);
assert.equal(c.campaignStatusLabel({...on,archived:true}),'Arquivada');
assert.equal(c.brazilClock(new Date('2026-12-25T02:30:00Z')),'23:30');
// Gravação: campos novos opcionais; campanha antiga continua sem eles.
const saved=c.normalizeCampaignList([on])[0];assert.equal(saved.startTime,'18:00');assert.equal(saved.decoration,'christmas');
const old={...natal};delete old.messages;delete old.decoration;const kept=c.normalizeCampaignList([old])[0];
for(const key of ['messages','decoration','archived','startTime','endTime'])assert.ok(!(key in kept),key);
assert.throws(()=>c.normalizeCampaignList([{...on,startTime:'25:00'}]));
assert.throws(()=>c.normalizeCampaignList([{...on,startsOn:'2026-12-25',startTime:'20:00',endTime:'19:00'}]));
assert.throws(()=>c.normalizeCampaignList([{...on,decoration:'<svg>'}]));
assert.ok(!/[<>]/.test(c.normalizeCampaignList([{...on,messages:{greeting:{on:true,text:'<img onerror=x> oi'}}}])[0].messages.greeting.text));
assert.equal(m.fillCampaignText('Oi, {nome}! Pedido {pedido} recebido.',{nome:'Maria Souza',pedido:'AB12'}),'Oi, Maria! Pedido #AB12 recebido.');
assert.equal(m.fillCampaignText('Oi, {nome}! Obrigado. {cupom}',{}),'Oi! Obrigado.');
assert.equal(m.campaignMessage({messages:{ready:{on:false,text:'x'}}},'ready'),'');
assert.equal(m.campaignMessage(null,'ready'),'');
const stamp=fs.readFileSync('src/lib/integration/server/messagingProjection.ts','utf8');
assert.match(stamp,/campaignStamp\(eventType/);assert.match(stamp,/data\.campaign_message\?/);
assert.doesNotMatch(fs.readFileSync('src/lib/integration/server/campaignStamp.ts','utf8'),/\.(set|create|update|add)\(/,'a campanha não cria nem altera aviso por conta própria');
for(const file of ['src/app/api/orders/route.ts','src/lib/integration/server/reversePersistence.ts'])assert.match(fs.readFileSync(file,'utf8'),/const season = await campaignStamp\([\s\S]*\.\.\.season,/,file);
console.log('OK campanhas sazonais');
