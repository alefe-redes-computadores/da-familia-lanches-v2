/** Push de entrega: o aviso leva o código do pedido e o toque abre o cartão certo. */
const fs=require('fs');const vm=require('vm');let n=0;
const ok=(t,v)=>{if(!v){console.error('FALHOU:',t);process.exit(1)}n++;console.log('OK PUSH:',t)};
const sw=fs.readFileSync('public/customer-sw.js','utf8'),sv=fs.readFileSync('src/lib/customerPush/server.ts','utf8'),pg=fs.readFileSync('src/app/HomeView.tsx','utf8'),om=fs.readFileSync('src/components/ui/OrdersModal.tsx','utf8');
ok('servidor inclui o código do pedido no conteúdo do aviso',sv.includes('JSON.stringify({channel:"dfl.customer.order",status:eventKind,orderId:id,'));
// executa o service worker de verdade com um ambiente falso
const shown=[],opened=[],navigated=[],handlers={};
const ctx={self:{addEventListener:(t,f)=>handlers[t]=f,location:{origin:'https://x.test'},skipWaiting(){},clients:{claim(){},matchAll:async()=>[],openWindow:async u=>opened.push(u)},registration:{showNotification:async(t,o)=>shown.push(o)}},URL,Response,fetch};
vm.createContext(ctx);vm.runInContext(sw,ctx);
const push=d=>handlers.push({data:{json:()=>d},waitUntil:p=>p});
push({channel:'dfl.customer.order',status:'dispatched',orderId:'AbC_123-x',tag:'a'.repeat(32)});
ok('entrega: texto "saiu para entrega" e destino com o código do pedido',shown[0].body==='Seu pedido saiu para entrega.'&&shown[0].data.url==='/?pedidos=1&pedido=AbC_123-x');
push({channel:'dfl.customer.order',status:'ready',orderId:'../evil?x=1',tag:'a'.repeat(32)});
ok('código malformado é ignorado (abre só a lista de pedidos)',shown[1].data.url==='/?pedidos=1');
push({channel:'dfl.customer.order',status:'ready',tag:'a'.repeat(32)});
ok('aviso antigo sem código continua funcionando (retirada)',shown[2].data.url==='/?pedidos=1'&&shown[2].body.startsWith('Seu pedido está pronto'));
push({channel:'outro',status:'ready'});ok('aviso de outro canal é ignorado',shown.length===3);
(async()=>{const clicked=handlers.notificationclick({notification:{close(){},data:{url:shown[0].data.url}},waitUntil:p=>p.then?p:0});await new Promise(r=>setTimeout(r,20));
 ok('toque abre a janela no destino com o código',opened[0]==='/?pedidos=1&pedido=AbC_123-x');
 const hand2=[];handlers.notificationclick({notification:{close(){},data:{url:'https://evil.test/'}},waitUntil:p=>hand2.push(p)});await Promise.all(hand2);
 ok('destino fora do site é recusado',opened[1]==='/?pedidos=1');
 ok('página guarda o código e limpa a URL',pg.includes('"dfl-focus-order-v1"')&&pg.includes('url.searchParams.delete("pedido")'));
 ok('lista de pedidos rola até o pedido e o destaca; troca de aba se preciso',om.includes('data-order-id={order.id}')&&om.includes('scrollIntoView')&&om.includes('"active":"history"'));
 console.log(`PUSH — ${n} contratos OK`)})();
