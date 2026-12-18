"use strict";
const fs=require("node:fs"),path=require("node:path");
const repo=process.cwd();
const deps=path.join(process.env.RUNNER_TEMP,"dfl-platform-browser","node_modules"),{chromium}=require(path.join(deps,"playwright")),esbuild=require(path.join(deps,"esbuild"));
const [,,comp,out]=process.argv;
const snap=`{docs:[],empty:true,size:0,exists:()=>false,data:()=>({}),forEach(){},metadata:{hasPendingWrites:false,fromCache:false}}`;
const stubs={
 "@/lib/firebase":`export const auth={authStateReady:async()=>{},currentUser:{uid:"u",email:"a@b.c",getIdToken:async()=>"t"},onAuthStateChanged:(a,cb)=>{cb&&cb({uid:"u"});return()=>{}}};export const db={};export const app={}`,
 "firebase/firestore":`const S=${snap};export const doc=()=>({});export const collection=()=>({});export const query=()=>({});export const where=()=>({});export const orderBy=()=>({});export const limit=()=>({});export const onSnapshot=(r,a,b)=>{const cb=typeof a==="function"?a:a&&a.next;setTimeout(()=>cb&&cb(S),0);return()=>{}};export const getDoc=async()=>S;export const getDocs=async()=>S;export const setDoc=async()=>{};export const updateDoc=async()=>{};export const addDoc=async()=>({});export const deleteDoc=async()=>{};export const runTransaction=async(d,f)=>f({get:async()=>S,set(){},update(){}});export const serverTimestamp=()=>0;export const Timestamp={now:()=>({toDate:()=>new Date(),toMillis:()=>Date.now()}),fromMillis:m=>({toMillis:()=>m})};export const writeBatch=()=>({set(){},update(){},commit:async()=>{}});export const increment=()=>0;export const getCountFromServer=async()=>({data:()=>({count:0})});export const deleteField=()=>0;export const arrayUnion=()=>0;`,
 "@/components/admin/ui/AdminExperienceProvider":`export const useAdminConfirm=()=>async()=>true;export const useAdminFeedback=()=>()=>{}`,
};
const entry=`import "./src/app/globals.css";import "./src/app/admin/admin-ui.css";import "./src/components/admin/ui/admin-foundation.css";import React from "react";import pageStyles from "./src/app/admin/admin.module.css";import {createRoot} from "react-dom/client";import * as M from "./src/components/admin/${comp}";const C=M.${comp};createRoot(document.getElementById("root")).render(<main className={pageStyles.page}><C/></main>);`;
(async()=>{
 const bundle=await esbuild.build({absWorkingDir:repo,stdin:{contents:entry,resolveDir:repo,loader:"tsx"},plugins:[{name:"stubs",setup(b){
  b.onResolve({filter:/^\/(admin-|img\/|icons?\/|fonts?\/|logo)/},a=>({path:a.path,external:true}));
  b.onResolve({filter:/.*/},a=>Object.hasOwn(stubs,a.path)?{path:a.path,namespace:"stub"}:null);
  b.onLoad({filter:/.*/,namespace:"stub"},a=>({contents:stubs[a.path],loader:"tsx",resolveDir:repo}));}}],bundle:true,write:false,outfile:"x.js",platform:"browser",format:"iife",jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'},logLevel:"error",loader:{".png":"dataurl",".webp":"dataurl",".svg":"dataurl"}});
 const js=bundle.outputFiles.find(f=>f.path.endsWith(".js")).text,css=bundle.outputFiles.find(f=>f.path.endsWith(".css"))?.text||"";
 const browser=await chromium.launch();
 const page=await browser.newPage({viewport:{width:390,height:900}});
 const errs=[];page.on("pageerror",e=>errs.push(String(e).slice(0,160)));
 await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;color:#fff;font-family:Arial,sans-serif}main{padding:10px}'+css+'</style><main class="adminRoot" data-admin-surface="true"><div id="root"></div></main>');
 await page.addScriptTag({content:js});await page.waitForTimeout(700);
 await page.screenshot({path:out+"/"+comp+".png",fullPage:true});
 console.log(comp,"erros:",errs.slice(0,2));await browser.close();
})().catch(e=>console.log(comp,"FALHOU",String(e.message||e).split("\n").slice(0,3).join(" | ")));
