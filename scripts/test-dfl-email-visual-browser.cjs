"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const deps=path.join(process.env.RUNNER_TEMP,"dfl-platform-browser","node_modules"),{chromium}=require(path.join(deps,"playwright"));
function load(file,imports={}){const m={exports:{}};new Function("module","exports","require",ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>{assert.ok(Object.hasOwn(imports,n),n);return imports[n]});return m.exports}
const media=load("src/lib/mediaReference.ts"),p=load("src/lib/customerEmail/policy.ts",{"../mediaReference":media});
const order={userName:"Cliente sintético",status:"Pendente",tipoEntrega:"delivery",metodoPagamento:"pix",itens:[{name:"Combo 4 Uai",quantity:1,price:36.99,image:"/img/combo-4-uai.webp",selectedAddons:[{name:"Adicional sintético"}]},{name:"Produto com nome longo ".repeat(5),quantity:1,price:5}],subtotal:41.99,taxaEntrega:5,desconto:5,total:41.99};
(async()=>{
 fs.mkdirSync("platform-browser-evidence",{recursive:true});
 const browser=await chromium.launch({headless:true});
 try{for(const width of [320,390,412,768]){
  const page=await browser.newPage({viewport:{width,height:960}});const seen=[];
  await page.route("**/*",route=>{const url=route.request().url();seen.push(url);if(url.endsWith("/icon-192x192.png"))return route.fulfill({path:"public/icon-192x192.png",contentType:"image/png"});if(url.endsWith("/img/combo-4-uai.webp"))return route.fulfill({path:"public/img/combo-4-uai.webp",contentType:"image/webp"});return route.abort()});
  const email=p.orderEmail("site_54541f50",order);
  await page.setContent(email.htmlContent);await page.locator("img").last().evaluate(img=>img.decode());
  assert.equal(await page.locator("img").count(),2);assert.ok(await page.getByText("Pedido recebido!",{exact:true}).isVisible());assert.ok(await page.getByText("R$ 41,99",{exact:true}).last().isVisible());
  assert.equal(await page.getByRole("link",{name:"Acompanhar meu pedido"}).getAttribute("href"),"https://dafamilialanches.com.br/?pedidos=1");assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.ok(seen.every(url=>url==="https://dafamilialanches.com.br/icon-192x192.png"||url==="https://dafamilialanches.com.br/img/combo-4-uai.webp"));
  await page.screenshot({path:"platform-browser-evidence/email-order-"+width+".png",fullPage:true});
  await page.unroute("**/*");await page.route("**/*",route=>route.abort());await page.setContent(email.htmlContent);assert.ok(await page.getByText("1 × Combo 4 Uai",{exact:true}).isVisible());assert.ok(await page.getByRole("link",{name:"Acompanhar meu pedido"}).isVisible());
  const retention=p.retentionEmail("VOLTA-SYNTHETIC",10,40,Date.parse("2026-12-22T21:00:00Z"),"https://dafamilialanches.com.br/preferencias-email?token=synthetic","percent");
  await page.unroute("**/*");await page.route("**/*",route=>route.request().url()==="https://dafamilialanches.com.br/icon-192x192.png"?route.fulfill({path:"public/icon-192x192.png",contentType:"image/png"}):route.abort());await page.setContent(retention.htmlContent);await page.locator("img").first().evaluate(img=>img.decode());assert.ok(await page.getByRole("link",{name:"Cancelar recebimento"}).isVisible());assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:"platform-browser-evidence/email-retention-"+width+".png",fullPage:true});
  await page.unroute("**/*");await page.route("**/*",route=>route.abort());await page.setContent(retention.htmlContent);assert.ok(await page.getByText("DA FAMÍLIA LANCHES",{exact:true}).isVisible());assert.ok(await page.getByRole("link",{name:"Cancelar recebimento"}).isVisible());await page.screenshot({path:"platform-browser-evidence/email-retention-blocked-"+width+".png",fullPage:true});
  console.log("DFL_EMAIL_VISUAL_BROWSER_PASS",width,"order, retention, approved media, image blocked fallback, no external requests");await page.close();
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
