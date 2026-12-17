'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const deps=path.join(process.env.RUNNER_TEMP,'dfl-platform-browser','node_modules');
const {chromium}=require(path.join(deps,'playwright')),esbuild=require(path.join(deps,'esbuild'));
const fixtures={
"@/store/auth.store":'import {useSyncExternalStore} from "react";let state={currentUser:null,loading:false};const subs=new Set();globalThis.setUser=uid=>{state={currentUser:uid?{uid}:null,loading:false};subs.forEach(f=>f())};export const useAuthStore=fn=>fn(useSyncExternalStore(f=>{subs.add(f);return()=>subs.delete(f)},()=>state));',
"@/store/ui":'const s={openModal:kind=>{globalThis.opened=kind}};export const useUIStore=fn=>fn(s);',
"@/lib/rewardExpiry":'export const rewardIsExpired=r=>Boolean(r.expired);',
"@/lib/rewards":'export const rewardIsExpired=r=>Boolean(r.expired);export const findCustomerRewardByCode=async(uid,code,server)=>{if(!server)throw Error("server read required");globalThis.rewardReads=(globalThis.rewardReads||0)+1;if(globalThis.rewardOffline)throw Error("offline");if(uid!=="buyer")return null;const base={id:"personal-reward",campaignId:"retention",code,discountType:"percent",discountValue:10,minOrder:40,used:false};return code==="VOLTA-ABCDEF123456"?base:code==="VOLTA-000000000000"?{...base,expired:true}:code==="DFLBUYER01"?{...base,campaignId:"loyalty"}:null};',
};
(async()=>{
 const built=await esbuild.build({absWorkingDir:process.cwd(),stdin:{contents:'import React from "react";import {createRoot} from "react-dom/client";import {CustomerRewardIntent} from "./src/components/home/CustomerRewardIntent";import {setRetentionIntent} from "./src/lib/customerEmail/retentionIntent";globalThis.selectReward=setRetentionIntent;createRoot(document.getElementById("root")).render(<CustomerRewardIntent/>);',resolveDir:process.cwd(),loader:'tsx'},plugins:[{name:'reward-fixture',setup(build){build.onResolve({filter:/.*/},a=>Object.hasOwn(fixtures,a.path)?{path:a.path,namespace:'fixture'}:null);build.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:fixtures[a.path],loader:'tsx',resolveDir:process.cwd()}));}}],bundle:true,write:false,outfile:'fixture.js',platform:'browser',format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}});
 const js=built.outputFiles.find(f=>f.path.endsWith('.js')).text,css=built.outputFiles.find(f=>f.path.endsWith('.css')).text;
 fs.mkdirSync('platform-browser-evidence',{recursive:true});
 const browser=await chromium.launch({headless:true});
 try{for(const width of [360,390,430]){
 const page=await browser.newPage({viewport:{width,height:850},isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('https://fixture.invalid/**',r=>r.fulfill({body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{background:#191713;margin:0;font-family:Arial,sans-serif}'+css+'</style><div id="root"></div>',contentType:'text/html; charset=utf-8'}));
 await page.goto('https://fixture.invalid/#beneficio=VOLTA-ABCDEF123456');await page.addScriptTag({content:js});
 const banner=page.locator('[data-dfl-reward-intent]');await banner.waitFor();
 assert.equal(await page.evaluate(()=>location.hash),'');assert.equal(await banner.getByText(/10%/).count(),0);
 await banner.getByRole('button',{name:'Entrar'}).click();assert.equal(await page.evaluate(()=>globalThis.opened),'login');
 await page.evaluate(()=>setUser('wrong'));await banner.getByText(/conta que recebeu/).waitFor();assert.equal(await banner.getByText(/10%/).count(),0);
 await page.evaluate(()=>setUser('buyer'));await banner.getByText('10% de desconto reservado para você').waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.screenshot({path:'platform-browser-evidence/customer-reward-intent-'+width+'.png'});
 await page.reload();await page.addScriptTag({content:js});await banner.waitFor();await page.evaluate(()=>setUser('buyer'));await banner.getByText('10% de desconto reservado para você').waitFor();
 await page.evaluate(()=>setUser('wrong'));await banner.getByText(/conta que recebeu/).waitFor();assert.equal(await banner.getByText(/10%/).count(),0);
 await page.evaluate(()=>setUser('buyer'));await page.evaluate(()=>selectReward('VOLTA-000000000000'));await banner.getByText(/conta que recebeu/).waitFor();assert.equal(await banner.getByText(/10%/).count(),0);
 await page.evaluate(()=>selectReward('DFLBUYER01'));await banner.getByText('10% de desconto reservado para você').waitFor();
 await page.evaluate(()=>{globalThis.rewardOffline=true;selectReward('DFLBUYER01')});await banner.getByRole('button',{name:'Atualizar',exact:true}).waitFor();await page.evaluate(()=>{globalThis.rewardOffline=false});await banner.getByRole('button',{name:'Atualizar',exact:true}).click();await banner.getByText('10% de desconto reservado para você').waitFor();
 await page.evaluate(()=>{const original=Storage.prototype.removeItem;Storage.prototype.removeItem=function(k){if(k==='dfl:retention-intent:v1')throw Error('denied');return original.call(this,k)}});
 await banner.getByRole('button',{name:'Remover benefício da sessão'}).click();await banner.waitFor({state:'detached'});assert.equal(await page.evaluate(()=>sessionStorage.getItem('dfl:retention-intent:v1')),'DFLBUYER01');
 await page.evaluate(()=>{location.hash='beneficio=INVALID';});await page.waitForFunction(()=>location.hash==='');assert.equal(await banner.count(),0);
 assert.deepEqual(errors,[]);await page.close();console.log('CUSTOMER_REWARD_INTENT_BROWSER_PASS',width);
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
