/* DFL Customer PWA: network-first, no order/session/API cache.
 * Independent from admin-sw.js scoped to /admin/ or the separate admin origin. */
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("fetch",event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=="GET"||event.request.mode!=="navigate"||url.origin!==self.location.origin||url.pathname.startsWith("/admin")||url.pathname.startsWith("/api/")||url.pathname==="/acompanhar")return;
 event.respondWith(fetch(event.request).catch(()=>new Response('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Da Família · Sem conexão</title><body style="background:#111;color:#fff;font:16px system-ui;padding:32px"><h1>Sem conexão</h1><p>Conecte-se à internet para consultar o cardápio e acompanhar seus pedidos. Nenhum pedido foi enviado.</p><a href="/" style="color:#ffca28">Tentar novamente</a></body></html>',{status:503,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}})));
});
/* Customer-only order channel; registration requires explicit order-specific consent. */
self.addEventListener("push",event=>{
 let data;try{data=event.data?.json();}catch{return;}
 if(data?.channel!=="dfl.customer.order"||!["ready","accepted","completed","dispatched"].includes(data.status))return;
 const title="Da Família Lanches",body=data.status==="ready"?"Seu pedido está pronto. Abra o aplicativo para acompanhar.":data.status==="dispatched"?"Seu pedido saiu para entrega.":data.status==="accepted"?"Seu pedido foi aceito.":"Seu pedido foi concluído.";
 event.waitUntil(self.registration.showNotification(title,{body,icon:"/icon-192x192.png",tag:typeof data.tag==="string"&&/^[a-f0-9]{32}$/.test(data.tag)?"dfl-customer-"+data.tag:"dfl-customer-order",data:{url:"/?pedidos=1"}}));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();event.waitUntil((async()=>{const list=await self.clients.matchAll({type:"window",includeUncontrolled:true});const client=list.find(c=>new URL(c.url).origin===self.location.origin&&!new URL(c.url).pathname.startsWith("/admin"));if(client){await client.navigate("/?pedidos=1").catch(()=>{});await client.focus();return;}await self.clients.openWindow("/?pedidos=1");})());
});
