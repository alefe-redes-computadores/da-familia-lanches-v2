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
const at='2026-12-29T20:00:00-03:00',now=h=>Date.parse(at)+h*3600000;
const order={status:'Agendado',scheduledFor:at,tipoEntrega:'pickup',itens:[{name:'Uai',quantity:1,price:24.99}]};
const late=(h)=>stageGate(order,'Em Produção',now(h)).blocked.filter(g=>/já passou/.test(g));
assert.equal(late(1).length,0,'atraso no mesmo atendimento continua preparável');
assert.equal(late(26).length,1,'vencido há mais de um dia não é elegível');
assert.equal(scheduledOrderUrgency(order,now(26)).label,'Horário agendado venceu');
assert.equal(scheduledOrderUrgency(order,now(1)).label,'Agendamento há 1h');
console.log('ok site-troco-agendamento');
