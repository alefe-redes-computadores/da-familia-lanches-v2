// Retentativa: o Site sai do aviso de falha só por uma nova saída válida (receptor real, banco simulado).
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
const load=(file,req)=>{const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText)(req,m,m.exports);return m.exports};
let order,docs={};
const ref=p=>({path:p,get:async()=>snap(p)}),snap=p=>{const d=p.startsWith('Pedidos/')?order:docs[p];return{exists:!!d,data:()=>d}};
const adminDb={collection:c=>({doc:i=>ref(c+'/'+i)}),doc:p=>ref(p),runTransaction:async f=>f({get:async r=>snap(r.path),set:(r,d)=>{docs[r.path]=d},create:(r,d)=>{docs[r.path]=d},update:(r,d)=>Object.assign(order,d)})};
const stub={campaignStamp:async()=>({}),adminDb,projectOrderById:async()=>{},TRACKING_POSITION_REVISION:/^.+$/,integrationEventFingerprint:e=>JSON.stringify(e),assertIntegrationReceipt:()=>{},buildOrderUpdatedEvent:()=>({event_id:'m'}),buildOutboxRecord:x=>x,drainIntegrationOutboxEvent:async()=>{},drainMessagingIntentFastLane:async()=>({}),Timestamp:{fromMillis:x=>x}};
const site=load('src/lib/integration/server/reversePersistence.ts',n=>n==='node:crypto'?require('crypto'):stub);
const t=m=>new Date(Date.UTC(2026,0,10,12,m)).toISOString();
const ev=(id,type,min,route,x={})=>({event_id:id,event_type:type,occurred_at:t(min),source_system:'dfl_entregas',entity_type:'delivery',entity_id:'d1',schema_version:1,payload:{externalOrderId:'o1',externalOrderSource:'dfl_site',deliveryId:'d1',routeId:route,stopsAhead:0,totalStops:2,nextStop:true,...x}});
const fail=(n,min,route='r1')=>ev('f'+n,'delivery.failed',min,route,{attemptId:'t'+n});
const go=(id,min,route,after)=>ev(id,'delivery.out_for_delivery',min,route,after?{afterAttemptId:after}:{});
const run=async(list,position)=>{docs={};order={sourceSystem:'dfl_site',status:'Saiu para Entrega',tipoEntrega:'delivery',deliveryId:'d1',deliveryRouteId:'r1',deliveryTrackingEvent:'delivery.out_for_delivery',deliveryTrackingLastEventAt:t(0),...(position?{deliveryTrackingPositionRevision:'x'}:{})};for(const e of list)await site.consumeDflEntregasEvent(e);return order.deliveryTrackingEvent};
const F='delivery.failed',OUT='delivery.out_for_delivery';
(async()=>{
 for(const position of [false,true]){
  const is=async(label,list,expected)=>assert.equal(await run(list,position),expected,`${label} (posição ${position})`);
  await is('posição atrasada não apaga a falha',[fail(1,10),ev('n','delivery.next_stop',11,'r1')],F);
  await is('fim de rota não apaga a falha',[fail(1,10),ev('rc','route.completed',12,'r1')],F);
  await is('nova saída em rota já iniciada antes da falha',[fail(1,10),go('o',10,'r2','t1')],OUT);
  await is('nova saída em rota nova',[fail(1,10),go('o',20,'r2','t1')],OUT);
  await is('falha chega depois da retomada',[go('o',20,'r2','t1'),fail(1,10)],OUT);
  await is('falha repetida após retomada com outro id de evento',[fail(1,10),go('o',20,'r2','t1'),ev('f1b',F,25,'r2',{attemptId:'t1'})],OUT);
  await is('segunda tentativa frustrada',[fail(1,10),go('o',20,'r2','t1'),fail(2,30,'r2')],F);
  await is('retomada antiga não vence a segunda falha',[fail(1,10),go('o',20,'r2','t1'),fail(2,30,'r2'),go('late',40,'r2','t1')],F);
  await is('saída sem identidade antiga não vence a falha',[fail(1,10),go('o',5,'r1')],F);
  await is('rota atribuída sem sair não promete nova saída',[fail(1,10),ev('as','delivery.assigned',20,'r2')],F);
  if(!position)await is('Entregas revertido: rota nova mais recente libera',[fail(1,10),go('o',20,'r2')],OUT);
  await is('retomada de outra entrega é ignorada',[fail(1,10),{...go('o',20,'r2','t1'),entity_id:'d2'}],F);
 }
 await run([fail(1,10),go('o',20,'r2','t1')],true);assert.equal(order.deliveryRouteId,'r2','retomada troca a rota mesmo com autoridade de posição');
 await run([ev('c','delivery.completed',15,'r1',{completedAt:t(15)}),go('o',20,'r2','t1')],false);assert.equal(order.status,'Finalizado','entregue é definitivo');
 const gate=load('src/lib/integration/server/messagingR11Policy.ts',()=>({}));
 const env={DFL_MESSAGING_R11_SITE_ENABLED:'true',DFL_MESSAGING_R11_KILL_SWITCH:'false',DFL_MESSAGING_R11_SCOPE:'canary',DFL_MESSAGING_R11_APPROVED_PHONES_E164:'5534999999999',DFL_MESSAGING_R11_APPROVED_EVENTS:'delivery.failed'};
 const input={eventType:'delivery.failed',sourceEventType:'delivery.failed',phone:'5534999999999',order:{status:'Saiu para Entrega',tipoEntrega:'delivery',whatsappNotificationsConsent:true,whatsappNotificationsConsentAt:t(0)},env};
 assert.equal(gate.r11SiteMessageGate(input),'delivery_failed_off','aviso automático nasce desligado mesmo listado');
 assert.equal(gate.r11SiteMessageGate({...input,env:{...env,DFL_BOT_DELIVERY_FAILED_ENABLED:'true'}}),null);
 console.log('retentativa-retomada ok');
})().catch(e=>{console.error(e.message);process.exit(1)});

// Momentos do cliente: ocorrência pede contato; novo despacho diz "a caminho de novo".
{
  const assert2 = require('node:assert/strict');
  const { loadTs } = require('./lib/ts-module-loader.cjs');
  const view = loadTs('src/lib/deliveryTracking.ts').deliveryTrackingPresentation;
  const base = { status: 'Saiu para Entrega', tipoEntrega: 'delivery' };
  assert2.equal(view({ ...base, deliveryTrackingEvent: 'delivery.failed' }).title, 'Precisamos da sua ajuda');
  assert2.equal(view({ ...base, deliveryTrackingEvent: 'delivery.out_for_delivery', deliveryResumedAttemptId: 'a1' }).title, 'A caminho de novo');
  assert2.notEqual(view({ ...base, deliveryTrackingEvent: 'delivery.out_for_delivery' }).title, 'A caminho de novo');
  assert2.equal(view({ ...base, deliveryTrackingEvent: 'delivery.completed', deliveryResumed: true }).tone, 'done');
  // A taxa a separar continua à vista quando o cliente vira a próxima parada ou recebe a contagem.
  const fee = { ...base, deliveryResumed: true, resumedFeeCents: 500 };
  assert2.match(view({ ...fee, deliveryTrackingEvent: 'delivery.next_stop' }).detail, /5,00, a pagar na entrega/);
  assert2.match(view({ ...fee, deliveryTrackingEvent: 'delivery.position_changed', deliveryStopsAhead: 1, deliveryTotalStops: 3 }).detail, /5,00, a pagar na entrega/);
  // Sem conta não há forma de pagamento guardada: a taxa aparece sem instrução de pagamento inventada.
  assert2.equal(view({ status: 'Saiu para Entrega', deliveryTrackingEvent: 'delivery.out_for_delivery', deliveryResumed: true, resumedFeeCents: 0 }).detail, 'Nova tentativa sem cobrança adicional.');
  // O cartão de quem comprou sem conta usa a mesma apresentação do cliente logado.
  assert2.match(require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/components/ui/OrdersModal.tsx'), 'utf8'), /gBack=[^;]*deliveryTrackingPresentation\(/);
  console.log('Momentos da retentativa OK.');
}
