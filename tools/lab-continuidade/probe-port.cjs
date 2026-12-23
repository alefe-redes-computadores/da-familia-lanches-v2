const {chromium,devices}=require('playwright');
const API='AIzaSyATQBcbYuzKpKlSwNlbpRiAM1XyHqhGeak';
async function open(port,width=412,h=860){
const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+API,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:process.env.DFL_LAB_ADMIN_EMAIL,password:'teste-local-123',returnSecureToken:true})}).then(r=>r.json());
const b=await chromium.launch();const c=await b.newContext(width<900?{...devices['Pixel 7'],viewport:{width,height:h},deviceScaleFactor:1}:{viewport:{width,height:h}});const p=await c.newPage();
p.on('pageerror',e=>console.log('PAGEERR',e.message.slice(0,200)));
await p.goto(`http://localhost:${port}/admin`,{waitUntil:'load'});
await p.evaluate(async({r,API})=>{localStorage.setItem('dfl-admin-alert-setup-dismissed-v1','1');await new Promise((res,rej)=>{const q=indexedDB.open('firebaseLocalStorageDb',1);q.onupgradeneeded=()=>q.result.createObjectStore('firebaseLocalStorage',{keyPath:'fbase_key'});q.onsuccess=()=>{const t=q.result.transaction('firebaseLocalStorage','readwrite');t.objectStore('firebaseLocalStorage').put({fbase_key:`firebase:authUser:${API}:[DEFAULT]`,value:{uid:r.localId,email:r.email,emailVerified:true,isAnonymous:false,providerData:[],apiKey:API,appName:'[DEFAULT]',authDomain:'da-familia-lanches.firebaseapp.com',stsTokenManager:{refreshToken:r.refreshToken,accessToken:r.idToken,expirationTime:Date.now()+3500*1000},createdAt:String(Date.now()),lastLoginAt:String(Date.now())}});t.oncomplete=res;t.onerror=rej}})},{r,API});
await p.reload({waitUntil:'load'});await p.waitForTimeout(4500);return {b,p};}
module.exports=open;
