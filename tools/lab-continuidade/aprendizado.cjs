// Central de Conhecimento: a lacuna aparece, o administrador resolve, o Bão melhora; desligar desfaz. Dados fictícios.
// Rodar com firestore.rules copiado sobre tools/admin-local/rules.txt (restaurar depois). open = sessão de admin do laboratório.
const assert=require('node:assert/strict');const {chromium,devices}=require('playwright');const open=require('./probe-port.cjs');
const L='__SITE__/node_modules/firebase-admin/lib/';const {initializeApp}=require(L+'app'),{getFirestore}=require(L+'firestore');initializeApp({projectId:'da-familia-lanches'});const db=getFirestore();
const port=process.argv[2],base='http://127.0.0.1:'+port,SHOTS='__LAB__/shots/bao/';require('fs').mkdirSync(SHOTS,{recursive:true});
let n=0;const step=async(name,fn)=>{try{const d=await fn();console.log('LAB OK',++n,name,d||'')}catch(e){console.log('LAB FALHA',++n,name,e.message.split('\n')[0].slice(0,220))}};
(async()=>{
 const day=new Date(Date.now()-3*3600000).toISOString().slice(0,10);
 await db.doc('bao_signals/'+day).set({unanswered:{alelo:5,estacionamento:3},search:{turbinado:4,pizza:2,combos:2,combo:2},refusal:{PRODUCT_UNAVAILABLE:3}});
 await db.doc('settings/baoKnowledge').delete();await db.doc('store_private/baoIgnored').delete();
 await db.doc('settings/paymentFacts').set({facts:[],disabledMethods:[]});
 const b=await chromium.launch();
 const customer=async(fn)=>{const c=await b.newContext({...devices['Pixel 7'],viewport:{width:360,height:740},deviceScaleFactor:1,serviceWorkers:'block'});const p=await c.newPage();try{await p.goto(base+'/',{waitUntil:'load'});await p.waitForTimeout(3500);return await fn(p)}finally{await c.close()}};
 const say=async(p,q)=>{const i=p.getByRole('searchbox').last();await i.fill(q);await i.press('Enter');await p.waitForTimeout(1800);return (await p.getByRole('dialog').last().textContent()).replace(/\s+/g,' ')};
 const bao=async p=>{await p.getByRole('button',{name:'Abrir o Bão'}).first().click();await p.getByRole('searchbox').last().waitFor();await p.waitForTimeout(1500)};
 const ask=q=>customer(async p=>{await bao(p);return say(p,q)});
 const found=q=>customer(async p=>{await p.getByRole('combobox').first().fill(q);await p.waitForTimeout(2000);return p.locator('a[aria-label^="Ver opções de "]').count()});
 let a;const central=async(w=390)=>{a=await open(port,w,844);const p=a.p;await p.getByRole('button',{name:'Gestão'}).first().click();await p.getByRole('button',{name:/Bão Gestor/}).first().click();await p.getByText('Oportunidades de aprendizado').waitFor();await p.waitForTimeout(2500);return p};
 const done=async()=>{await a.b.close()};
 const shot=(p,name)=>p.locator('#bao-gestor').evaluate(e=>e.scrollIntoView()).then(()=>p.screenshot({path:SHOTS+name+'.png'}));
 const category=async(p,title)=>{await p.getByRole('button',{name:new RegExp(title)}).first().click();await p.waitForTimeout(600)};
 const card=(p,term)=>p.locator('article').filter({hasText:'“'+term+'”'});

 await step('antes: o Bão não sabe de estacionamento',async()=>{const t=await ask('tem estacionamento?');assert.doesNotMatch(t,/vaga na porta/);});
 await step('antes: busca pelo apelido não acha',async()=>{assert.equal(await found('turbinado'),0)});
 await step('central organizada por categoria, sem repetir plural',async()=>{const p=await central();await shot(p,'central-390');
   for(const t of ['Cardápio e ingredientes','Pagamentos','Informações da loja','Demandas não atendidas'])assert.ok(await p.getByRole('button',{name:new RegExp(t)}).count());
   await category(p,'Pagamentos');assert.equal(await card(p,'alelo').count(),1);await shot(p,'pagamentos-390');await p.getByRole('button',{name:'Voltar para o Bão Gestor'}).click();
   await category(p,'Cardápio e ingredientes');await done();});
 await step('resposta oficial escrita no painel',async()=>{const p=await central();await category(p,'Informações da loja');await card(p,'estacionamento').getByRole('button',{name:'Escrever resposta'}).click();await p.locator('textarea').last().fill('Temos vaga na porta.');await p.getByRole('button',{name:'Ensinar o Bão'}).click();await p.getByText('Pronto. O Bão já responde com isso.').waitFor();await done();});
 await step('depois: o Bão responde sem nova publicação',async()=>{assert.match(await ask('tem estacionamento?'),/vaga na porta/)});
 await step('nome que não existe é recusado; apelido válido é aceito',async()=>{const p=await central();await category(p,'Demandas não atendidas');await card(p,'turbinado').getByRole('button',{name:'É outro nome'}).click();await p.locator('input[list="bao-nomes"]').fill('qwzxv');await p.getByRole('button',{name:'Ensinar o Bão'}).click();await p.getByText(/Não achei isso no cardápio/).waitFor();
   await p.locator('input[list="bao-nomes"]').fill('Combo Bitela');await shot(p,'demanda-390');await p.getByRole('button',{name:'Ensinar o Bão'}).click();await p.getByText('Pronto. A busca e o Bão já entendem esse nome.').waitFor();await done();});
 await step('depois: a busca pelo apelido acha',async()=>{const c=await found('turbinado');assert.ok(c>0,'achou '+c);return c+' resultado(s)'});
 await step('pagamento cadastrado responde e sai das pendências',async()=>{await db.doc('settings/paymentFacts').set({facts:[{category:'voucher',name:'Alelo',status:'accepted',note:''}],disabledMethods:[]});assert.match(await ask('vocês aceitam alelo?'),/Aceitamos Alelo/);
   const p=await central();await category(p,'Pagamentos');assert.equal(await card(p,'alelo').count(),0);await p.getByRole('button',{name:'Filtrar por situação'}).click();await p.getByRole('button',{name:'Respondidas'}).click();await card(p,'alelo').getByText(/Aceitamos Alelo/).waitFor();await done();});
 await step('mudança contraditória vale na hora',async()=>{await db.doc('settings/paymentFacts').set({facts:[{category:'voucher',name:'Alelo',status:'refused',note:''}],disabledMethods:[]});const t=await ask('vocês aceitam alelo?');assert.match(t,/Não aceitamos Alelo/);});
 await step('desligar o ensinado desfaz, inclusive na conversa retomada',async()=>{await customer(async p=>{await bao(p);assert.match(await say(p,'tem estacionamento?'),/vaga na porta/);
   const q=await central();await category(q,'O que você ensinou');await shot(q,'ensinado-390');for(const s of await q.getByRole('switch').all()){await s.click();await q.getByText(/Desligado\. O Bão deixou/).waitFor();await q.waitForTimeout(600)}await done();
   await p.waitForTimeout(1500);const t=(await p.getByRole('dialog').last().textContent());assert.doesNotMatch(t,/vaga na porta/,'conversa aberta');await p.reload({waitUntil:'load'});await p.waitForTimeout(3000);await bao(p);assert.doesNotMatch((await p.getByRole('dialog').last().textContent()),/vaga na porta/,'conversa retomada')});
   assert.equal(await found('turbinado'),0,'apelido desligado');});
 await step('ignorar e voltar',async()=>{const p=await central();await category(p,'Demandas não atendidas');await card(p,'pizza').getByRole('button',{name:'Ignorar'}).click();await p.waitForTimeout(2500);assert.equal(await card(p,'pizza').count(),0);await p.getByRole('button',{name:'Filtrar por situação'}).click();await p.getByRole('button',{name:'Ignoradas'}).click();await card(p,'pizza').getByRole('button',{name:'Voltar a acompanhar'}).click();await done();});
 await step('aparece no cardápio e na loja, onde se resolve',async()=>{const p=await central();await p.getByRole('button',{name:'Gestão'}).first().click();await p.getByRole('button',{name:/^Cardápio/}).first().click();await p.getByText(/Complete a composição|Clientes procuraram|assuntos que os clientes/).first().waitFor({timeout:20000});await p.screenshot({path:SHOTS+'cardapio-390.png'});await done();});
 await step('larguras 320 e 412 sem estouro',async()=>{for(const w of [320,412]){const p=await central(w);await shot(p,'central-'+w);for(const t of ['','Demandas não atendidas']){if(t)await category(p,t);const o=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);assert.ok(o<=0,w+' '+o)}await shot(p,'demanda-'+w);await done()}});
 await step('cliente não grava conhecimento nem lê o privado',async()=>{const url='http://127.0.0.1:8080/v1/projects/da-familia-lanches/databases/(default)/documents/';const w=await fetch(url+'settings/baoKnowledge',{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({fields:{answers:{arrayValue:{}}}})});assert.equal(w.status,403,'escrita '+w.status);assert.equal((await fetch(url+'store_private/baoIgnored')).status,403);assert.equal((await fetch(base+'/api/admin/bao-signals',{method:'POST',body:'{"action":"ignore","term":"pizza"}'})).status,401);});
 await b.close();process.exit(0);
})().catch(e=>{console.log('LAB FALHA geral',e.message);process.exit(1)});
