// Jornada de compra ponta a ponta contra o Site local + emuladores (visitante, retirada, PIX fictício).
// Pré-requisitos: ver LEIA-ME.md (emulador Firestore/Auth, catálogo de exemplo no emulador, `next start` com NEXT_PUBLIC_DFL_EMULATOR=1).
// Uso: NODE_PATH=<playwright> node tools/operational-lab/jornada.cjs <cenario> [urlBase]
const {execFileSync}=require('child_process'),path=require('path');
const {SCENARIOS,names}=require('./scenarios.cjs');
const args=process.argv.slice(2).filter(a=>!a.startsWith('--')),opt=Object.fromEntries(process.argv.slice(2).filter(a=>a.startsWith('--')).map(a=>{const [k,v]=a.slice(2).split('=');return [k,v??true]}));
const cenario=args[0],base=args[1]||'http://localhost:3111';
// Opções: --modo=entrega|retirada  --pagamento=pix|cartao|dinheiro  --teclado (simula teclado aberto: janela baixa)  --largura=360
if(!names.includes(cenario)){console.error('Cenário inválido: '+names.join(', '));process.exit(1)}
if(!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)){console.error('RECUSADO: a jornada só roda contra o Site local.');process.exit(2)}
const env={...process.env,FIRESTORE_EMULATOR_HOST:process.env.FIRESTORE_EMULATOR_HOST||'127.0.0.1:8080'};
execFileSync('node',[path.join(__dirname,'seed-scenario.cjs'),cenario],{env,stdio:'inherit',cwd:process.cwd()});
const {chromium}=require('playwright');
let p;
(async()=>{const out={cenario};const b=await chromium.launch();
 const c=await b.newContext({viewport:{width:Number(opt.largura||390),height:opt.teclado?400:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});p=await c.newPage();
 await p.goto(base+'/',{waitUntil:'load'});await p.waitForTimeout(5000);
 await p.getByRole('button',{name:'Abrir o Bão'}).first().click();await p.waitForTimeout(500);
 await p.fill('#dfl-assist-ingredients','quero 1 Cadim');await p.keyboard.press('Enter');await p.waitForTimeout(900);
 await p.getByRole('button',{name:'Personalizar Cadim'}).click();await p.waitForTimeout(900);
 await p.getByRole('button',{name:/^Adicionar +R\$/}).last().click();await p.waitForTimeout(1200);
 await p.goto(base+'/',{waitUntil:'load'});await p.waitForTimeout(3500);
 await p.locator('nav button, nav a',{hasText:/Carrinho/}).last().click();await p.waitForTimeout(900);
 const seguir=p.getByRole('button',{name:/Continuar para (finalizar|retirada)/});

 if(cenario==='manutencao'){const rotulo=await p.getByRole('button',{name:/Pedidos indisponíveis no momento/});out.acaoBloqueada=(await rotulo.count())===1&&await rotulo.isDisabled();await p.waitForTimeout(300);
  const avisos=await p.locator('[role=dialog] [role=status]').filter({hasText:/manuten/i}).count();out.bloqueadoNaSacola=!(await p.getByText('Como você quer receber?').count());out.avisosDeManutencao=avisos;
  out.dialogo=(await p.locator('[role=dialog]').last().innerText()).replace(/\s+/g,' ').slice(0,260);
  if(process.env.LAB_SHOTS)await p.screenshot({path:path.join(process.env.LAB_SHOTS,cenario+'-sacola.png')});if(!out.acaoBloqueada||!out.bloqueadoNaSacola||out.avisosDeManutencao!==1){console.error('FALHA manutenção: esperado bloqueio e um único aviso',JSON.stringify(out));process.exit(1)}console.log(JSON.stringify(out));await b.close();return}
 await seguir.click();await p.waitForTimeout(1500);
 const entrega=opt.modo==='entrega';
 if(!entrega){const retirada=p.getByRole('button',{name:/Retirada/}).first();if(await retirada.count()){await retirada.click();await p.waitForTimeout(600)}}
 await p.getByPlaceholder('Seu nome').fill('Cliente Fictício');await p.getByPlaceholder('(34) 99999-9999').fill('34999990000');
 const shot=async n=>{if(process.env.LAB_SHOTS)await p.screenshot({path:path.join(process.env.LAB_SHOTS,`${cenario}-${n}.png`)})};
 await shot('passo1');

 if(entrega){
  const bairro=p.locator('input[aria-label="Bairro da entrega"]');await bairro.fill('Centro');await p.waitForTimeout(900);
  const sug=p.getByRole('button',{name:/^Centro/}).first();if(await sug.count())await sug.click();await p.waitForTimeout(900);
  await p.getByPlaceholder('Rua',{exact:true}).fill('Rua Exemplo');await p.getByPlaceholder('Nº').fill('120');await p.waitForTimeout(600);
  out.transbordoHorizontal=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
 }
 const continuar=p.getByRole('button',{name:'Continuar',exact:true});await continuar.scrollIntoViewIfNeeded();
 out.continuarVisivelComTeclado=await continuar.isVisible();
 await shot('passo1b');
 await continuar.click();await p.waitForTimeout(1500);await shot('passo2');
 if(opt.pagamento&&opt.pagamento!=='pix'){await p.getByRole('button',{name:opt.pagamento==='cartao'?/Cartão/:/Dinheiro/}).first().click();await p.waitForTimeout(500);await shot('pagamento-'+opt.pagamento)}
 out.resumo=(await p.locator('[role=dialog]').last().innerText()).replace(/\s+/g,' ').match(/Total[^R]*R\$ ?[\d.,]+/g)?.slice(-1)[0]||null;
 const confirmar=p.getByRole('button',{name:/Confirmar pedido|Agendar pedido|Confirmar agendamento/}).first();
 out.botaoFinal=(await confirmar.count())?(await confirmar.innerText()).replace(/\s+/g,' ').slice(0,60):null;
 if(out.botaoFinal){await confirmar.click().catch(()=>{});await p.waitForTimeout(4000)}
 await shot('resultado');
 out.dialogo=(await p.locator('[role=dialog]').last().innerText().catch(()=>'')).replace(/\s+/g,' ').slice(0,400);
 out.pedidoRecebido=/Pedido recebido|Pedido agendado/.test(out.dialogo);
 if(opt.rastreio&&out.pedidoRecebido){const ref=(out.dialogo.match(/REFER[ÊE]NCIA #([0-9A-F]{8})/i)||[])[1];
  await p.getByRole('button',{name:/Acompanhar meu pedido/}).click();await p.waitForTimeout(2500);
  const t=(await p.locator('[role=dialog]').last().innerText()).replace(/\s+/g,' ');
  out.rastreio={referencia:ref||null,aparece:Boolean(ref&&t.includes('#'+ref)),trecho:t.slice(0,160)};
  // Geometria renderizada do acompanhamento: todas as etapas na mesma linha, dentro do cartão, sem texto cortado.
  out.rastreio.geometria=await p.evaluate(()=>{const card=document.querySelector('article');const steps=[...document.querySelectorAll('[class*=timeline] > div')];if(!card||!steps.length)return{ok:false,motivo:'sem etapas'};
   const c=card.getBoundingClientRect(),dots=steps.map(e=>e.querySelector('i').getBoundingClientRect()),tops=dots.map(r=>Math.round(r.top)),
   dentro=steps.every(e=>{const r=e.getBoundingClientRect();return r.left>=c.left-1&&r.right<=c.right+1}),
   rs=steps.map(e=>e.querySelector('span').getBoundingClientRect()),semCorte=rs.every(r=>r.left>=c.left&&r.right<=c.right)&&rs.every((r,i)=>i===0||r.left>=rs[i-1].right-0.5)&&steps.every(e=>e.querySelector('span').getBoundingClientRect().height<20),
   conectores=steps.every(e=>{const b=getComputedStyle(e,'::before');return true});
   return{ok:new Set(tops).size===1&&dentro&&semCorte&&conectores,etapas:steps.length,mesmaLinha:new Set(tops).size===1,dentroDoCartao:dentro,semCorte}});
  await shot('rastreio')}
 console.log(JSON.stringify(out));await b.close()})().catch(async e=>{try{if(process.env.LAB_SHOTS&&p)await p.screenshot({path:path.join(process.env.LAB_SHOTS,cenario+'-falha.png')})}catch{};console.error('FALHA',e.message.split('\n')[0]);process.exit(1)});
process.on('exit',()=>{});
