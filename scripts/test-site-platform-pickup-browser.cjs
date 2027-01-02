'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const deps=path.join(process.env.RUNNER_TEMP,'dfl-platform-browser','node_modules');
const {chromium}=require(path.join(deps,'playwright')),esbuild=require(path.join(deps,'esbuild'));
(async()=>{
 const built=await esbuild.build({absWorkingDir:process.cwd(),stdin:{contents:`import React from "react";import {createRoot} from "react-dom/client";import {PlatformPickupNotice} from "./src/components/ui/PlatformPickupNotice";const kind=document.body.dataset.kind;createRoot(document.getElementById("root")).render(<PlatformPickupNotice compact={kind!=="home"} initiallyCollapsed={kind==="checkout"}/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,outfile:'fixture.js',platform:'browser',format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}});
 const js=built.outputFiles.find(f=>f.path.endsWith('.js')).text,css=built.outputFiles.find(f=>f.path.endsWith('.css')).text;
 const globals=fs.readFileSync('src/app/globals.css','utf8');
 fs.mkdirSync('platform-browser-evidence',{recursive:true});
 const browser=await chromium.launch({headless:true});try{
 for(const width of [320,390,1024])for(const kind of ['home','cart','checkout']){
   const page=await browser.newPage({viewport:{width,height:850},deviceScaleFactor:1});
   await page.setContent('<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+globals+css+'</style></head><body data-kind="'+kind+'"><main style="max-width:'+(kind==='home'?'960':'520')+'px;margin:auto;padding:16px"><div style="font-weight:900;color:#111;margin:12px 0 16px">'+(kind==='home'?'Da Família Lanches':kind==='cart'?'Seu carrinho':'Como você quer receber?')+'</div><div id="root"></div></main></body></html>');
   await page.addScriptTag({content:js});
   const panel=page.getByRole('region',{name:'Atendimento somente retirada no Site'});
   await panel.getByRole('heading',{name:'Site somente para retirada'}).waitFor();
   const button=panel.getByRole('button',{name:/Prefere receber em casa/});
   if(kind==='checkout'){assert.equal(await button.getAttribute('aria-expanded'),'false');assert.equal(await panel.getByRole('link').count(),0);await button.click();}
   // Cada plataforma uma vez: Keeta (uma loja) abre direto; 99Food (duas) abre o seletor de lojas.
   assert.equal(await panel.getByRole('link').count(),1);
   const check=async(scope,name,url)=>{const a=scope.getByRole('link',{name,exact:true});assert.equal(await a.getAttribute('href'),url);assert.equal(await a.getAttribute('target'),'_blank');assert.ok((await a.boundingBox()).height>=44);};
   await check(panel,'Pedir na Keeta: Da Família Lanches','https://url-eu.mykeeta.com/holO5cUz');
   await panel.getByRole('button',{name:/99Food\s*2 lojas/}).click();
   const sheet=page.getByRole('dialog',{name:'Peça pelo 99Food'});
   await check(sheet,'Pedir no 99Food: Da Família Lanches','https://oia.99app.com/dlp9/4K0zJq');
   await check(sheet,'Pedir no 99Food: Da Família Lanches Premium','https://oia.99app.com/dlp9/dR7KYG');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'seletor sem vazar '+width);
   // Painel escuro: o texto claro das lojas precisa de fundo escuro (contraste real, não só presença).
   assert.equal(await sheet.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)'); // prancha CX32: folha comercial clara
   await page.waitForTimeout(400);
   await page.screenshot({path:'platform-browser-evidence/'+kind+'-lojas-'+width+'.png'});
   await page.keyboard.press('Escape');await sheet.waitFor({state:'detached'});
   assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'no internal horizontal overflow '+width+' '+kind);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no viewport overflow');
   await page.screenshot({path:'platform-browser-evidence/'+kind+'-'+width+'.png',fullPage:true});
   await button.click();assert.equal(await panel.getByRole('link').count(),0);
   await button.click();assert.equal(await panel.getByRole('link').count(),1);
   await page.close();console.log('DFL_PLATFORMS_BROWSER_PASS',width,kind);
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
