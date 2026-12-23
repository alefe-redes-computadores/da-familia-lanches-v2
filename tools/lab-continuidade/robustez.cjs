const {chromium,devices}=require('playwright');const port=process.argv[2];const base='http://127.0.0.1:'+port+'/';
const S='__LAB__/shots/';
async function flow(label,init,{slow=false,shot=false}={}){
 const b=await chromium.launch();const c=await b.newContext({...devices['Pixel 7'],viewport:{width:360,height:740},deviceScaleFactor:1});
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message.slice(0,120)));
 if(init)await p.addInitScript(init);
 if(slow){const s=await c.newCDPSession(p);await s.send('Network.enable');await s.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:200000,uploadThroughput:90000});await s.send('Emulation.setCPUThrottlingRate',{rate:4});}
 const t=Date.now(),r={};
 try{
  await p.goto(base,{waitUntil:'commit'});
  const search=p.getByPlaceholder('O que vamos pedir hoje?');await search.waitFor({timeout:30000});
  await p.locator('[aria-label="Carregando cardápio"]').waitFor({state:'detached',timeout:30000});r.cardapio=Date.now()-t;
  if(shot)await p.screenshot({path:S+'rob-home.png'});
  let t2=Date.now();await search.fill('uai');await p.getByText(/Combo 4 Uai/i).first().waitFor();r.busca=Date.now()-t2;
  t2=Date.now();await p.getByRole('button',{name:/^(Escolher|Adicionar|Personalizar|Pedir)/}).filter({visible:true}).first().click();await p.getByRole('dialog').first().waitFor({timeout:15000});r.produto=Date.now()-t2;
  if(shot)await p.screenshot({path:S+'rob-produto.png'});
  t2=Date.now();const add=p.getByRole('dialog').first().getByRole('button',{name:/adicionar|colocar/i}).last();await add.click();r.sacola=Date.now()-t2;await p.waitForTimeout(800);
  r.itens=await p.evaluate(()=>{try{return JSON.parse(localStorage.getItem('dfl-cart-storage')).state.items.length}catch(e){return 'sem gravação'}});
  if(shot)await p.screenshot({path:S+'rob-depois.png'});
 }catch(e){r.falha=e.message.split('\n').slice(0,4).join(' / ').slice(0,400);await p.screenshot({path:S+'rob-falha.png'})}
 console.log('LAB',label,JSON.stringify(r),'erros',errors.length,errors.slice(0,2).join(' | '));await b.close();
}
(async()=>{
 await flow('normal',null,{shot:true});
 await flow('corrompido',()=>{if(sessionStorage.getItem('x'))return;sessionStorage.setItem('x','1');for(const k of ['dfl-cart-storage','dfl-reserve-v1','dfl-public-catalog','dfl-visitor','dfl-favorites','dfl-bao-conversation','dfl-checkout-draft'])localStorage.setItem(k,'{quebrado');const g=Storage.prototype.getItem;Storage.prototype.getItem=function(k){const v=g.call(this,k);return String(k).startsWith('dfl')&&v===null?'{"lixo":[':v}});
 await flow('cheio',()=>{Storage.prototype.setItem=function(){throw new DOMException('cheio','QuotaExceededError')}});
 await flow('rede-lenta',null,{slow:true});
})();
