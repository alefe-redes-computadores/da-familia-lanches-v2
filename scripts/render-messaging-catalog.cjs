'use strict';
// Renders the commercial message catalog from a worker source with synthetic data only.
const fs=require('node:fs'),ts=require('typescript');
const file=process.argv[2]||'docs/integration/messaging-gold-v95/index.ts.txt';
let src=fs.readFileSync(file,'utf8').replace(/^import .*$/m,'const createClient=()=>({});');
src+='\n;(globalThis).__r={render,receiptMessage}';
const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
globalThis.Deno={env:{get:()=>undefined},serve:()=>{}};
new Function('require','module','exports',js)(require,{exports:{}},{});
const {render}=globalThis.__r;
const items=[{name:'X-Bacon',quantity:2,unitPrice:15},{name:'Coca-Cola 2L',quantity:1,unitPrice:12,category:'bebida'}];
const base={order_number:'1042',total:50,delivery_fee:8,items,address:{street:'Rua Exemplo',number:'10',district:'Centro'}};
const cases=[
['Site · entrega · Pix na entrega','order.created',{...base,payment_method:'pix'}],
['Manual · sem número comprovado · dinheiro com troco','order.created',{...base,order_number:undefined,payment_method:'dinheiro',change_for:100},'entregas:dfl-abc'],
['Site · retirada · cartão','order.created',{...base,fulfillment_mode:'pickup',delivery_fee:0,payment_method:'cartao'}],
['Site · agendado','order.created',{...base,payment_method:'pix',scheduled_for:new Date(Date.now()+86400000).toISOString()}],
['Produção','order.production',base],
['Pronto · entrega','order.ready',base],
['Pronto · retirada','order.ready',{...base,fulfillment_mode:'pickup'}],
['A caminho · 2ª parada','delivery.started',{...base,stops_ahead:1,planned_stop:2,pending_stop_rank:2,total_stops:3,first_stop:false}],
['Próxima parada','delivery.next_stop',{...base,previous_stop_completed:true}],
['Pix copiado · entrega','order.pix_copied',{...base,payment_method:'pix'}],
['Pix copiado · retirada','order.pix_copied',{...base,payment_method:'pix',fulfillment_mode:'pickup'}],
['Pix copiado mas já pago (não envia)','order.pix_copied',{...base,payment_method:'pix',is_paid:true}],
['Pagamento confirmado (Pix)','order.payment_confirmed',{...base,payment_method:'pix',is_paid:true}],
['Entregue','delivery.completed',base],
['Retirado','order.pickup_completed',{...base,fulfillment_mode:'pickup'}],
['Ocorrência','delivery.failed',base],
['Cancelado','order.cancelled',{...base,cancel_public_message:'Cliente solicitou o cancelamento.'}],
];
for(const [t,tpl,p,oid] of cases){console.log('════ '+t+'\n'+(globalThis.__r.render(tpl,{fulfillment_mode:'delivery',customer_name:'Maria',...p},oid||'site-uuid-0000',null)||'(sem envio)')+'\n');}
