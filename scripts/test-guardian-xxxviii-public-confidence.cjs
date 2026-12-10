const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),ts=require("typescript");
const read=p=>fs.readFileSync(p,"utf8");
function load(p,modules){const mod={exports:{}};const js=ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;vm.runInNewContext(js,{module:mod,exports:mod.exports,require:id=>{assert.ok(id in modules,id);return modules[id]},Date,console});return mod.exports;}
(async()=>{
 let fromCache=true,fail=false,calls=0;
 const firestore={doc:(_db,...path)=>path.join("/"),getDoc:async(path)=>{calls++;if(fail)throw Error("OFFLINE");return{metadata:{fromCache},exists:()=>true,data:()=>path==="settings/commercial"?{freeDeliveryEnabled:true,globalMinimum:70}:{defaultFee:7}}}};
 const modules={"firebase/firestore":firestore,"@/lib/firebase":{db:{}}};
 const commercial=load("src/lib/commercialSettings.ts",modules),rates=load("src/lib/deliveryRates.ts",modules);
 await assert.rejects(()=>commercial.getCommercialSettings(),/NOT_CONFIRMED/);
 await assert.rejects(()=>rates.getDefaultDeliveryFee(true),/NOT_CONFIRMED/);
 fromCache=false;
 const confirmed=await commercial.getCommercialSettings();
 assert.equal(commercial.freeDeliveryThreshold(confirmed,"Bairro"),70);
 const count=calls;assert.equal((await commercial.getCommercialSettings()).globalMinimum,70);assert.equal(calls,count);
 assert.equal(await rates.getDefaultDeliveryFee(true),7);
 fail=true;await assert.rejects(()=>rates.getDefaultDeliveryFee(true),/OFFLINE/);assert.equal(await rates.getDefaultDeliveryFee(),6);
 const checkout=read("src/components/ui/CheckoutModal.tsx"),cart=read("src/components/ui/CartModal.tsx"),header=read("src/components/layout/Header.tsx"),orders=read("src/components/ui/OrdersModal.tsx");
 assert.match(checkout,/commercialSettings\? |commercialSettings \? freeDeliveryThreshold/);
 assert.match(checkout,/confirmedFeeDistrict===normalizeDistrict\(bairro\)/);
 assert.match(checkout,/if \(!freightConfirmed\)/);
 assert.match(checkout,/freightConfirmed\?money\(total\):"A confirmar"/);
 assert.match(cart,/useState<CommercialSettings\|null>\(null\)/);
 assert.match(header,/operationPending=shopStatus\.confirmed===false/);
 assert.match(orders,/publicOrderSummary/);assert.match(orders,/clean\(order\.observacao\)/);
 const privacy=read("src/components/ui/PrivacyBanner.tsx");assert.match(privacy,/!visible\|\|activeModal\|\|menuOpen/);
 console.log("Guardian XXXVIII public confidence: remote-only fee, recovery, neutral status, public summary and unobstructed privacy PASS");
})().catch(error=>{console.error(error);process.exitCode=1});