"use strict";
// Comportamento do agendamento num navegador: um dia aberto por vez, vaga lotada não é tocável.
const assert=require("node:assert/strict"),path=require("node:path");
const deps=path.join(process.env.RUNNER_TEMP,"dfl-platform-browser","node_modules"),{chromium}=require(path.join(deps,"playwright")),esbuild=require(path.join(deps,"esbuild"));
const entry=`
import React,{useState} from "react";import {createRoot} from "react-dom/client";
import {SchedulePicker} from "./src/components/ui/checkout/SchedulePicker";
const slot=(date,time,disabled=false)=>({value:date+"T"+time,date,time,label:"d · "+time+(disabled?" · Lotado":" · 2 vagas"),disabled});
const slots=[slot("2026-12-24","18:00",true),slot("2026-12-24","18:30"),slot("2026-12-25","19:00")];
function App(){const[v,setV]=useState("");return <SchedulePicker slots={slots} value={v} onSelect={x=>{globalThis.chosen=x;setV(x)}}/>}
createRoot(document.getElementById("root")).render(<App/>);`;
(async()=>{
 const out=await esbuild.build({absWorkingDir:process.cwd(),stdin:{contents:entry,resolveDir:process.cwd(),loader:"tsx"},bundle:true,write:false,outfile:"f.js",platform:"browser",format:"iife",jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'}});
 const file=ext=>out.outputFiles.find(f=>f.path.endsWith(ext)).text,browser=await chromium.launch();
 try{for(const width of [320,412]){
  const page=await browser.newPage({viewport:{width,height:800}});
  await page.setContent('<meta name="viewport" content="width=device-width"><style>body{margin:0;padding:12px}'+file(".css")+'</style><div id="root"></div>');await page.addScriptTag({content:file(".js")});
  const times=()=>page.locator("button strong").allInnerTexts();
  assert.deepEqual(await times(),["18:00","18:30"],"só os horários do primeiro dia");
  assert.equal(await page.getByRole("button",{name:/18:00/}).isDisabled(),true);
  await page.getByRole("button",{name:/25 de dezembro/}).click();assert.deepEqual(await times(),["19:00"]);
  await page.getByRole("button",{name:/19:00/}).click();assert.equal(await page.evaluate(()=>chosen),"2026-12-25T19:00");
  assert.equal(await page.getByRole("button",{name:/19:00/}).getAttribute("aria-pressed"),"true");
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert((await page.getByRole("button",{name:/19:00/}).boundingBox()).height>=44);
  await page.close();
 }}finally{await browser.close()}
 console.log("OK: agendamento no navegador (320 e 412)");
})().catch(e=>{console.error(e);process.exit(1)});
