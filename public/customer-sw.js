/* DFL Customer PWA: network-first, no order/session/API cache.
 * Independent from admin-sw.js scoped to /admin/ or the separate admin origin. */
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("fetch",event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=="GET"||event.request.mode!=="navigate"||url.origin!==self.location.origin||url.pathname.startsWith("/admin")||url.pathname.startsWith("/api/")||url.pathname==="/acompanhar")return;
 event.respondWith(fetch(event.request).catch(()=>new Response('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Da Família · Sem conexão</title><body style="background:#111;color:#fff;font:16px system-ui;padding:32px"><h1>Sem conexão</h1><p>Conecte-se à internet para consultar o cardápio e acompanhar seus pedidos. Nenhum pedido foi enviado.</p><p><a href="/" style="color:#ffca28">Tentar novamente</a></p><p><a href="https://contingencia.dafamilialanches.com.br/" rel="noopener" style="color:#93c5fd">Ver cardápio reserva</a></p></body></html>',{status:503,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}})));
});
/* Customer-only order channel; registration requires explicit order-specific consent. */
const orderUrl=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{1,160}$/.test(id)?"/?pedidos=1&pedido="+encodeURIComponent(id):"/?pedidos=1";
self.addEventListener("push",event=>{
 let data;try{data=event.data?.json();}catch{return;}
 if(data?.channel!=="dfl.customer.order"||!["ready","accepted","completed","dispatched","redelivery"].includes(data.status))return;
 const title="Da Família Lanches",body=data.status==="ready"?"Seu pedido está pronto. Abra o aplicativo para acompanhar.":data.status==="redelivery"?"A loja respondeu sobre a nova tentativa de entrega. Abra o aplicativo para ver.":data.status==="dispatched"?"Seu pedido saiu para entrega.":data.status==="accepted"?"Seu pedido foi aceito.":"Seu pedido foi concluído.";
 event.waitUntil(self.registration.showNotification(title,{body,icon:"/icon-192x192.png?v=r06",badge:"/notification-icon.png?v=r06",tag:typeof data.tag==="string"&&/^[a-f0-9]{32}$/.test(data.tag)?"dfl-customer-"+data.tag:"dfl-customer-order",data:{url:orderUrl(data.orderId)}}));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();const target=event.notification.data?.url;const dest=typeof target==="string"&&target.startsWith("/?pedidos=1")?target:"/?pedidos=1";event.waitUntil((async()=>{const list=await self.clients.matchAll({type:"window",includeUncontrolled:true});const client=list.find(c=>new URL(c.url).origin===self.location.origin&&!new URL(c.url).pathname.startsWith("/admin"));if(client){await client.navigate(dest).catch(()=>{});await client.focus();return;}await self.clients.openWindow(dest);})());
});
