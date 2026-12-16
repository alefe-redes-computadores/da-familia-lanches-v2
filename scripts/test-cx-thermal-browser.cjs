"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const {chromium}=require(path.join(process.env.RUNNER_TEMP,"dfl-platform-browser","node_modules","playwright"));
const cache=new Map();
function load(file){if(cache.has(file))return cache.get(file);const m={exports:{}};cache.set(file,m.exports);new Function("require","module","exports",ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>load(path.resolve(path.dirname(file),id+".ts")),m,m.exports);return m.exports;}
const {buildThermalReceiptHtml}=load(path.resolve("src/lib/thermalReceipt.ts"));
const order={id:"test-0001",tipoEntrega:"delivery",status:"Em Produção",userName:"Cliente fictício",deliverySnapshot:{street:"Rua fictícia muito longa",number:"123",district:"Bairro de teste",reference:"Portão azul"},itens:[{name:"Lanche de teste",quantity:2,price:20,selectedAddons:[],observation:"Sem cebola"}],total:45,metodoPagamento:"dinheiro",trocoPara:50,observacao:"Teste — não entregar"};
(async()=>{const browser=await chromium.launch();fs.mkdirSync("platform-browser-evidence",{recursive:true});try{
const page=await browser.newPage({viewport:{width:390,height:850}});let requests=0;await page.route("**/*",r=>{if(r.request().url()==="https://example.invalid/")return r.fulfill({contentType:"text/html",body:buildThermalReceiptHtml(order,"58",{example:true,rememberPaper:true})});requests++;return r.abort();});
await page.addInitScript(()=>{window.printCalls=0;window.print=()=>window.printCalls++});
await page.goto("https://example.invalid/");assert.equal(await page.evaluate(()=>printCalls),0);
for(const width of ["58","80"]){await page.locator('[data-set-paper="'+width+'"]').click();assert.equal(await page.evaluate(()=>localStorage.getItem("dfl:print-paper-v1")),width);for(const kind of ["full","kitchen","courier"]){await page.locator('[data-set-ticket="'+kind+'"]').click();assert.equal(await page.locator("body").getAttribute("data-ticket"),kind);assert(await page.getByText("TESTE DE IMPRESSÃO — NÃO É PEDIDO REAL").isVisible());assert.equal(await page.getByText("ITENS DO PEDIDO",{exact:true}).isVisible(),kind!=="courier");assert.equal(await page.getByText("DESTINO",{exact:true}).isVisible(),kind==="courier");if(kind==="courier"){assert(await page.getByText(/Recebimento não confirmado/).isVisible());assert(await page.getByText(/Portão azul/).isVisible());}const rect=await page.locator(".receipt").boundingBox();assert(Math.abs(rect.width-(width==="58"?48:68)*96/25.4)<1);await page.screenshot({path:"platform-browser-evidence/cx-print-"+width+"-"+kind+".png",fullPage:true});}}
await page.locator("#dfl-calibrate").click();assert(await page.locator(".calibration").isVisible());assert.equal(await page.locator(".receipt").isVisible(),false);assert.equal(await page.evaluate(()=>printCalls),0);await page.locator("#dfl-print-now").click();assert.equal(await page.evaluate(()=>printCalls),1);assert.equal(requests,0);
for(const status of ["Cancelado","Agendado","Reembolsado"])assert(!buildThermalReceiptHtml({...order,status},"58").includes('data-set-ticket="courier"'));
assert(!buildThermalReceiptHtml({...order,tipoEntrega:"pickup"},"58").includes('data-set-ticket="courier"'));
assert(buildThermalReceiptHtml({...order,isPaid:true},"58").includes("Pagamento confirmado — não cobrar novamente"));
assert(!buildThermalReceiptHtml(order,"58").includes("TESTE DE IMPRESSÃO — NÃO É PEDIDO REAL"));
console.log("CX PRINT BROWSER PASS — 6 previews, explicit print, calibration, payment and non-operational orders");
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
