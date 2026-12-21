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
// Exceções e feriados (Admin): fechar dia aberto, abrir dia fechado com horário próprio, e prioridade dos modos manuais.
const base=S.normalizeStoreSettings({});const st=(over)=>S.normalizeStoreSettings({...base,...over});
const th=new Date('2026-12-25T23:00:00Z');// quinta 20h
const holiday=st({exceptions:[{date:'2026-12-25',closed:true,label:'Natal'}]});
const hs=S.evaluateStoreStatus(holiday,th);assert.equal(hs.isOpen,false,'feriado fecha dia normalmente aberto');assert.equal(hs.source,'exception');assert.equal(hs.message,'Natal');
const special=st({exceptions:[{date:'2026-12-22',closed:false,open:'18:00',close:'22:00',label:'Dia especial'}]});
assert.equal(S.evaluateStoreStatus(special,new Date('2026-12-22T23:00:00Z')).isOpen,true,'exceção abre terça com horário próprio');
assert.equal(S.evaluateStoreStatus(special,new Date('2026-12-23T01:30:00Z')).isOpen,false,'terça 22h30 já fechado pela exceção');
assert.equal(S.evaluateStoreStatus(st({mode:'force_open'}),new Date('2026-12-22T23:00:00Z')).isOpen,true,'abertura manual prevalece');
assert.equal(S.evaluateStoreStatus(st({mode:'force_closed'}),th).isOpen,false,'fechamento temporário prevalece');
assert.equal(S.evaluateStoreStatus(st({mode:'test_open'}),th).isOpen,false,'modo de teste não vende ao público');
// fuso: 21h59 e 23h00 em Brasília
assert.equal(S.evaluateStoreStatus(S.DEFAULT_STORE_SETTINGS,new Date('2026-12-26T01:59:00Z')).isOpen,true,'22h59 aberto');
assert.equal(S.evaluateStoreStatus(S.DEFAULT_STORE_SETTINGS,new Date('2026-12-26T02:00:00Z')).isOpen,false,'23h00 fecha');
assert.match(String(S.evaluateStoreStatus(S.DEFAULT_STORE_SETTINGS,new Date('2026-12-22T23:00:00Z')).nextOpenLabel||''),/quarta|quinta/,'próxima abertura informada pela mesma autoridade');
// Todo consumidor usa a MESMA função (nenhuma segunda regra de horário).
for(const f of ['src/app/api/orders/route.ts','src/app/api/orders/schedule-slots/route.ts','src/lib/shopStatus.ts','src/lib/platformReplyPolicy.ts'])assert(/evaluateStoreStatus|normalizeStoreSettings/.test(fs.readFileSync(f,'utf8')),f+' usa a autoridade');
console.log('ok horario autoridade unica');
