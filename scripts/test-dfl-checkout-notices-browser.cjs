"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const deps=path.join(process.env.RUNNER_TEMP,"dfl-platform-browser","node_modules"),{chromium}=require(path.join(deps,"playwright")),esbuild=require(path.join(deps,"esbuild"));
const entry=`
import React,{useState} from "react";import {createRoot} from "react-dom/client";
import {CheckoutNoticeChannels} from "./src/components/ui/CheckoutNoticeChannels";
import styles from "./src/components/ui/CheckoutModal.module.css";import {MessageCircle,Check} from "lucide-react";
const user={uid:"synthetic",email:"synthetic@example.invalid",emailVerified:true,getIdToken:async()=>"synthetic"};
function Fixture(){const [selected,setSelected]=useState(true),[wa,setWa]=useState(true),[pickup,setPickup]=useState(true),[signed,setSigned]=useState(true);globalThis.setPickup=setPickup;globalThis.setSigned=setSigned;
return <main className={styles.body}><section className={styles.r35NotificationChoice}><div className={styles.r35NotificationIntro}><span>ATUALIZAÇÕES DO PEDIDO</span><strong>Avisos sobre meu pedido</strong><p>Acompanhe pelo Site. Os avisos não incluem promoções.</p></div><CheckoutNoticeChannels user={signed?user:null} pickup={pickup} emailSelected={selected} onEmailChange={setSelected} disabled={false} online={true}><button role="switch" aria-label="Receber avisos deste pedido pelo WhatsApp" aria-checked={wa} className={styles.r39NotificationSwitch} onClick={()=>setWa(v=>!v)}><span className={styles.channelIcon}><MessageCircle size={20}/></span><span className={styles.r39NotificationSwitchCopy}><strong>WhatsApp</strong><small>{wa?"Atualizações do pedido, mediante sua confirmação.":"Não receber atualizações por WhatsApp."}</small></span><span className={styles.r39NotificationIndicator}>{wa&&<Check size={13}/>}</span></button></CheckoutNoticeChannels><div className={styles.r35NotificationActions}><button className={wa?styles.r35NotificationConfirm:styles.r35NotificationWithout}><span>{wa?"Confirmar pedido + receber avisos no WhatsApp":"Confirmar pedido sem avisos no WhatsApp"}</span><b>R$ 41,99</b></button></div><p className={styles.r35NotificationFootnote}>A escolha vale somente para este pedido.</p></section></main>}
createRoot(document.getElementById("root")).render(<Fixture/>);
`;
(async()=>{
const bundle=await esbuild.build({absWorkingDir:process.cwd(),stdin:{contents:entry,resolveDir:process.cwd(),loader:"tsx"},plugins:[{name:"offline",setup(b){b.onResolve({filter:/^@\/lib\/firebase$/},()=>({path:"auth",namespace:"fixture"}));b.onLoad({filter:/.*/,namespace:"fixture"},()=>({contents:'export const auth={currentUser:{uid:"synthetic"}};',loader:"js"}))}}],bundle:true,write:false,outfile:"fixture.js",platform:"browser",format:"iife",jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'}});
const js=bundle.outputFiles.find(f=>f.path.endsWith(".js")).text,css=bundle.outputFiles.find(f=>f.path.endsWith(".css")).text;
fs.mkdirSync("platform-browser-evidence",{recursive:true});const browser=await chromium.launch();
try{for(const width of [320,360,390,412,768]){
 const page=await browser.newPage({viewport:{width,height:850},reducedMotion:"reduce"});const errors=[];page.on("pageerror",e=>errors.push(String(e)));
 await page.addInitScript(()=>{let permission="default";globalThis.promptCalls=0;globalThis.setPermission=p=>{permission=p;window.dispatchEvent(new Event("focus"))};Object.defineProperty(window,"Notification",{configurable:true,value:{get permission(){return permission},requestPermission:async()=>{globalThis.promptCalls++;permission="granted";return permission}}});Object.defineProperty(window,"PushManager",{configurable:true,value:function(){}});});
 await page.route("**/*",r=>r.request().url().endsWith("/api/customer/checkout-notices")?r.fulfill({contentType:"application/json",body:JSON.stringify({ok:true,emailEligible:true,emailAvailable:true,pickupPushAvailable:true})}):r.request().url()==="https://dafamilialanches.com.br/"?r.fulfill({contentType:"text/html",body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;padding:14px;background:#f7f3eb;font-family:Arial,sans-serif}main{max-width:480px;margin:auto}'+css+'</style><div id="root"></div>'}):r.abort());
 await page.goto("https://dafamilialanches.com.br/");await page.addScriptTag({content:js});
 const email=page.getByRole("switch",{name:"Receber confirmação deste pedido por e-mail"}),wa=page.getByRole("switch",{name:"Receber avisos deste pedido pelo WhatsApp"}),permit=page.getByRole("button",{name:"Permitir notificações"});
 await permit.waitFor();assert.equal(await email.getAttribute("aria-checked"),"true");assert.equal(await page.evaluate(()=>promptCalls),0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.ok((await email.boundingBox()).height>=44);
 await page.screenshot({path:"platform-browser-evidence/checkout-notices-default-"+width+".png",fullPage:true});
 await email.click();await wa.click();assert.equal(await email.getAttribute("aria-checked"),"false");assert.equal(await wa.getAttribute("aria-checked"),"false");
 await permit.click();await page.getByText("Permitidas",{exact:true}).waitFor();assert.equal(await page.evaluate(()=>promptCalls),1);assert.ok(await page.getByText(/Vincule o aviso deste pedido/).isVisible());
 await page.screenshot({path:"platform-browser-evidence/checkout-notices-optout-"+width+".png",fullPage:true});
 await page.evaluate(()=>setPermission("denied"));await page.getByText("Bloqueadas",{exact:true}).waitFor();assert.equal(await permit.count(),0);
 await page.evaluate(()=>setPickup(false));await page.getByText(/exclusivo de retirada/).waitFor();assert.ok(await page.getByText("Bloqueadas",{exact:true}).isVisible());
 await page.evaluate(()=>setSigned(false));assert.equal(await email.isDisabled(),true);assert.equal(await email.getAttribute("aria-checked"),"false");assert.equal(await page.evaluate(()=>promptCalls),1);assert.deepEqual(errors,[]);
 console.log("DFL_CHECKOUT_NOTICES_BROWSER_PASS",width);await page.close();
}}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});