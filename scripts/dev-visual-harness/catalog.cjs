"use strict";
const fs=require("node:fs"),path=require("node:path");
const repo=process.cwd();
const deps=path.join(process.env.RUNNER_TEMP,"dfl-platform-browser","node_modules"),{chromium}=require(path.join(deps,"playwright")),esbuild=require(path.join(deps,"esbuild"));
const cats=[["promocoes","Promoções",0],["combos","Combos",10],["tradicionais","Tradicionais",20],["bebidas","Bebidas",30]];
const prods=[];let n=0;
for(const [c] of cats)for(let i=0;i<4;i++)prods.push({id:`${c}-${i}`,name:`Produto ${c} ${i+1}`,description:"Pão, hambúrguer, queijo e molho da casa.",price:20+i,oldPrice:c==="promocoes"?30:undefined,image:"/img/x.webp",category:c,disponivel:i!==3,sortOrder:n++});
const stubs={
 "@/hooks/useCatalog":`export const useCatalog=()=>({products:${JSON.stringify(prods)},addons:[],allAddons:[{id:"bacon",name:"Bacon",price:4,disponivel:true}],source:"hybrid",remoteProducts:${JSON.stringify(prods)},remoteAddons:[1,2,3,4,5,6,7,8],loading:false,error:null,refreshing:false})`,
 "@/hooks/useCatalogCategories":`export const useCatalogCategories=()=>({categories:${JSON.stringify(cats.map(([id,label,sortOrder])=>({id,label,active:true,sortOrder})))},remoteCategories:4,loading:false})`,
 "@/lib/firebase":`export const auth={authStateReady:async()=>{},currentUser:null};export const db={}`,
 "@/components/admin/ui/AdminExperienceProvider":`export const useAdminConfirm=()=>async()=>true;export const useAdminFeedback=()=>()=>{}`,
 "@/lib/adminCatalogClient":`export const mutateCatalog=async()=>({ok:true});export class CatalogMutationError extends Error{}`,
 "@/lib/publicCatalogClient":`export const patchPublicCatalogProduct=()=>true;export const readPublicCatalog=()=>({payload:null});export const subscribePublicCatalog=()=>()=>{};export const reloadPublicCatalogAfterMutation=async()=>{}`,
 "@/components/ui/CatalogImage":`export const CatalogImage=({alt})=>React.createElement("div",{style:{width:"100%",height:"100%",background:"#3a2f1d"},"aria-label":alt});import React from "react"`,
 "firebase/firestore":`export const doc=()=>({});export const collection=()=>({});export const onSnapshot=()=>()=>{};export const getDocs=async()=>({docs:[]});export const setDoc=async()=>{};export const query=()=>({});export const orderBy=()=>({});export const writeBatch=()=>({});`,
};
const entry=`import React from "react";import {createRoot} from "react-dom/client";import {CatalogAdmin} from "./src/components/admin/CatalogAdmin";createRoot(document.getElementById("root")).render(<CatalogAdmin/>);`;
(async()=>{
 const bundle=await esbuild.build({absWorkingDir:repo,stdin:{contents:entry,resolveDir:repo,loader:"tsx"},plugins:[{name:"stubs",setup(b){
  b.onResolve({filter:/.*/},a=>Object.hasOwn(stubs,a.path)?{path:a.path,namespace:"stub"}:null);
  b.onLoad({filter:/.*/,namespace:"stub"},a=>({contents:stubs[a.path],loader:"tsx",resolveDir:repo}));}}],bundle:true,write:false,outfile:"x.js",platform:"browser",format:"iife",jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'},logLevel:"error",loader:{".webp":"dataurl"}});
 const js=bundle.outputFiles.find(f=>f.path.endsWith(".js")).text,css=bundle.outputFiles.find(f=>f.path.endsWith(".css"))?.text||"";
 const browser=await chromium.launch();
 for(const width of [390]){
  const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1});
  const errs=[];page.on("pageerror",e=>errs.push(String(e)));page.on("console",m=>m.type()==="error"&&errs.push(m.text()));
  await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;background:#0a0d10;color:#fff;font-family:Arial,sans-serif}main{padding:10px}'+css+'</style><main><div id="root"></div></main>');
  await page.addScriptTag({content:js});await page.waitForTimeout(500);
  await page.screenshot({path:process.argv[2]+"/cardapio-"+width+".png",fullPage:false});
  await page.getByRole("button",{name:/Expandir tudo/}).click();await page.waitForTimeout(300);await page.screenshot({path:process.argv[2]+"/lista-"+width+".png",clip:{x:0,y:620,width,height:900},fullPage:true});
  const btn=page.getByRole("button",{name:/\+?\s*Produto/}).first();await btn.click();await page.waitForTimeout(400);
  await page.screenshot({path:process.argv[2]+"/editor-"+width+".png"});
  console.log("erros:",errs.slice(0,3));
 }
 await browser.close();
})();
