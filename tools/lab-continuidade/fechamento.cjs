// Sacola e fechamento em 320/390/430: controles sobrepostos, estouro lateral e onde o cupom é pedido.
const {chromium,devices}=require('playwright');const port=process.argv[2];const SHOTS=process.env.DFL_LAB_SHOTS||'__LAB__/shots/chk/';
const measure=()=>{const root=[...document.querySelectorAll('[role="dialog"]')].filter(e=>e.getBoundingClientRect().height>0).pop()||document.body;
 const list=[...root.querySelectorAll('button,a[href],input,select,textarea,summary')].filter(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return e.checkVisibility()&&r.width>2&&r.height>2&&s.visibility!=='hidden'&&s.opacity!=='0'});
 const bad=[];for(const e of list){e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();const top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);if(top&&top!==e&&!e.contains(top)&&!top.contains(e)&&!(top.closest('label')?.contains(e)))bad.push((e.getAttribute('aria-label')||e.textContent||e.getAttribute('placeholder')||e.tagName).trim().slice(0,30)+' <- '+(top.textContent||top.tagName).trim().slice(0,30))}
 return {controles:list.length,cobertos:bad,estouro:Math.max(document.documentElement.scrollWidth-innerWidth,root.scrollWidth-root.clientWidth)}};
(async()=>{const b=await chromium.launch();for(const w of [320,390,430]){const c=await b.newContext({...devices['Pixel 7'],viewport:{width:w,height:780},deviceScaleFactor:1,serviceWorkers:'block'});const p=await c.newPage();p.on('pageerror',e=>console.log('LAB ERRO',e.message.slice(0,150)));
 try{await p.goto('http://127.0.0.1:'+port+'/',{waitUntil:'load'});await p.waitForTimeout(3500);
 await p.locator('a[aria-label^="Ver opções de "]:visible').first().click();await p.getByRole('dialog').first().waitFor();await p.waitForTimeout(1200);await p.screenshot({path:SHOTS+'produto-'+w+'.png'});console.log('LAB',w,'botoes',JSON.stringify((await p.getByRole('dialog').first().getByRole('button').allTextContents()).slice(-5)));await p.getByRole('dialog').first().getByRole('button',{name:/adicionar/i}).last().click();await p.waitForTimeout(2000);await p.screenshot({path:SHOTS+'apos-'+w+'.png'});
 await p.getByRole('button',{name:'Ver carrinho'}).click();await p.waitForTimeout(2500);
 console.log('LAB',w,'sacola',JSON.stringify(await p.evaluate(measure)));await p.screenshot({path:SHOTS+'sacola-'+w+'.png'});
 const go=p.getByRole('button',{name:/^Continuar para|Pedidos indisponíveis|Revise/}).first();console.log('LAB',w,'botao',await go.textContent(),await go.isEnabled());
 if(await go.isEnabled()){await go.click();await p.waitForTimeout(3500);console.log('LAB',w,'fechamento',JSON.stringify(await p.evaluate(measure)));await p.screenshot({path:SHOTS+'fech-'+w+'.png'});
  console.log('LAB',w,'cupom no fechamento',await p.getByText('Tem cupom ou benefício?').count())}
 }catch(e){console.log('LAB',w,'FALHA',e.message.split('\n')[0].slice(0,160));await p.screenshot({path:SHOTS+'erro-'+w+'.png'})}
 await c.close()}await b.close()})();
