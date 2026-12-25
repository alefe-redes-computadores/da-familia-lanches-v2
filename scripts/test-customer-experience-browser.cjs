'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const deps=path.join(process.env.RUNNER_TEMP,'dfl-platform-browser','node_modules');
const {chromium}=require(path.join(deps,'playwright')),esbuild=require(path.join(deps,'esbuild'));
const fixtures={
"next/navigation":'export const usePathname=()=>"/";export const useRouter=()=>({push(){}});',
"@/lib/firebase":'export const auth={signOut:async()=>{}};export const db={};',
"@/hooks/useCustomerOrderCount":'export const useCustomerOrderCount=()=>({count:0});',
"@/hooks/useUserProfile":'export const useUserProfile=()=>({profile:null});',
"@/hooks/useShopStatus":'import {useSyncExternalStore} from "react";let status={mode:"platforms_pickup_only",isOpen:false};const subs=new Set();globalThis.setShopStatus=x=>{status=x;subs.forEach(f=>f())};export const useShopStatus=()=>useSyncExternalStore(f=>{subs.add(f);return()=>subs.delete(f)},()=>status);',
"@/store/ui":'const state={activeModal:null,cartToasts:[],isMobileMenuOpen:false,openModal:(kind,product)=>{globalThis.opened={kind,product}}};export const useUIStore=fn=>fn(state);',
"@/store/auth.store":'const s={currentUser:null,loading:false};export const useAuthStore=fn=>fn(s);useAuthStore.getState=()=>s;useAuthStore.subscribe=()=>()=>{};',
"@/store/cart.store":'const s={items:[]};export const useCartStore=fn=>fn(s);useCartStore.getState=()=>s;',
"@/components/updates/AndroidUpdateNotice":'export const AndroidUpdateNotice=()=>null;',
"@/lib/orderScheduling":'export const getOrderScheduleSlots=async()=>[{disabled:false}];',
"@/hooks/useCatalog":'import {buildCatalogKnowledgeIndex} from "@/lib/one/catalogKnowledge";const products=Array.from({length:9},(_,i)=>({id:"p"+i,name:i===8?"Trem especial":"Combo teste "+(i+1),description:"Lanche para teste",category:i===8?"tradicionais":"promocoes",price:20+i,oldPrice:40+i,promoPlacement:i<6?"home_showcase":"catalog",disponivel:true,image:"/img/bitela.webp"}));const relationIndex=buildCatalogKnowledgeIndex([{id:"p8",name:"Trem especial",category:"tradicionais lanche lanches",available:true,revision:"fixture",compositionComplete:false,relations:[{id:"ovo",label:"Ovo",kind:"contains",sourceId:"p8",revision:"fixture"}]}]);export const useCatalog=()=>({products,relationIndex,source:"hybrid",loading:false,error:null,reload:async()=>{}});',
"@/hooks/useCatalogCategories":'const activeCategories=[{id:"promocoes",label:"Promoções",active:true},{id:"tradicionais",label:"Tradicionais",active:true}];export const useCatalogCategories=()=>({activeCategories});',
"@/lib/catalog":'export const compareCatalogProducts=(a,b)=>a.price-b.price;',
"@/components/ui/ActiveOrderBanner":'export const ActiveOrderBanner=()=>null;',
"@/components/home/LastOrderCard":'export const LastOrderCard=()=>null;',
"@/components/home/CustomerExperiencePrompt":'export const CustomerExperiencePrompt=()=>null;',
"@/components/home/CustomerPwaInvite":'export const CustomerPwaInvite=()=>null;',
"@/components/ui/CatalogImage":'export const CatalogImage=({src,alt})=><img src={src} alt={alt} style={{width:"100%",height:"100%",objectFit:"cover"}}/>;',
"@/components/layout/VisualCampaignProvider":'import {useSyncExternalStore} from "react";let value=null;const listeners=new Set();globalThis.setCampaign=x=>{value=x;listeners.forEach(f=>f())};export const useVisualCampaign=()=>useSyncExternalStore(f=>{listeners.add(f);return()=>listeners.delete(f)},()=>value);export const useVisualCampaignSettled=()=>true;export const useVisualCampaignDate=()=>"2026-12-10";export const campaignMatchesCatalogOffer=()=>true;',
"@/components/layout/VisualCampaignBanner":'export const VisualCampaignBanner=()=>null;',
};
(async()=>{
 const b=await esbuild.build({absWorkingDir:process.cwd(),stdin:{contents:'import React from "react";import {createRoot} from "react-dom/client";import Home from "./src/app/HomeView";import {Header} from "./src/components/layout/Header";import {DFLAssistInvitation} from "./src/components/layout/DFLAssistInvitation";import {DFLAssistFloatingNudge} from "./src/components/layout/DFLAssistFloatingNudge";createRoot(document.getElementById("root")).render(<><Header/><div style={{paddingTop:76}}><Home/></div><DFLAssistInvitation/><DFLAssistFloatingNudge/></>);',resolveDir:process.cwd(),loader:'tsx'},plugins:[{name:'offline-customer-fixture',setup(build){build.onResolve({filter:/.*/},a=>Object.hasOwn(fixtures,a.path)?{path:a.path,namespace:'fixture'}:null);build.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:fixtures[a.path],loader:'tsx',resolveDir:process.cwd()}));}}],bundle:true,write:false,outfile:'fixture.js',platform:'browser',format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}});
 const js=b.outputFiles.find(f=>f.path.endsWith('.js')).text,css=b.outputFiles.find(f=>f.path.endsWith('.css')).text,globals=fs.readFileSync('src/app/globals.css','utf8');
 fs.mkdirSync('platform-browser-evidence',{recursive:true});
 const browser=await chromium.launch({headless:true});
 try{for(const width of [360,390,412,430]){
 const touch=width!==412;const page=await browser.newPage({viewport:{width,height:850},isMobile:touch,hasTouch:touch,reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('https://fixture.invalid/**',r=>r.request().url().endsWith('/img/bitela.webp')?r.fulfill({path:'public/img/bitela.webp',contentType:'image/webp'}):r.fulfill({body:'<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+globals+css+'</style><body><div id="root"></div></body></html>',contentType:'text/html; charset=utf-8'}));
 await page.goto('https://fixture.invalid');await page.addScriptTag({content:js});
 const notice=page.getByRole('region',{name:'Atendimento somente retirada no Site'});await notice.waitFor();
 await notice.getByText(/monte e agende sua retirada/i).waitFor();
 assert.equal(await notice.getByRole('link').count(),0);assert.ok((await notice.boundingBox()).height<220);
 const rail=page.locator('#dfl-offers-products');assert.equal(await rail.locator(':scope > *').count(),6);
 const offerCta=rail.locator('small[data-dfl-theme-primary]').first();await offerCta.waitFor();const cta=await offerCta.evaluate(el=>{const cs=getComputedStyle(el),lum=color=>{const v=color.match(/[0-9.]+/g).slice(0,3).map(Number).map(n=>{n/=255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]};const a=lum(cs.color),b=lum(cs.backgroundColor);return {ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),height:el.getBoundingClientRect().height}});assert(cta.ratio>=4.5,'offer CTA contrast '+width);assert(cta.height>=44,'offer CTA geometry '+width);
 assert.ok(await rail.evaluate(el=>el.scrollWidth>el.clientWidth));
 assert.equal(await page.locator('#promocoes h3').count(),2);
 const singleCard=page.locator('article[data-dfl-campaign-product="true"]').first();
 await singleCard.waitFor();assert.equal(await singleCard.locator('a[href],button').count(),1,'one actionable catalog surface');
 const singleAction=singleCard.getByRole('link',{name:/Ver opções de/});await singleAction.click();assert.equal(await page.evaluate(()=>globalThis.opened?.kind),'product-details');
 await page.evaluate(()=>{const now=Date.now();globalThis.setShopStatus({confirmed:true,isOpen:true,mode:"auto",operationalNotice:{kind:"extended",startsAt:now-1000,expiresAt:now+60000,title:"Atenção ao prazo de preparo",support:"Aqui o sabor é de casa."}})});
 await page.getByText("Atenção ao prazo de preparo",{exact:true}).waitFor();
 assert.ok(await page.getByText(/prazo acima do habitual/).isVisible());
 await page.evaluate(()=>globalThis.setShopStatus({confirmed:true,isOpen:false,mode:"auto",source:"exception",nextOpenLabel:"amanhã às 17:30"}));
 await page.getByText(/Abertura prevista amanhã às 17:30/).waitFor();
 assert.equal(await page.getByText("Atenção ao prazo de preparo",{exact:true}).count(),0);
 await page.evaluate(()=>globalThis.setShopStatus({confirmed:true,isOpen:true,mode:"auto"}));
 await page.evaluate(()=>globalThis.setCampaign({id:'fixture',status:'active',startsOn:'2026-12-01',endsOn:'2026-12-31',scopes:['offers','catalog'],offerProductIds:[],offersTitle:'Campanha de teste',showcaseVariants:[{id:'var-a',productId:'p0',name:'Teste',title:'Chamada contextual',subtitle:'Texto sintético',enabled:true,priority:1,startsOn:'2026-12-01',endsBefore:'2026-12-31',weekdays:[],specialDates:['2026-12-10'],images:[],rotation:'manual',expectedPrice:20}]}));
 await rail.getByText('Chamada contextual',{exact:true}).waitFor();
 assert.equal(await rail.getByText('Combo teste 1',{exact:true}).count(),1);
 assert.equal(await rail.getByText('R$ 20,00',{exact:true}).count(),1);
 await page.evaluate(()=>globalThis.setCampaign(null));
 await page.waitForFunction(()=>!document.body.textContent.includes('Chamada contextual'));
 const mainSearch=page.locator('input[aria-keyshortcuts="Control+K Meta+K"]');
 await mainSearch.fill('Trem');
 await page.locator('#dfl-search-preview').getByRole('button',{name:/Trem especial/}).click();
 assert.equal(await page.evaluate(()=>globalThis.opened?.product?.id),'p8');
 assert.equal(await mainSearch.inputValue(),'Trem');
 // ONE C08: explicit relation query in existing Home, both preview and full result.
 await mainSearch.click();await mainSearch.fill('lanche com ovo');
 const relationPreview=page.locator('#dfl-search-preview');
 await relationPreview.getByRole('button',{name:/Trem especial/}).waitFor();
 await relationPreview.getByText('Já faz parte',{exact:true}).waitFor();
 await mainSearch.press('Enter');
 await page.locator('article').filter({hasText:'Trem especial'}).getByText('Já faz parte',{exact:true}).waitFor();
 await page.screenshot({path:'platform-browser-evidence/one-c08-relation-'+width+'.png'});
 await mainSearch.click();await mainSearch.fill('lanche sem ovo');await mainSearch.press('Enter');
 // ER02: sem composição completa, mostra o que não traz o item na lista publicada (com aviso de alergia) ou diz que não confirmou.
 await page.getByText(/na composição.*Alergia\? Confirme com a equipe\.|Não consegui confirmar essa composição no cardápio publicado/).first().waitFor();
 assert.equal(await page.locator('article').filter({hasText:'Trem especial'}).count(),0);
 assert.equal(await page.getByLabel('Buscas alternativas do cardápio').count(),0);
 await mainSearch.fill('');await mainSearch.blur();
 await rail.waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.screenshot({path:'platform-browser-evidence/customer-home-'+width+'.png',fullPage:true});
 await page.getByRole('button',{name:'Ver oferta 6 de 6'}).click();
 await page.waitForFunction(()=>{const el=document.getElementById('dfl-offers-products');const r=el.lastElementChild.getBoundingClientRect(),b=el.getBoundingClientRect();return r.right<=b.right+2&&r.left>=b.left-2;});
 // No toque as setas saem (desliza-se e usam-se os pontos); com mouse elas continuam obrigatórias.
 if(await page.evaluate(()=>matchMedia('(pointer: coarse)').matches)){
  assert.equal(await page.getByRole('button',{name:'Oferta anterior',exact:true}).count(),0);
  await page.getByRole('button',{name:'Ver oferta 1 de 6'}).click();
  await page.waitForFunction(()=>document.getElementById('dfl-offers-products').scrollLeft<=2);
  await page.getByRole('button',{name:'Ver oferta 6 de 6'}).click();
  await page.waitForFunction(()=>{const el=document.getElementById('dfl-offers-products');return el.scrollLeft>=el.scrollWidth-el.clientWidth-2;});
 }else{
  await page.getByRole('button',{name:'Oferta anterior',exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector('[aria-label="Próxima oferta"]').disabled);
  await page.getByRole('button',{name:'Próxima oferta',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('[aria-label="Próxima oferta"]').disabled);
 }
 await page.getByRole('button',{name:'Ver todas (6)',exact:true}).click();
 assert.equal(await page.getByRole('button',{name:'Mostrar menos',exact:true}).getAttribute('aria-expanded'),'true');
 assert.equal(await rail.locator(':scope > *').count(),6);assert.equal(await page.getByRole('button',{name:'Ver oferta 6 de 6'}).count(),0);
 await page.getByRole('button',{name:'Mostrar menos',exact:true}).click();
 assert.equal(await page.getByRole('button',{name:'Ver todas (6)',exact:true}).getAttribute('aria-expanded'),'false');
 await page.evaluate(()=>window.scrollTo(0,600));
 await page.locator('header[data-compact=true]').waitFor();

 // Identidade R06: o monograma é a marca vetorial oficial (grafite + marfim + barra amarela); o teste protege cores e largura do selo.
 const sticky=page.locator('header[data-compact=true]');
 // ER08: no celular, explorando o cardápio, o topo vira menu, busca ampla, Bão e sacola, sem mudar de altura.
 const narrow=width<=760;
 if(narrow){
  for(const name of ['Abrir menu','Abrir o Bão'])await sticky.getByRole('button',{name}).waitFor();
  await sticky.getByRole('button',{name:/Abrir sacola/}).waitFor();
  assert.equal(await sticky.locator('svg[aria-label="DFL"]').isVisible(),false,'identidade recolhida @'+width);
  const h=await sticky.evaluate(el=>el.getBoundingClientRect().height);
  await page.evaluate(()=>window.scrollTo(0,0));await page.locator('header[data-compact=false]').waitFor();
  assert.equal(await page.locator('header[data-compact=false]').evaluate(el=>el.getBoundingClientRect().height),h,'altura estável @'+width);
 }
 // Identidade R06: o monograma é a marca vetorial oficial (grafite + marfim + barra amarela); o teste protege cores e largura do selo.
 await page.evaluate(n=>window.scrollTo(0,n?0:600),narrow);
 const art=page.locator('header svg[aria-label="DFL"]');await art.waitFor();const mark=art.locator('xpath=..');
 const geometry=await mark.evaluate(el=>({background:getComputedStyle(el).backgroundColor,color:getComputedStyle(el).color,width:el.getBoundingClientRect().width}));assert.equal(geometry.background,'rgb(18, 21, 26)');assert.equal(geometry.color,'rgb(245, 243, 237)');assert.ok(geometry.width===40||(width<=380&&geometry.width===38),'selo '+geometry.width);
 await page.evaluate(()=>window.scrollTo(0,600));await page.locator('header[data-compact=true]').waitFor();
 // R11: o Bão fica no cabeçalho em qualquer rolagem; nada flutua por cima dos produtos.
 const assist=sticky.getByRole('button',{name:'Abrir o Bão'});const floating=page.getByRole('button',{name:'Abrir o Bão para escolher ou finalizar o pedido'});
 await assist.waitFor();assert.equal(await floating.count(),0);
 await page.evaluate(()=>{window.__assistOpened=0;window.addEventListener('dfl:assist-open',()=>window.__assistOpened++);});await assist.click();assert.equal(await page.evaluate(()=>window.__assistOpened),1);
 await page.evaluate(()=>window.scrollTo(0,0));const topAssist=page.locator('header[data-compact=false]').getByRole('button',{name:'Abrir o Bão'});await topAssist.waitFor();await topAssist.click();assert.equal(await page.evaluate(()=>window.__assistOpened),2);
 await page.evaluate(()=>window.scrollTo(0,600));await assist.waitFor();
 assert.ok(await sticky.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'sticky overflows '+width);
 const input=sticky.getByRole('searchbox');const inputBox=await input.boundingBox();
 // VF55: no celular, duas ofertas lado a lado com a próxima aparecendo; nada flutua sobre os produtos; texto mínimo de 12px.
 await page.evaluate(()=>window.scrollTo(0,0));
 const fill=await page.locator('#dfl-offers-products').evaluate(rail=>rail.firstElementChild.getBoundingClientRect().width/rail.getBoundingClientRect().width);assert.ok(width<=699?fill>0.4&&fill<0.5:fill<0.3,'card '+fill+' @'+width);
 const tiny=await page.evaluate(()=>[...document.querySelectorAll('header *, main *, section *')].filter(e=>e.children.length===0&&e.textContent.trim()&&e.getClientRects().length&&parseFloat(getComputedStyle(e).fontSize)<12).map(e=>e.textContent.trim()).slice(0,3));assert.deepEqual(tiny,[]);
 await page.evaluate(()=>window.scrollTo(0,600));assert.ok(inputBox.width>=(width<=760?130:100),'search '+inputBox.width+' @'+width);
 await page.screenshot({path:'platform-browser-evidence/customer-sticky-'+width+'.png'});
 await input.focus();await assist.waitFor();await input.fill('Trem');assert.equal(await input.inputValue(),'Trem');await page.waitForFunction(()=>document.querySelectorAll('#dfl-offers-products').length===0);
 assert.equal(await notice.count(),0);await page.getByText('Trem especial',{exact:true}).first().waitFor();
 await input.fill('');await page.getByRole('button',{name:'Tradicionais',exact:true}).click();assert.equal(await notice.count(),0);
 await page.getByRole('button',{name:'Todos',exact:true}).click();
 await page.evaluate(()=>globalThis.setShopStatus({mode:'platforms_pickup_only',isOpen:true}));await notice.getByText(/peça sem taxa e retire/i).waitFor();
 await page.evaluate(()=>globalThis.setShopStatus({mode:'auto',isOpen:true}));assert.equal(await notice.count(),0);
 assert.deepEqual(errors,[]);await page.close();console.log('CUSTOMER_EXPERIENCE_BROWSER_PASS',width);
 }
 // C13: actual desktop invitation and nudge; advance virtual clock, not wall time.
 const p=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'});
 const errors=[];p.on('pageerror',e=>errors.push(String(e)));
 await p.route('https://fixture.invalid/**',r=>r.request().url().endsWith('/img/bitela.webp')?r.fulfill({path:'public/img/bitela.webp',contentType:'image/webp'}):r.fulfill({body:'<!doctype html><meta charset="utf-8"><style>'+globals+css+'</style><div id="root"></div>',contentType:'text/html; charset=utf-8'}));
 await p.goto('https://fixture.invalid');await p.clock.install();await p.addScriptTag({content:js});
 const search=p.locator('input[aria-keyshortcuts="Control+K Meta+K"]');
 await search.waitFor();await p.clock.runFor(100);
 const invite=p.getByRole('complementary',{name:'Ajuda para fazer seu pedido'});
 const nudge=p.getByRole('complementary',{name:'Ajuda para comprar'});
 await p.clock.runFor(29000);assert.equal(await invite.count(),0);
 await search.focus();await p.clock.runFor(31000);assert.equal(await invite.count(),0);
 await search.blur();await p.clock.runFor(30100);await invite.waitFor();
 assert.equal(await nudge.count(),0);
 await invite.getByRole('button',{name:'Dispensar dica de ajuda'}).click();assert.equal(await invite.count(),0);
 await p.evaluate(()=>window.scrollTo(0,600));await p.clock.runFor(100);
 await p.clock.runFor(30100);await nudge.waitFor();
 await p.evaluate(()=>{const e=document.createElement('input');e.id='fixture-focus';e.style.position='fixed';e.style.top='150px';document.body.append(e);e.focus()});
 await p.clock.runFor(100);assert.equal(await nudge.count(),0);
 await p.evaluate(()=>document.getElementById('fixture-focus').blur());await p.clock.runFor(30100);await nudge.waitFor();
 await nudge.getByRole('button',{name:'Ocultar sugestão de ajuda'}).click();assert.equal(await nudge.count(),0);
 await p.clock.runFor(31000);assert.equal(await nudge.count(),0);
 await p.evaluate(()=>{window.__manualHelp=0;window.addEventListener('dfl:assist-open',()=>window.__manualHelp++)});
 await p.getByRole('button',{name:'Abrir o Bão',exact:true}).click();assert.equal(await p.evaluate(()=>window.__manualHelp),1);assert.deepEqual(errors,[]);
 await p.close();console.log('ONE_C13_AUTOMATIC_PRESENCE_PASS');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
