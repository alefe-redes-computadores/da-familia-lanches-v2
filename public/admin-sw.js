importScripts("https://www.gstatic.com/firebasejs/12.7.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/12.7.0/firebase-messaging-compat.js");

// Homologação nunca usa o Firebase de produção: a configuração de teste vem do registro; sem ela, sem avisos.
const HML_HOST = /^dfl-site-tracking-[a-z0-9-]+\.vercel\.app$/.test(self.location.hostname);
const query = new URL(self.location.href).searchParams;
const hmlConfig = {apiKey:query.get("apiKey"),authDomain:query.get("authDomain"),projectId:query.get("projectId"),messagingSenderId:query.get("messagingSenderId"),appId:query.get("appId")};
const firebaseConfig = !HML_HOST ? {
  apiKey:"AIzaSyATQBcbYuzKpKlSwNlbpRiAM1XyHqhGeak",
  authDomain:"da-familia-lanches.firebaseapp.com",
  projectId:"da-familia-lanches",
  storageBucket:"da-familia-lanches.appspot.com",
  messagingSenderId:"106857147317",
  appId:"1:106857147317:web:769c98aed26bb8fc9e87fc",
} : hmlConfig.projectId === "dfl-finance" && Object.values(hmlConfig).every(Boolean) ? hmlConfig : null;
if (firebaseConfig) firebase.initializeApp(firebaseConfig);
const messaging = firebaseConfig ? firebase.messaging() : null;
const CACHE = "dfl-admin-v34";
const SHELL = ["/admin", "/admin-manifest.webmanifest", "/admin-icon-192x192.png", "/admin-icon-512x512.png", "/admin-notification-badge.png", "/command-notification-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => Promise.allSettled(SHELL.map((url) => cache.add(url)))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("dfl-admin-") && key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  const request=event.request; if(request.method!=="GET") return;
  const url=new URL(request.url); if(url.origin!==self.location.origin || url.pathname.startsWith("/api/")) return;
  if(request.mode==="navigate"){
    event.respondWith(fetch(request).then((response)=>{if(response.ok && response.type!=="opaque") {const copy=response.clone();void caches.open(CACHE).then((cache)=>cache.put(request,copy)).catch(()=>undefined);}return response;}).catch(async()=> (await caches.match(request)) || (await caches.match("/admin")))); return;
  }
  if(url.pathname.startsWith("/_next/static/") || /admin-(icon|apple|notification)/.test(url.pathname)){
    event.respondWith(caches.match(request).then((cached)=>cached || fetch(request).then((response)=>{if(response.ok && response.type!=="opaque") {const copy=response.clone();void caches.open(CACHE).then((cache)=>cache.put(request,copy)).catch(()=>undefined);}return response;})));
  }
});

async function hasVisibleAdminClient(){
  const clients=await self.clients.matchAll({type:"window",includeUncontrolled:true});
  return clients.some((client)=>client.visibilityState==="visible");
}
async function showAdminNotification(payload){
  const data=payload||{}; if(!data.forceVisible && await hasVisibleAdminClient()) return;
  await self.registration.showNotification(data.title||"DFL COMMAND",{
    body:data.body||"Há uma atualização na operação.",
    tag:data.tag||data.orderId||"dfl-admin-operation",
    renotify:true,
    requireInteraction:Boolean(data.requireInteraction),
    icon:"/command-notification-192.png?v=r06",
    badge:"/admin-notification-badge.png?v=30",
    vibrate:[180,90,180],
    data:{url:data.url||"/admin",orderId:data.orderId||null,type:data.type||"admin.operation"},
  });
}
if (messaging) messaging.onBackgroundMessage((payload)=>showAdminNotification(payload?.data||{}));
self.addEventListener("message",(event)=>{
  if(event.data?.type==="DFL_ADMIN_ACK_ORDER"){
    const id=String(event.data.orderId||"");
    if(!id||id.length>160)return;
    event.waitUntil(self.registration.getNotifications({tag:`new-order-${id}`})
      .then(notifications=>notifications.forEach(notification=>notification.close())));
    return;
  }
  if(event.data?.type!=="DFL_ADMIN_NOTIFY")return;
  event.waitUntil(showAdminNotification(event.data.payload||{}));
});
function safeAdminTarget(value){
  try{
    const url=new URL(value||"/admin",self.location.origin);
    if(url.origin!==self.location.origin)return new URL("/admin",self.location.origin).href;
    if(url.pathname!=="/admin"&&!url.pathname.startsWith("/admin/"))return new URL("/admin",self.location.origin).href;
    return url.href;
  }catch{
    return new URL("/admin",self.location.origin).href;
  }
}

self.addEventListener("notificationclick",(event)=>{
  event.notification.close();
  const target=safeAdminTarget(event.notification.data?.url);

  event.waitUntil(
    self.clients.matchAll({type:"window",includeUncontrolled:true}).then(async(clients)=>{
      for(const client of clients){
        if("focus" in client){
          try{
            await client.navigate(target);
          }catch{
            // foco continua útil mesmo se a navegação falhar
          }
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
