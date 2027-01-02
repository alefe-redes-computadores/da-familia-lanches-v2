// Demais estados do chat: boas-vindas, sugestões, ajuda e guia (fotos para conferência).
const {chromium,devices}=require('playwright');const base='http://127.0.0.1:'+process.argv[2],SHOTS='__LAB__/shots/conversa/';
(async()=>{const b=await chromium.launch();const c=await b.newContext({...devices['Pixel 7'],viewport:{width:360,height:800},deviceScaleFactor:1,serviceWorkers:'block'});const p=await c.newPage();
 await p.goto(base+'/',{waitUntil:'load'});await p.waitForTimeout(3500);await p.getByRole('button',{name:'Abrir o Bão'}).first().click();const i=p.locator('#dfl-assist-ingredients');await i.waitFor();await p.waitForTimeout(2000);
 await p.screenshot({path:SHOTS+'inicio.png'});
 await i.fill('lanche para 2 pessoas até 60 reais');await i.press('Enter');await p.waitForTimeout(2500);await p.screenshot({path:SHOTS+'sugestao.png'});
 await p.getByRole('button',{name:'Ajuda',exact:true}).click();await p.waitForTimeout(800);await p.screenshot({path:SHOTS+'ajuda.png'});
 const g=p.getByRole('button',{name:/guia|como (pedir|comprar)/i}).first();if(await g.count()){await g.click();await p.waitForTimeout(800);await p.screenshot({path:SHOTS+'guia.png'})}
 console.log('LAB OK telas');await b.close();process.exit(0)})().catch(e=>{console.log('LAB FALHA',e.message.split('\n')[0]);process.exit(1)});
