// S19-R04/R05: troco tem uma leitura só (tela e servidor) e agendamento vencido não avança sem novo horário.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.join(__dirname,'..'),cache={};
function load(rel){const file=path.join(root,'src',rel.endsWith('.ts')?rel:`${rel}.ts`);if(cache[file])return cache[file].exports;const m=cache[file]={exports:{}};
 const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 new Function('require','module','exports',js)(id=>id.startsWith('@/')?load(id.slice(2)):id.startsWith('.')?load(path.relative(path.join(root,'src'),path.resolve(path.dirname(file),id))):require(id),m,m.exports);return m.exports;}
const {parseChangeCents:p,changeText}=load('lib/money');
for(const [raw,want] of [['100',10000],['100,00',10000],['R$ 100,50',10050],['100.50',10050],['1.000',100000],['1.000,00',100000],['50,5',5050]])assert.equal(p(raw),want,raw);
for(const raw of ['cem','-10','0','100,000','10,0,0','1e3','50 reais'])assert.ok(Number.isNaN(p(raw)),raw);
assert.equal(p(''),null);assert.equal(p(null),null);assert.equal(changeText(100000),'1000,00');
const route=fs.readFileSync(path.join(root,'src/app/api/orders/route.ts'),'utf8');
assert.match(route,/PAYMENT_CHANGE_SHORT/);assert.doesNotMatch(route,/trocoPara: method === "dinheiro" \? text\(/);
const {stageGate}=load('lib/preparationGaps'),{scheduledOrderUrgency}=load('lib/adminOrders');
// Decisão do dono (29/12/2026): passado o horário é atraso; o preparo só é barrado quando termina o expediente.
const {rememberStoreCalendar,scheduleDeadline}=load('lib/scheduledOrderFocus'),{DEFAULT_STORE_SETTINGS:agenda}=load('lib/storeSchedule');
const iso=(v)=>Date.parse(v),ends=(v,store)=>new Date(scheduleDeadline(iso(v),store)).toISOString();
assert.equal(ends('2026-12-31T20:00:00-03:00',agenda),new Date('2026-12-31T23:00:00-03:00').toISOString(),'quinta fecha às 23h');
const late_night={...agenda,schedule:{...agenda.schedule,thu:{enabled:true,open:'18:00',close:'02:00'}}};
assert.equal(ends('2026-12-31T23:30:00-03:00',late_night),new Date('2027-01-01T02:00:00-03:00').toISOString(),'expediente que passa da meia-noite');
assert.equal(ends('2027-01-01T01:00:00-03:00',late_night),new Date('2027-01-01T02:00:00-03:00').toISOString(),'madrugada pertence ao dia da abertura');
const holiday={...agenda,exceptions:[{date:'2026-12-31',closed:false,open:'15:00',close:'19:00'}]};
assert.equal(ends('2026-12-31T16:00:00-03:00',holiday),new Date('2026-12-31T19:00:00-03:00').toISOString(),'exceção do calendário prevalece');
assert.equal(ends('2026-12-29T20:00:00-03:00',agenda),new Date('2026-12-30T00:00:00-03:00').toISOString(),'dia sem expediente: fim do próprio dia');
rememberStoreCalendar(agenda);
const at='2026-12-31T20:00:00-03:00',now=h=>iso(at)+h*3600000;
const order={status:'Agendado',scheduledFor:at,tipoEntrega:'pickup',itens:[{name:'Uai',quantity:1,price:24.99}]},original=JSON.stringify(order);
const late=(h)=>stageGate(order,'Em Produção',now(h)).blocked.filter(g=>/já passou/.test(g));
assert.equal(late(1).length,0,'atrasado dentro do expediente continua preparável');
assert.equal(scheduledOrderUrgency(order,now(1)).label,'Atrasado há 1h');
assert.equal(late(3).length,1,'expediente encerrado exige novo horário');
assert.equal(scheduledOrderUrgency(order,now(3)).label,'Horário agendado venceu');
assert.equal(JSON.stringify(order),original,'pedido existente não é regravado');
console.log('ok site-troco-agendamento');
