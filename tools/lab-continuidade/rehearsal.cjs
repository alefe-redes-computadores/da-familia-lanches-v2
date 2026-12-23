const req=require('node:module').createRequire('__SITE__/package.json');
const {initializeApp}=req('firebase-admin/app');const {getFirestore}=req('firebase-admin/firestore');
const {loadTs}=require('__SITE__/scripts/lib/ts-module-loader.cjs');
// a variável do emulador venceria o endereço de cada banco
delete process.env.FIRESTORE_EMULATOR_HOST;
const db=(name,projectId,port)=>{const f=getFirestore(initializeApp({projectId},name));f.settings({host:'127.0.0.1:'+port,ssl:false});return f;};
const site=db('site','da-familia-lanches',8080), ent=db('ent','demo-dfl-entregas-lab',8094);
const SITE='http://127.0.0.1:3231', ENT='http://127.0.0.1:3177';
const {decideRedelivery}=loadTs('__ENTREGAS__/lib/operation/redelivery-request.ts');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const now=()=>new Date().toISOString();
const post=async(url,body,headers={})=>{const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>null)};};
async function until(label,fn,ms=20000){const end=Date.now()+ms;for(;;){const v=await fn();if(v)return v;if(Date.now()>end)throw Error('sem resultado: '+label);await sleep(500);}}
const worker=async()=>{const out=[];for(const mode of ['reconcile','drain']){const r=await fetch(ENT+'/api/integration/worker?mode='+mode,{headers:{authorization:'Bearer lab-reverse-secret'}});const t=await r.text();out.push(mode+' '+r.status+(r.ok?'':' '+t.slice(0,200)));}return out.join(' | ');};
const results=[];const check=(name,ok,extra='')=>{results.push(ok);console.log((ok?'OK   ':'FALHA ')+name+(extra?' — '+extra:''));};
let n=0;
async function newOrder(){
  const clientRequestId='ensaio_retentativa_'+String(++n).padStart(10,'0');
  const products=(await site.collection('CatalogoProdutos').get()).docs.map(d=>({id:d.id,...d.data()})).filter(p=>p.disponivel!==false&&!p.bundleItems&&Number(p.price)>0);
  for(const p of products){
    const price=Number(p.price);
    const order={clientRequestId,itens:[{id:p.id,quantity:2,selectedAddons:[],observation:''}],userName:'Cliente Ensaio',userPhone:'(34) 99999-0000',subtotal:price*2,taxaEntrega:0,desconto:0,total:price*2,endereco:'Rua de Teste, 15 - Centro',tipoEntrega:'delivery',metodoPagamento:'dinheiro',isAgendamento:false,customerSnapshot:{name:'Cliente Ensaio'},deliverySnapshot:{cep:'38700-000',street:'Rua de Teste',number:'15',district:'Centro',complement:'',reference:''}};
    let r=await post(SITE+'/api/orders',{subtotal:price*2,order});
    for(let i=0;i<3&&r.status===409&&/PRICE_CHANGED|DELIVERY_CHANGED/.test(r.body.error);i++){const fee=[6,7,5,8,10][i];order.taxaEntrega=fee;order.total=price*2+fee;r=await post(SITE+'/api/orders',{subtotal:price*2,order});}
    if(r.status===201)return {id:r.body.id,key:clientRequestId,total:order.total};
    console.log('  pedido recusado',r.status,r.body?.error,p.id);
    if(!/PRODUCT|ADDON|CART/.test(r.body?.error||''))break;
  }
  throw Error('não criou pedido');
}
const siteOrder=async id=>(await site.collection('Pedidos').doc(id).get()).data();
const delivery=id=>ent.collection('deliveries').doc('site-order-v1__'+id);
const fail=async(id,attempt)=>{await delivery(id).set({route_id:'route-ensaio-'+id,return_to_store:{attempt_id:attempt,route_id:'route-ensaio-'+id,at:now(),reason:'customer_absent'},completed:false,updated_at:now()},{merge:true});};
(async()=>{
  await site.doc('settings/loja').set({mode:'force_open'},{merge:true});
  const a=await newOrder();check('1 pedido criado no Site',Boolean(a.id),'total '+a.total);
  const d=await until('entrega criada',async()=>(await delivery(a.id).get()).data());check('2 Entregas recebeu o pedido assinado',true);
  await fail(a.id,'att-1');console.log('  worker',await worker());
  let o=await until('falha no Site',async()=>{const x=await siteOrder(a.id);return x.deliveryFailedAttemptId?x:null;});
  check('3 Site soube que a entrega falhou',o.deliveryFailedAttemptId==='att-1','contrato '+o.deliveryRedeliveryContract);
  let r=await post(SITE+'/api/customer/redelivery',{action:'request',orderId:a.id,trackingKey:a.key,reference:'ao lado da padaria'});
  check('4 cliente pediu nova tentativa',r.status===200,JSON.stringify(r.body).slice(0,140));
  let x=await until('pedido no Entregas',async()=>(await delivery(a.id).get()).data().redelivery_request);
  check('5 loja recebeu o pedido do cliente',x.status==='requested'&&x.attempt_id==='att-1',x.reference);
  r=await post(SITE+'/api/customer/redelivery',{action:'request',orderId:a.id,trackingKey:a.key,reference:'ao lado da padaria'});
  await sleep(1500);check('6 reenvio não duplica nem apaga',(await delivery(a.id).get()).data().redelivery_request.status==='requested','HTTP '+r.status);
  r=await post(SITE+'/api/customer/redelivery',{action:'request',orderId:a.id,trackingKey:'chave_errada_0000000000'});check('7 chave errada não entra',r.status===404);
  const dd=(await delivery(a.id).get()).data();await delivery(a.id).set({redelivery_request:decideRedelivery(dd,{decision:'confirmed',feeCents:700},now()),updated_at:now()},{merge:true});
  console.log('  worker',await worker());
  o=await until('decisão no Site',async()=>{const y=await siteOrder(a.id);return y.redelivery?.feeState==='proposed'?y:null;});
  check('8 Site recebeu confirmação com taxa',o.redelivery.feeCents===700,o.redelivery.status+' total '+o.total);
  r=await post(SITE+'/api/customer/redelivery',{action:'accept_fee',orderId:a.id,trackingKey:a.key,version:o.redelivery.version,feeCents:100});check('9 aceite com valor diferente é recusado',r.status===409,r.body?.error);
  r=await post(SITE+'/api/customer/redelivery',{action:'accept_fee',orderId:a.id,trackingKey:a.key,version:o.redelivery.version,feeCents:700});check('10 cliente aceitou a taxa',r.status===200);
  x=await until('aceite no Entregas',async()=>{const y=(await delivery(a.id).get()).data().redelivery_request;return y.fee_state==='accepted'?y:null;});
  o=await siteOrder(a.id);check('11 Entregas registrou o aceite; valor do pedido intacto',x.fee_cents===700&&o.total===a.total&&o.metodoPagamento==='dinheiro');
  console.log('  worker',await worker());await sleep(1000);
  o=await siteOrder(a.id);check('12 repetir o worker não muda nada',o.redelivery.feeState==='accepted'&&o.total===a.total);
  await ent.collection('routes').doc('route-2').set({id:'route-2',status:'active',started_at:now(),departure_time:now(),updated_at:now()});
  await delivery(a.id).set({route_id:'route-2',return_to_store:null,redispatch:{after_attempt_id:'att-1',at:now()},updated_at:now()},{merge:true});
  console.log('  worker',await worker());await sleep(1500);
  o=await siteOrder(a.id);check('13 nova saída chegou ao Site',o.deliveryTrackingEvent!=='delivery.failed',String(o.deliveryTrackingEvent)+' / '+o.status);
  await delivery(a.id).set({completed:true,completed_at:now(),updated_at:now()},{merge:true});
  console.log('  worker',await worker());await sleep(2000);
  o=await siteOrder(a.id);check('14 conclusão chegou ao Site',/entregue|conclu|finaliz/i.test(String(o.status)),String(o.status)+' / '+o.deliveryTrackingEvent);
  // Recusa pela loja
  const b=await newOrder();await until('entrega b',async()=>(await delivery(b.id).get()).data());await fail(b.id,'att-b');await worker();
  await until('falha b',async()=>(await siteOrder(b.id)).deliveryFailedAttemptId);
  await post(SITE+'/api/customer/redelivery',{action:'request',orderId:b.id,trackingKey:b.key});
  await until('pedido b',async()=>(await delivery(b.id).get()).data().redelivery_request);
  const bd=(await delivery(b.id).get()).data();await delivery(b.id).set({redelivery_request:decideRedelivery(bd,{decision:'declined'},now()),updated_at:now()},{merge:true});await worker();
  o=await until('recusa b',async()=>{const y=await siteOrder(b.id);return y.redelivery?.status==='declined'?y:null;});check('15 recusa da loja chega ao cliente',true);
  // Recusa definitiva: a falha já não vale no Entregas, mas o Site ainda mostra
  const c=await newOrder();await until('entrega c',async()=>(await delivery(c.id).get()).data());await fail(c.id,'att-c');await worker();
  await until('falha c',async()=>(await siteOrder(c.id)).deliveryFailedAttemptId);
  await delivery(c.id).set({return_to_store:{attempt_id:'att-outra',route_id:'route-ensaio-'+c.id,at:now(),reason:'customer_absent'}},{merge:true});
  await post(SITE+'/api/customer/redelivery',{action:'request',orderId:c.id,trackingKey:c.key});
  o=await until('recusa definitiva',async()=>{const y=await siteOrder(c.id);return y.redelivery?.status==='refused'?y:null;}).catch(()=>siteOrder(c.id));
  check('16 recusa definitiva tira "Solicitação recebida"',o.redelivery?.status==='refused',o.redelivery?.status);
  console.log('RESULTADO',results.filter(Boolean).length+'/'+results.length);
})().catch(e=>{console.log('FAIL',e.message);process.exit(1)});
