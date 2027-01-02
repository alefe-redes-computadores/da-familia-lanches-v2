'use strict';
// Actual existing React/CSS, synthetic order state only. No external data or network.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const dep=process.env.ONE_BROWSER_DEPS||path.join(process.env.RUNNER_TEMP,'dfl-platform-browser','node_modules');
const {chromium}=require(path.join(dep,'playwright')),esbuild=require(path.join(dep,'esbuild'));
const fixtures={
 '@/store/auth.store':'export const useAuthStore=fn=>fn({currentUser:{uid:"fixture"}});',
 '@/store/ui':'export const useUIStore=fn=>fn({openModal:(kind,arg)=>{globalThis.opened={kind,arg}}});',
 '@/hooks/useCustomerOrders':`import {useSyncExternalStore} from "react";
  const rev=at=>String(Math.floor(at/1000)).padStart(12,"0")+"."+String(at%1000).padStart(3,"0")+"000000";
  const base={id:"one-fixture-order",status:"Saiu para Entrega",tipoEntrega:"delivery",deliveryTrackingEvent:"delivery.position_changed",deliveryTrackingPositionState:"active",deliveryTrackingPositionRevision:rev(Date.now()-20000),deliveryTrackingLastEventAt:new Date(Date.now()-600000).toISOString(),deliveryStopsAhead:0,deliveryTotalStops:4,deliveryIsNextStop:true,metodoPagamento:"pix"};
  let snapshot={activeOrders:[base],loading:false,error:null,activeStale:false};const listeners=new Set();
  globalThis.oneState=(state)=>{let o={...base};if(state==="ahead")Object.assign(o,{deliveryStopsAhead:2,deliveryIsNextStop:false});if(state==="unassigned")Object.assign(o,{deliveryTrackingEvent:"delivery.assigned",deliveryTrackingPositionState:"unassigned",deliveryStopsAhead:null,deliveryTotalStops:null,deliveryIsNextStop:false});if(state==="stale")o.deliveryTrackingPositionRevision=rev(Date.now()-600000);if(state==="malformed")o.deliveryTrackingPositionRevision="invalid";snapshot={...snapshot,activeOrders:[o]};listeners.forEach(fn=>fn());};
  export const useCustomerOrders=()=>useSyncExternalStore(fn=>{listeners.add(fn);return()=>listeners.delete(fn)},()=>snapshot);`,
};
(async()=>{
 const b=await esbuild.build({absWorkingDir:process.cwd(),stdin:{contents:'import React from "react";import {createRoot} from "react-dom/client";import {ActiveOrderBanner} from "./src/components/ui/ActiveOrderBanner";import {TrackingLinkEntry} from "./src/components/tracking/TrackingLinkEntry";createRoot(document.getElementById("root")).render(<><ActiveOrderBanner/><TrackingLinkEntry/></>);',resolveDir:process.cwd(),loader:'tsx'},plugins:[{name:'offline-order-fixture',setup(build){build.onResolve({filter:/.*/},a=>Object.hasOwn(fixtures,a.path)?{path:a.path,namespace:'fixture'}:null);build.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:fixtures[a.path],loader:'tsx',resolveDir:process.cwd()}));}}],bundle:true,write:false,outfile:'fixture.js',platform:'browser',format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}});
 const js=b.outputFiles.find(f=>f.path.endsWith('.js')).text,css=b.outputFiles.find(f=>f.path.endsWith('.css')).text,globals=fs.readFileSync('src/app/globals.css','utf8');
 fs.mkdirSync('platform-browser-evidence',{recursive:true});
 const browser=await chromium.launch({headless:true,...(process.env.ONE_CHROMIUM?{executablePath:process.env.ONE_CHROMIUM,args:['--no-sandbox']}:{})});
 try{for(const width of [320,360,390,412,1280]){
  const page=await browser.newPage({viewport:{width,height:850},isMobile:width<600,hasTouch:width<600,reducedMotion:'reduce',timezoneId:'America/Sao_Paulo'});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',r=>{const url=new URL(r.request().url());if(url.hostname!=='fixture.invalid')return r.abort();if(url.pathname==='/api/customer/tracking-capability')return r.fulfill({json:{enabled:true}});return r.fulfill({body:'<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+globals+css+'</style><body style="margin:0;background:#101310"><main style="max-width:760px;margin:auto;padding:12px;box-sizing:border-box"><div id="root"></div></main></body></html>',contentType:'text/html; charset=utf-8'});});
  await page.goto('https://fixture.invalid');await page.addScriptTag({content:js});
  const banner=page.getByRole('region',{name:'Pedido em andamento'});
  const next=banner.getByText('VOCÊ É O PRÓXIMO',{exact:true});await next.waitFor();
  await banner.getByText(/Posição às \d\d:\d\d/).waitFor();
  await page.screenshot({path:'platform-browser-evidence/one-c17-next-'+width+'.png'});
  await banner.getByRole('button',{name:'Acompanhar'}).click();assert.equal(await page.evaluate(()=>globalThis.opened?.arg?.orderId),'one-fixture-order');
  for(const [state,label] of [['ahead','2 paradas antes da sua'],['unassigned','Aguardando rota'],['stale','Última posição registrada'],['malformed','Última posição registrada']]){
   await page.evaluate(s=>globalThis.oneState(s),state);await banner.getByText(label,{exact:true}).waitFor();
   assert.equal(await next.count(),0,'no obsolete next stop '+state);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no horizontal overflow '+width);
   if(state!=='malformed')await page.screenshot({path:'platform-browser-evidence/one-c17-'+state+'-'+width+'.png'});
  }
  await page.getByRole('button',{name:'Tenho um link privado'}).click();
  await page.getByLabel('Link completo do acompanhamento').fill('1234');
  await page.getByRole('button',{name:'Abrir acompanhamento'}).click();
  await page.getByRole('alert').getByText(/não libera o acesso/).waitFor();
  assert.equal(await page.getByLabel('Link completo do acompanhamento').getAttribute('aria-invalid'),'true');
  assert.equal(errors.length,0,errors.join('\n'));await page.close();
  console.log('ONE C17 real browser '+width+'px: source clock, next/ahead/unassigned/stale/malformed, active CTA, no overflow and actual R65 accessible alert PASS');
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
