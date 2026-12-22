'use strict';
// Painel "Ingredientes e retiradas": estados, definição por ingrediente em lote, prévia e salvamento; 320/390/768 sem estouro.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const deps=path.join(process.env.RUNNER_TEMP,'dfl-platform-browser','node_modules'),{chromium}=require(path.join(deps,'playwright')),esbuild=require(path.join(deps,'esbuild'));
const fixtures={'@/lib/adminCatalogClient':'globalThis.calls=[];export const mutateCatalog=async(input)=>{calls.push(input);if(globalThis.failNext){globalThis.failNext=false;throw new Error("Falhou de propósito")}return {backupId:"bk-1"}};'};
const entry=`import React,{useState} from "react";import {createRoot} from "react-dom/client";import {CatalogCompletenessPanel} from "./src/components/admin/CatalogCompletenessPanel";
const mk=(id,name,items,extra={})=>({id,name,description:"d",price:20,image:"/x.jpg",category:"tradicionais",disponivel:true,detailsItems:items,...extra});
const products=[mk("a","Bão",["Pão","Hambúrguer","Cebola","Tomate","Alface"]),mk("b","Frango",["Pão","Filé de frango","Cebola","Tomate"]),mk("c","Cadim",["Pão","Salsicha","Cebola"],{removableIngredients:[{id:"salsicha",label:"Salsicha"}]}),mk("d","Novo",undefined),{...mk("e","Coca",undefined),category:"bebidas"},{...mk("f","Combo",undefined),category:"combos",bundleItems:[{productId:"a",quantity:1}]}];
const App=()=>{const [msg,setMsg]=useState("");return <div><CatalogCompletenessPanel products={products} onFilter={g=>{globalThis.filtered=g}} onApplied={(id,text)=>{setMsg(text)}} onError={t=>setMsg("erro: "+t)}/><p id="msg">{msg}</p></div>};
createRoot(document.getElementById("root")).render(<App/>);`;
(async()=>{const b=await esbuild.build({absWorkingDir:process.cwd(),stdin:{contents:entry,resolveDir:process.cwd(),loader:"tsx"},plugins:[{name:"fx",setup(build){build.onResolve({filter:/.*/},a=>Object.hasOwn(fixtures,a.path)?{path:a.path,namespace:"fixture"}:null);build.onLoad({filter:/.*/,namespace:"fixture"},a=>({contents:fixtures[a.path],loader:"tsx"}));}}],bundle:true,write:false,outfile:"fixture.js",platform:"browser",format:"iife",jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'}});
const js=b.outputFiles.find(f=>f.path.endsWith(".js")).text,css=b.outputFiles.find(f=>f.path.endsWith(".css")).text;fs.mkdirSync("platform-browser-evidence",{recursive:true});const browser=await chromium.launch();
try{for(const width of [320,390,768]){const page=await browser.newPage({viewport:{width,height:800},reducedMotion:"reduce"});const errors=[];page.on("pageerror",e=>errors.push(String(e)));
await page.route("**/*",r=>r.request().url()==="https://fixture.invalid/"?r.fulfill({contentType:"text/html",body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+fs.readFileSync('src/app/globals.css','utf8')+'body{margin:0;background:#0b0c0e;padding:12px}'+css+'</style><div id="root"></div>'}):r.abort());
await page.goto("https://fixture.invalid/");await page.addScriptTag({content:js});
const root=page.getByRole("region",{name:"Ingredientes e retiradas do cardápio"});await root.waitFor();
// Recolhido por padrão: a lista de produtos vem primeiro; o trabalho em lote abre sob demanda.
assert.equal(await root.locator("details").first().evaluate(e=>e.open),false);await root.locator("summary").first().click();
await root.getByText("3 de 4").first().waitFor();await root.getByText("0 de 3").first().waitFor();await root.getByText("1 de 3").waitFor();
assert(await root.getByText(/Nada é marcado sem a sua escolha/).count()===1);
assert.equal(await root.getByRole("button",{name:/1 lanche sem ingredientes/}).count(),1,"singular");
assert.equal(await root.getByRole("button",{name:"Confirmar por lanche"}).count(),1);
await root.getByRole("button",{name:/lanche sem ingredientes/}).click();assert.equal(await page.evaluate(()=>filtered),"ingredients");
await page.screenshot({path:`platform-browser-evidence/catalogo-completude-${width}-painel.png`});
await root.getByRole("button",{name:"Definir retiradas por ingrediente"}).click();const dialog=page.getByRole("dialog",{name:"Definir retiradas por ingrediente"});await dialog.waitFor();
assert(await dialog.getByRole("button",{name:"Revisar"}).isDisabled(),"nada marcado, nada avança");
await dialog.getByRole("checkbox",{name:/Cebola/}).check();await dialog.getByText("Vai valer em 3 lanches").waitFor();
await page.screenshot({path:`platform-browser-evidence/catalogo-completude-${width}-escolha.png`});
for(const el of await dialog.getByRole("button").all()){const r=await el.boundingBox();assert(r.height>=43.5&&r.width>=43.5,"alvo de toque confortável")}
assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"sem rolagem lateral");
await dialog.getByRole("button",{name:"Revisar"}).click();await dialog.getByText("pode tirar: Cebola").first().waitFor();assert.equal(await dialog.getByText("pode tirar: Cebola").count(),3);
await page.screenshot({path:`platform-browser-evidence/catalogo-completude-${width}-revisao.png`});
await dialog.getByRole("button",{name:"Salvar retiradas"}).click();await page.getByText(/Retiradas salvas em 3 lanches\. Cópia de segurança: bk-1/).waitFor();
const call=(await page.evaluate(()=>calls)).at(-1);assert.equal(call.action,"setProductRemovals","só o campo de retiradas; nunca o produto inteiro");assert.equal(call.items.length,3);
assert.deepEqual(call.items.find(i=>i.id==="c"),{id:"c",add:[{id:"cebola",label:"Cebola"}]},"soma à retirada que já existe, sem reenviar preço, foto ou disponibilidade");
assert(call.items.every(i=>Object.keys(i).sort().join()==="add,id"),"o pedido não carrega nenhum outro campo");
assert(!call.items.some(i=>["d","e","f"].includes(i.id)),"bebida, combo e item sem lista ficam de fora");
// confirmações explícitas por lanche
await root.getByRole("button",{name:"Confirmar por lanche"}).click();const decide=page.getByRole("dialog",{name:"Confirmar ingredientes e retiradas por lanche"});await decide.waitFor();
assert(await decide.getByRole("button",{name:"Salvar"}).isDisabled(),"nada vem marcado");assert.equal(await decide.getByRole("checkbox",{checked:true}).count(),0,"nada ligado automaticamente");
await page.screenshot({path:`platform-browser-evidence/catalogo-completude-${width}-confirmar.png`});
await decide.getByRole("checkbox",{name:"Lista completa"}).first().check();await decide.getByRole("checkbox",{name:"Sem retirada"}).first().check();
assert.equal(await decide.getByRole("checkbox",{name:"Já tem retirada"}).first().isDisabled(),true,"quem já tem retirada não vira \"sem retirada\"");
await decide.getByRole("button",{name:/Salvar \(1\)/}).click();await page.getByText(/Confirmações salvas em 1 lanche\./).waitFor();
const c2=(await page.evaluate(()=>calls)).at(-1);assert.equal(c2.action,"setProductComposition");assert.deepEqual(c2.items,[{id:"a",ingredientsComplete:true,noRemovalsAllowed:true}]);
await root.getByRole("button",{name:"Confirmar por lanche"}).click();await decide.getByRole("button",{name:"Marcar listas como completas"}).click();await decide.getByRole("button",{name:/Salvar \(/}).click();await page.getByText(/Confirmações salvas em 3 lanches\./).waitFor();
assert.deepEqual((await page.evaluate(()=>calls)).at(-1).items.map(i=>i.id).sort(),["a","b","c"]);
// erro do servidor aparece e nada some
await page.evaluate(()=>{globalThis.failNext=true});await root.getByRole("button",{name:"Definir retiradas por ingrediente"}).click();await dialog.getByRole("checkbox",{name:/Tomate/}).check();await dialog.getByRole("button",{name:"Revisar"}).click();await dialog.getByRole("button",{name:"Salvar retiradas"}).click();await page.getByText(/erro: Falhou de propósito/).waitFor();
assert.deepEqual(errors,[]);await page.close()}
console.log("OK Catálogo: painel de completude e lote de retiradas validados em 320, 390 e 768 px")}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
