/** Ficha do cliente, simulação de fidelidade e urgência do agendado: somente leitura, sem regra nova. */
const fs=require('fs'),ts=require('typescript'),assert=require('assert');
const load=(file)=>{const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,(id)=>id.startsWith('@/')?load('src/'+id.slice(2)+'.ts'):id.startsWith('./')?load('src/lib/'+id.slice(2)+'.ts'):{});return m.exports;};
const I=load('src/lib/adminInsights.ts');
const order=(id,userId,status,total,extra={})=>({id,userId,status,total,userPhone:'(34) 99999-0001',itens:[{name:'Uai',quantity:2}],data:{seconds:1000+Number(id)},...extra});
const orders=[order('1','ana','Finalizado',40),order('2','ana','Finalizado',60),order('3','ana','Cancelado',99),order('4','','Finalizado',30),order('5','bia','Finalizado',80,{userPhone:'(34) 98888-0002'})];
const percent=I.simulateLoyalty(orders,{everyOrders:2,discountType:'percent',discountValue:10,minOrder:0});
assert.deepEqual(percent,{finishedOrders:4,withoutAccount:1,customers:2,rewardedCustomers:1,rewards:1,oneAway:1,estimatedCost:5});
assert.equal(I.simulateLoyalty(orders,{everyOrders:1,discountType:'fixed',discountValue:5,minOrder:0}).estimatedCost,15);
const record=I.customerRecord(orders[0],orders);
assert.equal(record.orders,4,'conta e telefone da mesma pessoa');
assert.equal(record.finished,3);assert.equal(record.cancelled,1);assert.equal(record.spent,130);
assert.deepEqual(record.favorites[0],{name:'Uai',quantity:6});
assert.equal(record.whatsappConsent,false,'consentimento só quando registrado');
assert.equal(I.customerRecord({id:'x',status:'Pendente'},orders),null,'sem conta nem telefone não há ficha');
const A=load('src/lib/adminOrders.ts');
const due={id:'a',status:'Agendado',scheduledFor:new Date(Date.now()-60000).toISOString()},later={id:'b',status:'Agendado',scheduledFor:new Date(Date.now()+3600000).toISOString()},cooking={id:'c',status:'Em Produção'},fresh={id:'d',status:'Pendente'};
assert.deepEqual([later,cooking,due,fresh].sort(A.compareOperationalOrders).map(o=>o.id),['d','a','c','b']);
for(const file of ['src/lib/adminInsights.ts','src/components/admin/CustomerRecordPanel.tsx','src/components/admin/LoyaltySimulationPanel.tsx']){
  assert(!/firebase|fetch\(|setDoc|updateDoc|addDoc/.test(fs.readFileSync(file,'utf8')),file+' não lê nem grava fora do que já está carregado');
}
console.log('ok fichas, simulação e urgência');
