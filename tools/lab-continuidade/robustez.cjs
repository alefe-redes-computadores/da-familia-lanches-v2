// Armazenamento corrompido/cheio, rede lenta e queda de conexão: cada cenário comprova busca, produto, sacola e recarga.
const {chromium,devices}=require('playwright');const port=process.argv[2];const base='http://127.0.0.1:'+port+'/';
const SHOTS=process.env.DFL_LAB_SHOTS||'__LAB__/shots/';
const CORRUPT=()=>{if(sessionStorage.getItem('x'))return;sessionStorage.setItem('x','1');for(const k of ['dfl-cart-storage','dfl-reserve-v1','dfl-public-catalog','dfl-bao-conversation','dfl-checkout-draft','dfl-favorites','dfl-recently-viewed','dfl-visitor'])localStorage.setItem(k,'{quebrado');};
const WRONG=()=>{if(sessionStorage.getItem('x'))return;sessionStorage.setItem('x','1');localStorage.setItem('dfl-cart-storage',JSON.stringify({state:{items:'nao-e-lista'},version:0}));localStorage.setItem('dfl-reserve-v1','null');};
const FULL=()=>{Storage.prototype.setItem=function(){throw new DOMException('cheio','QuotaExceededError')}};
const BLOCKED=()=>{for(const n of ['localStorage','sessionStorage'])Object.defineProperty(window,n,{get(){throw new DOMException('bloqueado','SecurityError')}})};
async function run(label,init,opts={}){
 const b=await chromium.launch();const c=await b.newContext({...devices['Pixel 7'],viewport:{width:360,height:740},deviceScaleFactor:1});
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message.slice(0,140)));
 if(init)await p.addInitScript(init);
 if(opts.slow){const s=await c.newCDPSession(p);await s.send('Network.enable');await s.send('Network.emulateNetworkConditions',{offline:false,latency:400,downloadThroughput:50000,uploadThroughput:20000});await s.send('Emulation.setCPUThrottlingRate',{rate:4});}
 const r={};let step='abrir';
 const cartCount=()=>p.evaluate(()=>Math.max(0,...[...document.querySelectorAll('[aria-label^="Abrir carrinho, "]')].map(e=>Number(e.getAttribute('aria-label').match(/\d+/)[0]))));
 try{
  let t=Date.now();await p.goto(base,{waitUntil:'commit'});
  await p.locator('a[aria-label^="Ver opções de "]').first().waitFor({timeout:90000});r.cardapioMs=Date.now()-t;
  await p.waitForLoadState('load',{timeout:90000});await p.waitForTimeout(opts.slow?8000:2000);
  if(opts.offline){await c.setOffline(true);r.offline=true;}
  step='busca';const search=p.getByPlaceholder('O que vamos pedir hoje?');t=Date.now();await search.fill('bitelo');
  await p.getByText(/^\d+ resultados?$/).first().waitFor({timeout:30000});
  const hits=await p.locator('a[aria-label^="Ver opções de "]:visible').evaluateAll(l=>l.map(e=>e.getAttribute('aria-label').slice(14)));
  if(!hits.length||!hits.every(n=>/bitel/i.test(n)))throw new Error('resultado errado: '+hits.join(','));r.buscaMs=Date.now()-t;r.achou=hits.length;
  await search.press('Escape');
  step='produto';t=Date.now();await p.locator('a[aria-label^="Ver opções de "]:visible').first().click();
  const dialog=p.getByRole('dialog').first();await dialog.waitFor({timeout:30000});r.produtoMs=Date.now()-t;
  step='adicionar';t=Date.now();await dialog.getByRole('button',{name:/adicionar/i}).last().click();
  await p.waitForFunction(()=>[...document.querySelectorAll('[aria-label^="Abrir carrinho, "]')].some(e=>!/, 0 /.test(e.getAttribute('aria-label'))),null,{timeout:20000});
  r.sacolaMs=Date.now()-t;r.itens=await cartCount();await p.waitForTimeout(600);r.dialogoFechou=await dialog.isHidden();
  r.gravado=await p.evaluate(()=>{try{return JSON.parse(localStorage.getItem('dfl-cart-storage')).state.items.length}catch(e){return 'não'}});
  step='recarregar';if(opts.offline){await p.reload({waitUntil:'load'}).catch(e=>r.recargaOffline=e.message.split('\n')[0].slice(0,80));if(!r.recargaOffline)r.recargaOffline=(await p.locator('h1').first().textContent()).trim().slice(0,60);await c.setOffline(false);}
  await p.reload({waitUntil:'load',timeout:90000});await p.locator('a[aria-label^="Ver opções de "]').first().waitFor({timeout:90000});await p.waitForTimeout(opts.slow?8000:2000);
  r.itensAposRecarga=await cartCount();
 }catch(e){r.falhou=step+': '+e.message.split('\n')[0].slice(0,160);await p.screenshot({path:SHOTS+'rob-'+label+'.png'}).catch(()=>{})}
 console.log('LAB',label,JSON.stringify(r),'erros',errors.length,[...new Set(errors)].slice(0,3).join(' | '));await b.close();
}
(async()=>{
 await run('normal');
 await run('corrompido',CORRUPT);
 await run('formato-errado',WRONG);
 await run('cheio',FULL);
 await run('bloqueado',BLOCKED);
 await run('rede-lenta',null,{slow:true});
 await run('queda-rede',null,{offline:true});
})();
