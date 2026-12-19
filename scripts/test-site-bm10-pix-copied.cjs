'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const worker=fs.readFileSync('docs/integration/messaging-gold-v95/index.ts.txt','utf8');
const js=ts.transpileModule(worker.replace(/^import .*$/m,'const createClient=()=>({});')+'\n;globalThis.__r={render}',{compilerOptions:{module:1,target:99}}).outputText;
globalThis.Deno={env:{get:()=>undefined},serve:()=>{}};
new Function('require','module','exports',js)(require,{exports:{}},{});
const {render}=globalThis.__r;
const p={order_number:'1042',total:50,payment_method:'pix',customer_name:'Maria',fulfillment_mode:'delivery'};
const copied=render('order.pix_copied',p,'site_x',null);
assert(/Antecipe seu pagamento/.test(copied)&&/R\$\s?50,00/.test(copied)&&/enviar? o comprovante|envie o comprovante/.test(copied));
assert(!/confirmad[oa]!/i.test(copied.split('\n')[0]),'copy must not read as confirmation');
assert.equal(render('order.pix_copied',{...p,is_paid:true},'site_x',null),'','paid order must not get a charge');
assert.equal(render('order.pix_copied',{...p,payment_method:'dinheiro'},'site_x',null),'');
assert(/pagar novamente na retirada/.test(render('order.pix_copied',{...p,fulfillment_mode:'pickup'},'site_x',null)));
assert(!/PEDIDO DA LOJA|#[0-9A-F]{8}\b.*uuid/i.test(render('order.created',{...p,order_number:undefined},'entregas:dfl-abcdefabcdef',null)),'no invented number');
assert(!/#abcdef|#ABCDEFAB/i.test(render('order.production',{customer_name:'M'},'entregas:dfl-abcdefabcdef',null)));
assert(!/deliveryPaymentLine|já separado/.test(worker),'dead "troco já separado" removed');
// supersession wiring
assert(/SKIPPED_PIX_ALREADY_CONFIRMED/.test(worker)&&/SKIPPED_PIX_NO_LONGER_PENDING/.test(worker));
const sql=fs.readFileSync('docs/integration/messaging-gold-v95/01-migration-reserve-pix-copied.sql','utf8');
assert(/'order\.pix_copied'/.test(sql));
// Site gates present and default-off
const proj=fs.readFileSync('src/lib/integration/server/messagingProjection.ts','utf8');
assert(/DFL_BOT_PIX_COPIED_ENABLED!=="true"\)return \{created:false,reason:"pix_copied_feature_off"/.test(proj));
assert(/DFL_BOT_PIX_COPIED_ENABLED!=='true'/.test(fs.readFileSync('src/lib/integration/server/messagingR11Policy.ts','utf8')));
console.log('BM10 Pix copiado: OK');
assert(/pixCopiedApproved/.test(fs.readFileSync('src/lib/integration/server/messagingR11Policy.ts','utf8')),'Pix copiado nao depende da lista sensivel');
console.log('BM10 Pix copiado (gate proprio): OK');
