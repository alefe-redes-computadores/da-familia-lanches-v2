require("./lib/feature-source.cjs");
// Combinado com o cliente (contrato v1 com o Entregas): fatos tipados, pedido ≠ compromisso, nada duplicado.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
const read=(p)=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const m={exports:{}};
new Function('module','exports',ts.transpileModule(read('src/lib/orderAgreement.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports);
const {normalizeAgreementChoice:choose,buildOrderAgreement:build,readOrderAgreement:parse,describeAgreement:describe,preferredWindows}=m.exports;
const delivery={delivery:true,scheduled:false};
const full={dropoff:'portaria',window:{from:'20:00',to:'20:30'}};

assert.deepEqual(choose(full,delivery),full);
assert.equal(choose(full,{delivery:false,scheduled:false}),null,'retirada não leva combinado');
assert.deepEqual(choose(full,{delivery:true,scheduled:true}),{dropoff:'portaria'},'agendamento já é a autoridade do horário');
for(const bad of [null,{},{dropoff:'toString'},{window:{from:'21:00',to:'20:00'}},{window:{from:'8h',to:'9h'}},{note:'texto livre',item:'cebola'}])assert.equal(choose(bad,delivery),null);

const envelope=build(choose(full,delivery),{occurredAt:'2026-12-25T22:00:00.000Z'});
assert.equal(envelope.version,1);
assert.equal(envelope.expiresAt,'2026-12-26T10:00:00.000Z');
assert.deepEqual(envelope.facts,[{type:'dropoff',place:'portaria'},{type:'window',from:'20:00',to:'20:30'}]);
assert.equal(build(null,{occurredAt:'2026-12-25T22:00:00.000Z'}),null);
assert.equal(build({dropoff:'porta'},{occurredAt:'2026-12-25T22:00:00.000Z',scheduledFor:'2026-12-27T19:00:00-03:00'}).expiresAt,'2026-12-28T10:00:00.000Z','vale a partir do horário agendado');
assert.deepEqual(parse(envelope),envelope);
assert.equal(parse({...envelope,version:2}),null);
assert.deepEqual(describe(envelope),['entregar na portaria','prefere receber entre 20:00 e 20:30 (não confirmado)']);
assert.deepEqual(describe(undefined),[]);

// 18:10 em Brasília: a primeira faixa começa uma hora depois, arredondada para cima; nada depois das 23:30.
assert.deepEqual(preferredWindows(new Date('2026-12-25T21:10:00Z'))[0],{from:'19:30',to:'20:00'});
assert.deepEqual(preferredWindows(new Date('2026-12-26T02:00:00Z')),[]);

const events=read('src/lib/integration/orderEvents.ts');
assert.match(events,/\.\.\.agreementField\(input\.order\)/);
assert.equal(events.match(/agreementField\(input\.order\)/g).length,1,'só o evento de criação leva o combinado');
const route=read('src/app/api/orders/route.ts');
assert.match(route,/agreement: agreementChoice \?\? undefined/,'entra na identidade do pedido sem mudar a dos pedidos sem combinado');
assert.match(route,/if \(agreement\) canonicalOrder\.agreement = agreement;\s*const event = buildOrderCreatedEvent/);
assert.match(read('src/components/layout/OrderCard.tsx'),/Pedido do cliente para a entrega/);
assert.match(read('src/components/ui/CheckoutModal.tsx'),/A loja ainda não confirma o horário/);

// O Bão leva ao mesmo lugar, sem prometer horário.
const service={exports:{}};
new Function('module','exports','require',ts.transpileModule(read('src/lib/baoService.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(service,service.exports,()=>({}));
for(const fala of ['pode deixar na portaria?','vocês entregam na recepção?','quero receber depois das 20h'])assert.equal(service.exports.classifyBaoService(fala),'arrangement',fala);
for(const fala of ['quanto tempo demora a entrega?','qual a taxa de entrega?','entregam no centro?'])assert.notEqual(service.exports.classifyBaoService(fala),'arrangement',fala);
console.log('PASS test-site-combinado');
