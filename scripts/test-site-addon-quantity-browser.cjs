"use strict";
/** addon-quantity v1 (VIS-CX02): REAL ProductDetailsModal in Chromium, flag ON and OFF. Synthetic catalog; no network, no orders. */
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const deps=path.join(process.env.RUNNER_TEMP,"dfl-platform-browser","node_modules"),{chromium}=require(path.join(deps,"playwright")),esbuild=require(path.join(deps,"esbuild"));
const addons=[{id:"cebola",name:"Cebola",price:0.99,disponivel:true},{id:"ovo",name:"Ovo",price:1.99,disponivel:true},{id:"bacon",name:"Bacon",price:2.99,disponivel:true}];
const product={id:"uai",name:"UAI",category:"lanches",description:"",image:"",price:13,disponivel:true,addonIds:["cebola","ovo","bacon"],maxAddonSelections:3};
const entry=`
import React from "react";import {createRoot} from "react-dom/client";
import {ProductDetailsModal} from "./src/components/ui/ProductDetailsModal";import {useUIStore} from "./src/store/ui";import {useCartStore} from "./src/store/cart.store";
globalThis.cart=useCartStore;useUIStore.setState({modalData:${JSON.stringify(product)}});
createRoot(document.getElementById("root")).render(<ProductDetailsModal/>);`;
const mocks={
 "@/hooks/useCatalog":`export const useCatalog=()=>({addons:${JSON.stringify(addons)},products:[${JSON.stringify(product)}],source:"hybrid",loading:false,error:""});`,
 "@/hooks/useCatalogCategories":`export const useCatalogCategories=()=>({activeCategories:[]});`,
 "@/components/layout/VisualCampaignProvider":`export const useVisualCampaign=()=>null;`,
 "@/lib/visualCampaignProduct":`export const featuredCampaignProduct=()=>null;`,
 "@/components/ui/CatalogImage":`export const CatalogImage=()=>null;`,
 "@/components/ui/CartToast":`export const CartToast=()=>null;`,
 "@/components/ui/ModalBase":`import React from "react";export const ModalBase=({children})=><div>{children}</div>;`,
 "@/lib/haptics":`export const haptic=()=>{};`,
 "next/link":`import React from "react";export default function Link({children,...p}){return <a {...p}>{children}</a>}`,
};
const build=(flag)=>esbuild.build({absWorkingDir:process.cwd(),stdin:{contents:entry,resolveDir:process.cwd(),loader:"tsx"},plugins:[{name:"mocks",setup(b){
 b.onResolve({filter:/.*/},a=>mocks[a.path]!==undefined?{path:a.path,namespace:"mock"}:undefined);b.onLoad({filter:/.*/,namespace:"mock"},a=>({contents:mocks[a.path],loader:"tsx",resolveDir:process.cwd()}));}}],
 bundle:true,write:false,outfile:"f.js",platform:"browser",format:"iife",jsx:"automatic",define:{"process.env.NODE_ENV":'"production"',"process.env.NEXT_PUBLIC_DFL_ADDON_QUANTITY_V1":JSON.stringify(flag)}});
(async()=>{
 const on=await build("true"),off=await build("false");const pick=(r,e)=>r.outputFiles.find(f=>f.path.endsWith(e)).text;
 const browser=await chromium.launch();
 try{for(const width of [320,360,390,412]){for(const flag of ["true","false"]){
  const r=flag==="true"?on:off;const page=await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce"});const errors=[];page.on("pageerror",e=>errors.push(String(e)));
  await page.route("**/*",rt=>rt.request().url()==="https://dafamilialanches.com.br/"?rt.fulfill({contentType:"text/html",body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0}'+pick(r,".css")+'</style><div id="root"></div>'}):rt.abort());
  await page.goto("https://dafamilialanches.com.br/");await page.addScriptTag({content:pick(r,".js")});
  await page.getByText("Deixe ainda mais gostoso").waitFor();
  if(flag==="true"){
   const addEgg=page.getByRole("button",{name:"Adicionar uma unidade de Ovo"}),addBacon=page.getByRole("button",{name:"Adicionar uma unidade de Bacon"}),addOnion=page.getByRole("button",{name:"Adicionar uma unidade de Cebola"});
   assert.ok(await page.getByText("+ R$ 1,99 / un.").isVisible());assert.ok((await addEgg.boundingBox()).height>=44);
   await addEgg.click();await addEgg.click();await addBacon.click();
   assert.ok(await page.getByLabel("2 unidades de Ovo").isVisible());assert.ok(await page.getByText("3 de 3").first().isVisible()||await page.getByText("3 adicionados").first().isVisible());
   // O resumo fica recolhido até o cliente abrir (prancha ER04); os valores continuam os mesmos.
   await page.getByText("Adicionais escolhidos").click();const bd=page.getByLabel("Resumo do valor");assert.match(await bd.innerText(),/Adicionais\s*R\$\s*6,97/);assert.match(await bd.innerText(),/R\$\s*19,97/);
   assert.equal(await addOnion.isDisabled(),true,"limite por soma de unidades");assert.equal(await addEgg.isDisabled(),true);
   await page.getByRole("button",{name:"Remover uma unidade de Ovo"}).click();assert.ok(await page.getByLabel("1 unidade de Ovo").isVisible());assert.equal(await addOnion.isDisabled(),false);
   await addEgg.click();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"sem overflow horizontal");
   await page.getByRole("button",{name:/Adicionar ao carrinho|Adicionar/}).last().click();
   const item=await page.evaluate(()=>cart.getState().items[0]);assert.equal(item.selectedAddons.length,3);assert.deepEqual(item.selectedAddons.map(a=>a.id).sort(),["bacon","ovo","ovo"]);assert.equal(Math.round(item.price*100),1997);assert.match(item.cartId,/bacon-ovo-ovo/);
  }else{
   assert.equal(await page.locator("[data-addon-quantity]").count(),0,"flag OFF mantem o seletor legado");
   const egg=page.getByRole("button",{name:/Ovo/}).first();await egg.click();assert.equal(await egg.getAttribute("aria-pressed"),"true");await egg.click();assert.equal(await egg.getAttribute("aria-pressed"),"false");
  }
  assert.deepEqual(errors,[]);console.log("ADDON_QUANTITY_BROWSER_PASS",width,flag==="true"?"flag-on":"flag-off");await page.close();
 }}}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
