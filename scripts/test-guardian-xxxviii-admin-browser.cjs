"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const deps=path.join(process.env.RUNNER_TEMP,"dfl-platform-browser","node_modules"),{chromium}=require(path.join(deps,"playwright")),esbuild=require(path.join(deps,"esbuild"));
const fixtures={"./SiteMessagingRecovery":"export const SiteMessagingRecovery=()=>null","./AdminPixConfirmation":"export const AdminPixConfirmation=()=>null",
 // Sem rede: o rodapé não pode depender do modo que a loja real está usando no dia.
 "@/lib/firestoreClient":"export const loadFirestore=()=>Promise.reject(new Error('offline'))"};
const entry=`
import React,{useState} from "react";
import {createRoot} from "react-dom/client";
import {OrderCard} from "./src/components/layout/OrderCard";
import {Footer} from "./src/components/layout/Footer";
const general="Observação sintética geral: entregar somente na entrada.\\n"+"Texto longo sem corte. ".repeat(12);
const perItem="Observação sintética do item: sem cebola. "+"Complemento longo. ".repeat(10);
const order={id:"fixture-order-000001",status:"Pendente",data:Date.now(),sourceSystem:"dfl_site",checkoutChannel:"site",userName:"Cliente sintético de nome muito longo",tipoEntrega:"delivery",total:67.5,metodoPagamento:"dinheiro",trocoPara:100,observacao:general,deliverySnapshot:{street:"Rua de teste "+"muito longa ".repeat(8),number:"123",district:"Centro",complement:"Fundos",reference:"Portão de teste",city:"Patos de Minas",cep:"00000-000"},itens:[{id:"p1",name:"Combo sintético",quantity:2,price:20,components:[{name:"Lanche sintético",quantity:2}],observation:perItem,selectedAddons:[{id:"a1",name:"Adicional de teste",price:2}]},{id:"p2",name:"Segundo item",quantity:1,price:20,observation:"Observação do segundo item"}]};
globalThis.general=general;globalThis.perItem=perItem;globalThis.calls=0;globalThis.printCalls=0;globalThis.confirmResult=false;
function Fixture(){const [tab,setTab]=useState(null),[pickup,setPickup]=useState(false),[method,setMethod]=useState("dinheiro"),[incomplete,setIncomplete]=useState(false);globalThis.setIncomplete=setIncomplete;globalThis.setPickup=setPickup;globalThis.setMethod=setMethod;const pedido={...order,...(incomplete?{itens:[{...order.itens[0],components:[]},order.itens[1]]}:{}),metodoPagamento:method,...(pickup?{tipoEntrega:"pickup",status:"Pronto"}:{})};const props={pedido,updateStatus:async()=>{globalThis.calls++;await new Promise(r=>setTimeout(r,200));return globalThis.confirmResult},imprimirPedido:()=>{globalThis.printCalls++}};return <main><div id="queue"><OrderCard {...props} density="rush" onSelect={t=>setTab(t)}/></div>{tab&&<div id="inspector"><button onClick={()=>setTab(null)}>Fechar ficha</button><OrderCard key={tab} {...props} forceExpanded inspector initialTab={tab}/></div>}<Footer/></main>}
createRoot(document.getElementById("root")).render(<Fixture/>);
`;
(async()=>{
 const bundle=await esbuild.build({absWorkingDir:process.cwd(),stdin:{contents:entry,resolveDir:process.cwd(),loader:"tsx"},plugins:[{name:"no-network-admin",setup(build){build.onResolve({filter:/.*/},a=>Object.hasOwn(fixtures,a.path)?{path:a.path,namespace:"fixture"}:null);build.onLoad({filter:/.*/,namespace:"fixture"},a=>({contents:fixtures[a.path],loader:"tsx"}))}}],bundle:true,write:false,outfile:"fixture.js",platform:"browser",format:"iife",jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'}});
 const js=bundle.outputFiles.find(f=>f.path.endsWith(".js")).text,css=bundle.outputFiles.find(f=>f.path.endsWith(".css")).text;
 fs.mkdirSync("platform-browser-evidence",{recursive:true});
 const browser=await chromium.launch({headless:true});
 try{for(const width of [360,390,412,1024]){
  const page=await browser.newPage({viewport:{width,height:850},reducedMotion:"reduce"});
  const errors=[];page.on("pageerror",e=>errors.push(String(e)));
  await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;background:#10161b;font-family:Arial,sans-serif;color:#fff}main{padding:8px}#queue,#inspector{max-width:640px;margin:0 auto 12px}'+css+'</style><div id="root"></div>');
  await page.addScriptTag({content:js});
  const queue=page.locator("#queue"),inspector=page.locator("#inspector");
  await queue.getByRole("button",{name:/Ver observação geral/}).waitFor();
  const mainAction=queue.getByRole("button",{name:"Aceitar pedido",exact:true}),printAction=queue.getByRole("button",{name:"Imprimir",exact:true});
  assert.equal(await mainAction.getAttribute("data-dfl-action"),"primary");assert.equal(await queue.getByRole("button",{name:"Cancelar",exact:true}).getAttribute("data-dfl-action"),"danger");assert((await mainAction.boundingBox()).height>=44);assert((await printAction.boundingBox()).height>=44);await printAction.click();assert.equal(await page.evaluate(()=>printCalls),1);assert.equal(await page.evaluate(()=>calls),0);
  // Registro incompleto: o aceite fica travado, com o motivo e o caminho para resolver, até a conferência.
  await page.evaluate(()=>setIncomplete(true));
  // R17-S02: marcar "já conferi" deixou de valer; o aceite só libera com o conteúdo do item escrito.
  const held=queue.getByRole("button",{name:"Preencha o que falta",exact:true});await held.waitFor();
  assert.ok(await held.isDisabled());assert.ok(await queue.getByText("Combo sintético: composição não registrada",{exact:true}).isVisible());
  assert.ok(await queue.getByRole("button",{name:"Perguntar ao cliente"}).count()<=1);
  assert.equal(await queue.getByRole("checkbox").count(),0,"autodeclaração não libera");
  const contents=queue.getByLabel("O que vai em: Combo sintético");
  await contents.fill("ok");assert.ok(await held.isDisabled());
  await contents.fill("2 lanches sintéticos e 1 bebida");assert.ok(await mainAction.isEnabled());
  await page.evaluate(()=>setIncomplete(false));await contents.waitFor({state:"detached",timeout:5000});
  await page.locator("#queue").screenshot({path:"platform-browser-evidence/cx-admin-queue-"+width+".png"});
  assert.ok(await queue.getByText("R$ 67,50",{exact:true}).isVisible());
  assert.ok(await queue.getByText(/Centro/).isVisible());
  await queue.getByRole("button",{name:/Ver observação geral/}).click();
  const note=inspector.getByRole("region",{name:"Observação geral do pedido"});await note.waitFor();
  assert.equal(await note.locator("p").textContent(),(await page.evaluate(()=>general)).trim());
  assert.ok(await inspector.getByText("Recebimento não confirmado",{exact:true}).first().isVisible());
  await inspector.screenshot({path:"platform-browser-evidence/admin-summary-"+width+".png"});
  await inspector.getByRole("button",{name:/2 itens com observação · Ver itens/}).click();
  assert.equal(await inspector.getByText((await page.evaluate(()=>perItem)).trim(),{exact:true}).count(),1);
  await inspector.screenshot({path:"platform-browser-evidence/admin-items-"+width+".png"});
  await inspector.getByRole("button",{name:/Abrir aba Entrega/}).click();
  assert.ok(await inspector.getByText("Portão de teste",{exact:true}).isVisible());
  await inspector.screenshot({path:"platform-browser-evidence/admin-delivery-"+width+".png"});
  await inspector.getByRole("button",{name:/Abrir aba Cliente/}).click();await inspector.screenshot({path:"platform-browser-evidence/admin-client-"+width+".png"});
  await inspector.getByRole("button",{name:/Abrir aba Pagamento/}).click();
  assert.ok(await inspector.getByText(/Troco para/).isVisible());await inspector.screenshot({path:"platform-browser-evidence/admin-payment-cash-"+width+".png"});for(const [method,label] of [["pix","PIX"],["cartao","CARTÃO"]]){await page.evaluate(m=>setMethod(m),method);await inspector.locator("b:visible").filter({hasText:new RegExp("^"+label+"$")}).waitFor();/* R19 (dono, 29/12): Pix sem antecipação é a receber na entrega; o cartão segue sem recebimento confirmado. */assert.ok(await inspector.locator("span:visible").filter({hasText:method==="pix"?/^Cobrar na (entrega|retirada)$/:/^Recebimento não confirmado$/}).first().isVisible());await inspector.screenshot({path:"platform-browser-evidence/admin-payment-"+method+"-"+width+".png"});}await page.evaluate(()=>setMethod("dinheiro"));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await inspector.getByRole("button",{name:"Cancelar",exact:true}).click();
  const dialog=inspector.getByRole("dialog",{name:"Cancelar pedido"});await dialog.waitFor();
  await dialog.getByRole("button",{name:"Loja fechada",exact:true}).click();
  const confirm=dialog.getByRole("button",{name:"Confirmar cancelamento"});
  await confirm.evaluate(el=>{el.click();el.click()});
  await page.waitForFunction(()=>globalThis.calls===1);
  await dialog.getByRole("button",{name:"Confirmar cancelamento"}).waitFor();
  assert.equal(await page.evaluate(()=>calls),1);
  await page.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});
  await inspector.getByRole("button",{name:"Fechar ficha"}).click();
  await page.evaluate(()=>setPickup(true));
  await queue.getByRole("button",{name:"Concluir retirada"}).waitFor();
  const footer=page.locator("footer");// Uma entrada por plataforma: iFood e Keeta abrem direto; 99Food (duas lojas) abre o seletor.
  assert.equal(await footer.getByRole("link").count(),7);assert.equal(await footer.getByRole("button",{name:/99Food\s*2 lojas/}).count(),1);
  const links=await footer.getByRole("link").evaluateAll(els=>els.map(a=>a.getAttribute("href")));
  assert.equal(new Set(links).size,links.length);assert.ok(links.every(h=>h.startsWith("https://")||h==="/termos"||h==="/privacidade"));
  assert.deepEqual(errors,[]);
  console.log("GUARDIAN_XXXVIII_ADMIN_BROWSER_PASS",width,"queue, notes, address, payment, cancel lock, pickup and footer");await page.close();
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});