'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const file='docs/integration/bot-sync-360/worker.ts.txt';
const code=fs.readFileSync(file,'utf8')+'\nexport {render};';
const result=ts.transpileModule(code,{fileName:'worker.ts',compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
assert(!(result.diagnostics||[]).some(d=>d.category===ts.DiagnosticCategory.Error));
const m={exports:{}};new Function('require','module','exports','Deno',result.outputText)(()=>({createClient:()=>({})}),m,m.exports,{env:{get:()=>''},serve:()=>{}});
const {render}=m.exports;
const base={order_number:'FIXTURE01',customer_name:'Cliente sintético',total:50,payment_method:'pix',is_paid:true,observation:'Sem cebola',address:{street:'Rua Sintética',number:'1'},items:[{name:'1x COCA-COLA 2L',quantity:1,unitPrice:10},{name:'COCA 2L',quantity:1,unitPrice:10},{name:'Combo',quantity:2,unitPrice:15,components:[{name:'COCA 2L',quantity:2}]}]};
const origins=['site','loja','manual','ifood','food99','keeta'];
for(const origin of origins){
 const orderId=origin==='site'?'SYNTHETIC_SITE_ORDER':'entregas:dfl-synthetic-order-0001';
 for(const mode of ['delivery','pickup','external_delivery']){
  const p={...base,origin,fulfillment_mode:mode};
  for(const stage of ['order.created','order.production','order.ready','delivery.started','delivery.next_stop','delivery.completed','order.pickup_completed']){
   const out=render(stage,p,orderId,base.customer_name);
   const allowed=mode==='external_delivery'?['order.production','order.ready'].includes(stage):mode==='pickup'?stage.startsWith('order.'):stage!=='order.pickup_completed';
   assert.equal(Boolean(out),allowed,origin+' '+mode+' '+stage);
   if(!allowed)continue;
   assert.equal(out.split('\n').filter(line=>line.trim()).length,new Set(out.split('\n').filter(line=>line.trim())).size,'no duplicate lines');
   assert.doesNotMatch(out,/maquininha|Pix na entrega/i);
   if(mode!=='delivery')assert.doesNotMatch(out,/motoboy|saiu para entrega|próxima parada/i);
   if(stage==='order.created'){
    assert.match(out,/2x COCA 2L/i);assert.match(out,/2x Combo/i);assert.equal((out.match(/COCA 2L/g)||[]).length,1);
    assert.match(out,/Sem cebola/);assert.match(out,/Pix · pago/);
   }
  }
 }
}
console.log('BOT GOLD TEMPLATE PASS: 6 origins × 3 modalities × 7 stages, actual renderer, item aggregation and no fictitious logistics.');
