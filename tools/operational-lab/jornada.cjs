// Jornada de compra ponta a ponta contra o Site local + emuladores (visitante, retirada, PIX fictício).
// Pré-requisitos: ver LEIA-ME.md (emulador Firestore/Auth, catálogo de exemplo no emulador, `next start` com NEXT_PUBLIC_DFL_EMULATOR=1).
// Uso: NODE_PATH=<playwright> node tools/operational-lab/jornada.cjs <cenario> [urlBase]
const {execFileSync}=require('child_process'),path=require('path');
const {SCENARIOS,names}=require('./scenarios.cjs');
const cenario=process.argv[2],base=process.argv[3]||'http://localhost:3111';
if(!names.includes(cenario)){console.error('Cenário inválido: '+names.join(', '));process.exit(1)}
if(!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)){console.error('RECUSADO: a jornada só roda contra o Site local.');process.exit(2)}
const env={...process.env,FIRESTORE_EMULATOR_HOST:process.env.FIRESTORE_EMULATOR_HOST||'127.0.0.1:8080'};
execFileSync('node',[path.join(__dirname,'seed-scenario.cjs'),cenario],{env,stdio:'inherit',cwd:process.cwd()});
const {chromium}=require('playwright');
let p;
(async()=>{const out={cenario};const b=await chromium.launch();
 const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});p=await c.newPage();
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
 const retirada=p.getByRole('button',{name:/Retirada/}).first();if(await retirada.count()){await retirada.click();await p.waitForTimeout(600)}
 await p.getByPlaceholder('Seu nome').fill('Cliente Fictício');await p.getByPlaceholder('(34) 99999-9999').fill('34999990000');
 const shot=async n=>{if(process.env.LAB_SHOTS)await p.screenshot({path:path.join(process.env.LAB_SHOTS,`${cenario}-${n}.png`)})};
 await shot('passo1');
 await p.getByRole('button',{name:'Continuar',exact:true}).click();await p.waitForTimeout(1500);await shot('passo2');
 const confirmar=p.getByRole('button',{name:/Confirmar pedido|Agendar pedido|Confirmar agendamento/}).first();
 out.botaoFinal=(await confirmar.count())?(await confirmar.innerText()).replace(/\s+/g,' ').slice(0,60):null;
 if(out.botaoFinal){await confirmar.click().catch(()=>{});await p.waitForTimeout(4000)}
 await shot('resultado');
 out.dialogo=(await p.locator('[role=dialog]').last().innerText().catch(()=>'')).replace(/\s+/g,' ').slice(0,260);
 out.pedidoRecebido=/Pedido recebido|Pedido agendado/.test(out.dialogo);
 console.log(JSON.stringify(out));await b.close()})().catch(async e=>{try{if(process.env.LAB_SHOTS&&p)await p.screenshot({path:path.join(process.env.LAB_SHOTS,cenario+'-falha.png')})}catch{};console.error('FALHA',e.message.split('\n')[0]);process.exit(1)});
process.on('exit',()=>{});
