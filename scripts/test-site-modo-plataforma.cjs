require("./lib/feature-source.cjs");
'use strict';
// Modo Plataforma (sem motoboy próprio): retirada no Site, casa só por quem tem logística própria, e nada fica preso quando o modo desliga.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const cache=new Map();
const load=file=>{if(cache.has(file))return cache.get(file);const m={exports:{}};cache.set(file,m.exports);
 new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>id.startsWith('@/')?load('src/'+id.slice(2)+'.ts'):id.startsWith('.')?load(path.join(path.dirname(file),id)+'.ts'):require(id));
 return m.exports;};
const channels=load('src/lib/officialChannels.ts'),bao=load('src/lib/baoService.ts'),replies=load('src/lib/channelReplies.ts');
const all=['ifood','ifood-premium','food99-normal','food99-premium','keeta','whatsapp','instagram'].map(id=>({id,kind:['whatsapp','instagram'].includes(id)?'social':'platform',label:id,url:'https://x.test/'+id,enabled:true}));
assert.deepEqual(channels.channelsForStoreMode(all,'platforms_pickup_only').map(c=>c.id),['food99-normal','food99-premium','keeta','whatsapp','instagram']);
assert.equal(channels.channelsForStoreMode(all,'auto').length,all.length,'desligado, todos voltam');
const store={address:'Rua A',pickupOnly:true,platforms:[{name:'99Food',url:'https://x.test/99'},{name:'Keeta',url:'https://x.test/k'}]};
for(const q of ['vocês entregam?','tem delivery?','quero receber em casa','quanto é a taxa de entrega','o motoboy ta vindo hoje?','quanto demora a entrega']){
  const a=bao.resolveBaoService(q,store,null);assert(a&&/retirada no balcão/.test(a.guidance)&&/99Food ou pela Keeta/.test(a.guidance),q);assert.equal(a.links.length,2,q);
}
const normal=bao.resolveBaoService('vocês entregam?',{...store,pickupOnly:false},null);assert(!/retirada no balcão/.test(normal.guidance),'operação normal não muda');
for(const q of ['posso pagar na entrega?','aceita cartão?','precisa de troco']){const a=bao.resolveBaoService(q,store,null);assert(!a||!/na entrega/.test(a.guidance),q);}
assert.equal(bao.resolveBaoService('x bacon',store,null),null,'pergunta de cardápio não vira entrega');
assert.equal(bao.resolveBaoService('quero levar um uai',store,null),null);
const texts=replies.buildChannelReplies({origin:'https://s.test',channels:all,hours:'',pickupOnly:true,coupon:''}).map(r=>r.text).join('\n');
assert(!texts.includes('ifood')&&texts.includes('keeta'),'resposta pronta não manda para quem depende do motoboy');
const checkout=fs.readFileSync('src/components/ui/CheckoutModal.tsx','utf8');
assert(checkout.includes('const deliveryMode: DeliveryMode = pickupOnly ? "pickup" : chosenDeliveryMode;')&&!checkout.includes('setDeliveryMode("pickup")'),'o modo da loja não grava retirada como escolha do cliente');
assert(checkout.includes('lastDeliveryMode: chosenDeliveryMode'));
assert(checkout.includes('onChange={(v)=>{if(!pickupOnly)setDeliveryMode(v)}}'),'tocar na única opção do modo não apaga a escolha de antes');
assert(fs.readFileSync('src/app/api/orders/route.ts','utf8').includes('authoritativeStore.mode === "platforms_pickup_only" && incoming.tipoEntrega !== "pickup"'),'o servidor segue recusando entrega própria');
assert(checkout.includes('couponApplied: Boolean(manualAppliedCouponCode || reapplyCouponRef.current)')&&checkout.includes('reapplyCouponRef.current = draft.couponApplied ? recoveredCoupon : ""'),'cupom aplicado volta aplicado depois de recarregar');
console.log('Modo Plataforma: canais, Bão, respostas prontas e escolha do cliente OK');
