// Mesmas ações em duas compilações (produção × candidata). Mediana de 5, rede 1,6 Mbps/150 ms, CPU 4x mais lenta.
const {chromium,devices}=require('playwright');const port=process.argv[2];const base='http://127.0.0.1:'+port+'/';
(async()=>{const b=await chromium.launch();const runs=[];
for(let i=0;i<5;i++){const c=await b.newContext({...devices['Pixel 7'],viewport:{width:360,height:740},deviceScaleFactor:1,serviceWorkers:'block'});const p=await c.newPage();const s=await c.newCDPSession(p);
 await s.send('Network.enable');await s.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:200000,uploadThroughput:90000});await s.send('Emulation.setCPUThrottlingRate',{rate:4});const r={};
 try{let t=Date.now();await p.goto(base,{waitUntil:'commit'});const card=p.locator('a[aria-label^="Ver opções de "]');await card.first().waitFor({timeout:90000});r.cardapio=Date.now()-t;
  await p.waitForLoadState('load',{timeout:90000});await p.waitForTimeout(6000);
  r.kb=await p.evaluate(()=>Math.round(performance.getEntriesByType('resource').filter(e=>/\.js/.test(e.name)).reduce((x,e)=>x+e.encodedBodySize,0)/1024));
  t=Date.now();await p.getByRole('combobox').first().fill('bitela');await p.waitForFunction(()=>{const l=[...document.querySelectorAll('a[aria-label^="Ver opções de "]')];return l.length>0&&l.every(e=>/bitela/i.test(e.getAttribute('aria-label')))},null,{timeout:30000});r.busca=Date.now()-t;
  await p.keyboard.press('Escape');t=Date.now();await card.first().click();const d=p.getByRole('dialog').first();await d.waitFor({timeout:30000});const add=d.getByRole('button',{name:/adicionar/i}).last();await add.waitFor();r.produto=Date.now()-t;
  t=Date.now();await add.click();await p.waitForFunction(()=>[...document.querySelectorAll('[aria-label^="Abrir carrinho, "]')].some(e=>!/, 0 /.test(e.getAttribute('aria-label'))),null,{timeout:30000});r.sacola=Date.now()-t;
 }catch(e){r.erro=e.message.split('\n')[0].slice(0,100)}
 runs.push(r);await c.close();}
const med=k=>{const v=runs.map(r=>r[k]).filter(x=>x!==undefined).sort((a,b)=>a-b);return v[v.length>>1]+(v.length<5?'('+v.length+'/5)':'')};
console.log('LAB',process.argv[2],['cardapio','kb','busca','produto','sacola'].map(k=>k+'='+med(k)).join(' '),runs.find(r=>r.erro)?.erro||'');await b.close()})();
