'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const deps=path.join(process.env.RUNNER_TEMP,'dfl-platform-browser','node_modules'),{chromium}=require(path.join(deps,'playwright')),esbuild=require(path.join(deps,'esbuild'));
(async()=>{
 const b=await esbuild.build({absWorkingDir:process.cwd(),stdin:{contents:'import React from "react";import {createRoot} from "react-dom/client";import {CustomerPwaRuntime} from "./src/components/home/CustomerPwaRuntime";import {CustomerPwaInvite} from "./src/components/home/CustomerPwaInvite";import {CustomerAppCenter} from "./src/components/home/CustomerAppCenter";import {Footer} from "./src/components/layout/Footer";const mode=new URLSearchParams(location.search).get("mode");createRoot(document.getElementById("root")).render(<><CustomerPwaRuntime/>{mode==="app"?<CustomerAppCenter/>:<CustomerPwaInvite orderConfirmed={mode==="confirmed"}/>}<Footer/></>);',resolveDir:process.cwd(),loader:'tsx'},plugins:[{name:'offline-ui',setup(build){build.onResolve({filter:/^(next\/link|@\/components\/updates\/AndroidUpdatesCenter)$/},a=>({path:a.path,namespace:'fixture'}));build.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:a.path==='next/link'?'export default function Link(p){return <a {...p}/>;}':'export const AndroidUpdatesCenter=()=> <div>Native only</div>;',loader:'tsx',resolveDir:process.cwd()}));}}],bundle:true,write:false,outfile:'fixture.js',platform:'browser',format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}});
 const js=b.outputFiles.find(f=>f.path.endsWith('.js')).text,css=b.outputFiles.find(f=>f.path.endsWith('.css')).text,globals=fs.readFileSync('src/app/globals.css','utf8');
 const html='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="manifest" href="/manifest.json"><style>'+globals+css+'</style><body><div id="root"></div><script src="/fixture.js"></script></body></html>';
 const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname;if(pathname==='/offline-test'){req.socket.destroy();return;}if(pathname==='/fixture.js'){res.setHeader('Content-Type','application/javascript');res.end(js);return;}if(pathname==='/customer-sw.js'){res.setHeader('Content-Type','application/javascript');res.end(fs.readFileSync('public/customer-sw.js'));return;}if(pathname==='/manifest.json'){res.setHeader('Content-Type','application/manifest+json');res.end(fs.readFileSync('public/manifest.json'));return;}if(/^\/(?:icon-[\w-]+|apple-touch-icon)\.png$/.test(pathname)&&fs.existsSync('public'+pathname)){res.setHeader('Content-Type','image/png');res.end(fs.readFileSync('public'+pathname));return;}res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true});fs.mkdirSync('platform-browser-evidence',{recursive:true});
 try{
 const context=await browser.newContext({viewport:{width:390,height:850},isMobile:true,hasTouch:true});
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(()=>{globalThis.notificationRequests=0;globalThis.installCalls=0;Notification.requestPermission=async()=>{globalThis.notificationRequests++;return 'denied'};});
 await page.goto(origin);await page.waitForFunction(()=>localStorage.getItem('dfl:customer-pwa-visits-v2')==='1');assert.equal(await page.getByRole('button',{name:'Adicionar ao celular'}).count(),0);
 await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
 await page.evaluate(()=>sessionStorage.removeItem('dfl:customer-pwa-visit-v2'));await page.reload();
 const install=page.getByRole('button',{name:'Adicionar ao celular'});await install.waitFor();
 await page.evaluate(()=>{const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=async()=>{globalThis.installCalls++};e.userChoice=Promise.resolve({outcome:'accepted'});window.dispatchEvent(e)});
 assert.equal(await page.evaluate(()=>globalThis.installCalls),0);await install.click();assert.equal(await page.evaluate(()=>globalThis.installCalls),1);
 assert.equal(await page.evaluate(()=>globalThis.notificationRequests),0);await page.evaluate(()=>window.dispatchEvent(new Event('appinstalled')));assert.equal(await install.count(),0);
 await page.goto(origin+'/?mode=app');await page.getByRole('heading',{name:'Sobre o aplicativo'}).waitFor();assert.equal(await page.getByText('Native only').count(),0);
 assert.equal(await page.getByRole('link',{name:'99Food · Normal'}).getAttribute('href'),'https://oia.99app.com/dlp9/4K0zJq');
 assert.equal(await page.getByRole('link',{name:'99Food · Premium'}).getAttribute('href'),'https://oia.99app.com/dlp9/dR7KYG');
 await page.getByText('Desenvolvido com ❤️ por Álefe Jôhsefe',{exact:true}).waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:'platform-browser-evidence/customer-app-center-390.png',fullPage:true});
 await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);assert.ok(await page.evaluate(()=>navigator.serviceWorker.controller.scriptURL.endsWith('/customer-sw.js')));const offlineResponse=await page.goto(origin+'/offline-test');assert.equal(offlineResponse.status(),503);await page.getByRole('heading',{name:'Sem conexão'}).waitFor();await page.getByText(/Nenhum pedido foi enviado/).waitFor();
 assert.deepEqual(errors,[]);await context.close();
 const fresh=await browser.newContext({viewport:{width:360,height:850},isMobile:true,hasTouch:true});
 const p=await fresh.newPage();await p.goto(origin+'/?mode=confirmed');await p.getByRole('button',{name:'Adicionar ao celular'}).waitFor();await p.getByRole('button',{name:'Agora não'}).click();assert.equal(await p.getByRole('button',{name:'Adicionar ao celular'}).count(),0);await fresh.close();
 const ios=await browser.newContext({viewport:{width:430,height:850},userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',isMobile:true,hasTouch:true});
 const ip=await ios.newPage();await ip.goto(origin+'/?mode=app');await ip.getByRole('button',{name:'Adicionar ao celular'}).click();await ip.getByText(/No Safari, toque em/).waitFor();await ip.getByText('Adicionar à Tela de Início',{exact:true}).waitFor();await ip.screenshot({path:'platform-browser-evidence/customer-ios-install-430.png',fullPage:true});await ios.close();
 console.log('CUSTOMER_PWA_BROWSER_PASS: first/second visit, explicit prompt, installed, confirmed-order, real service worker offline, iOS help, footer and web updates.');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
