// Horário: padrão oficial (qui–dom 18h–23h, seg–qua fechado) só como ponto de partida; autoridade única configurável no Admin.
const fs=require('fs'),assert=require('assert'),ts=require('typescript'),vm=require('vm');
const src=fs.readFileSync('src/lib/storeSchedule.ts','utf8');
const js=ts.transpileModule(src,{compilerOptions:{module:'commonjs',target:'es2020'}}).outputText;
const m={exports:{}};vm.runInNewContext(js,{module:m,exports:m.exports,require:()=>({}),console});const S=m.exports;
const d=S.DEFAULT_STORE_SETTINGS.schedule;
for(const k of ['mon','tue','wed'])assert.equal(d[k].enabled,false,`${k} fechado`);
for(const k of ['thu','fri','sat','sun']){assert.equal(d[k].enabled,true,`${k} aberto`);assert.equal(d[k].open,'18:00');assert.equal(d[k].close,'23:00');}
assert.equal(S.DEFAULT_STORE_SETTINGS.timezone,'America/Sao_Paulo');
// Configurável: o dono pode voltar a quarta–segunda (só terça fechada) sem alterar código.
const custom=S.normalizeStoreSettings({mode:'auto',timezone:'America/Sao_Paulo',schedule:{wed:{enabled:true,open:'18:00',close:'23:00'},mon:{enabled:true,open:'18:00',close:'23:00'}}});
assert.equal(custom.schedule.wed.enabled,true);assert.equal(custom.schedule.mon.enabled,true);assert.equal(custom.schedule.tue.enabled,false);
// Sem segunda cópia de horário no código: o utilitário legado com horários fixos foi removido.
assert(!fs.existsSync('src/lib/openingHours.ts'),'sem horário fixo duplicado');
// Quinta 20h aberta; terça 20h fechada (America/Sao_Paulo = UTC-3).
assert.equal(S.evaluateStoreStatus(S.DEFAULT_STORE_SETTINGS,new Date('2026-12-25T23:00:00Z')).isOpen,true,'quinta 20h');
assert.equal(S.evaluateStoreStatus(S.DEFAULT_STORE_SETTINGS,new Date('2026-12-22T23:00:00Z')).isOpen,false,'terça 20h');
console.log('ok horario autoridade unica');
