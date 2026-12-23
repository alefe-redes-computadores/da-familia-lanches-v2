// Conversas realistas no app real (dados fictícios): resposta útil, ação tocável, sem estouro e sem erro.
const assert=require('node:assert/strict');const {chromium,devices}=require('playwright');
const L='__SITE__/node_modules/firebase-admin/lib/';const {initializeApp}=require(L+'app'),{getFirestore}=require(L+'firestore');initializeApp({projectId:'da-familia-lanches'});const db=getFirestore();
const base='http://127.0.0.1:'+process.argv[2],SHOTS='__LAB__/shots/conversa/';require('fs').mkdirSync(SHOTS,{recursive:true});
(async()=>{
 await db.doc('settings/paymentFacts').set({facts:[{category:'voucher',name:'Alelo',status:'refused',note:''}],disabledMethods:[]});
 await db.doc('settings/storeProfile').set({name:'Da Família Lanches',street:'Rua do Laboratório, 10',district:'Centro',city:'Patos de Minas',state:'MG',reference:'ao lado da praça'});
 const b=await chromium.launch();
 for(const w of [320,412]){
  const c=await b.newContext({...devices['Pixel 7'],viewport:{width:w,height:800},deviceScaleFactor:1,serviceWorkers:'block'});const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/',{waitUntil:'load'});await p.waitForTimeout(3500);await p.getByRole('button',{name:'Abrir o Bão'}).first().click();const i=p.getByRole('searchbox').last();await i.waitFor();await p.waitForTimeout(1500);
  const say=async(q,re,name)=>{await i.fill(q);await i.press('Enter');await p.waitForTimeout(1800);const card=p.getByRole('status',{name:'Orientação do Bão'}).last();try{const t=(await card.textContent()).replace(/\s+/g,' ');for(const r of re)assert.match(t,r);for(const a of await card.locator('a,button').all()){const box=await a.boundingBox();assert.ok(box&&box.height>=44,'ação pequena')}assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'estouro');await card.scrollIntoViewIfNeeded();await p.screenshot({path:SHOTS+w+'-'+name+'.png'});console.log('LAB OK',w,name)}catch(e){console.log('LAB FALHA',w,name,e.message.split('\n')[0].slice(0,200))}};
  await say('Escolhi cartão na entrega, mas não vou estar em casa. Posso pagar antes?',[/Pix/,/não altero o pedido/i,/Combinar pagamento com a equipe/,/Consultar meus pedidos/],'antecipado');
  await say('vcs aceita alelo e onde vcs ficam?',[/Não aceitamos Alelo/,/Rua do Laboratório, 10/,/Abrir no mapa/,/Copiar endereço/],'composta');
  await say('qual o zap de vcs',[/WhatsApp/,/Abrir WhatsApp/],'zap');
  await say('tem ifood?',[/Consultar a loja na plataforma/,/Não consigo conferir/],'ifood');
  await say('vocês têm iFood e Instagram?',[/iFood/,/Novidades e promoções/],'canais');
  // Canal criado com a conversa aberta: vale sem recarregar.
  await db.doc('settings/officialChannels').set({channels:{'x-zapfood':{label:'ZapFood',kind:'platform',url:'https://zapfood.example/loja'}}},{merge:true});await p.waitForTimeout(2500);
  await say('vocês estão no zapfood?',[/ZapFood/,/Consultar a loja na plataforma/],'canal-novo');
  await db.doc('settings/officialChannels').set({channels:{'x-zapfood':{label:'ZapFood',kind:'communication',purpose:'Cupons da semana.',url:'https://zapfood.example/loja'}}},{merge:true});
  await say('e o zapfood?',[/ZapFood: cupons da semana/],'canal-outra-finalidade');
  await say('vocês têm iFood e Instagram?',[/Para pedir: iFood/,/Instagram: novidades e promoções/],'ifood-e-instagram');
  await db.doc('settings/officialChannels').set({channels:{'x-zapfood':{label:'ZapFood',kind:'platform',url:'https://zapfood.example/loja',enabled:false}}},{merge:true});await p.waitForTimeout(2500);
  await say('vocês estão no zapfood?',[/não estamos no ZapFood/],'canal-desativado');
  await db.doc('settings/officialChannels').delete();
  console.log(errors.length?'LAB FALHA erros '+errors[0]:'LAB OK sem erros '+w);await c.close();
 }
 await b.close();process.exit(0);
})().catch(e=>{console.log('LAB FALHA geral',e.message);process.exit(1)});
