const {chromium,devices}=require('playwright');
const API='AIzaSyATQBcbYuzKpKlSwNlbpRiAM1XyHqhGeak';
(async()=>{
const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+API,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'alefejohsefe@gmail.com',password:'teste-local-123',returnSecureToken:true})}).then(r=>r.json());
const b=await chromium.launch();const c=await b.newContext({...devices['Pixel 7']});const p=await c.newPage();
await p.goto('http://localhost:3111/admin',{waitUntil:'load'});
await p.evaluate(async({r,API})=>{await new Promise((res,rej)=>{const q=indexedDB.open('firebaseLocalStorageDb',1);q.onupgradeneeded=()=>q.result.createObjectStore('firebaseLocalStorage',{keyPath:'fbase_key'});q.onsuccess=()=>{const t=q.result.transaction('firebaseLocalStorage','readwrite');t.objectStore('firebaseLocalStorage').put({fbase_key:`firebase:authUser:${API}:[DEFAULT]`,value:{uid:r.localId,email:r.email,emailVerified:true,isAnonymous:false,providerData:[],apiKey:API,appName:'[DEFAULT]',authDomain:'da-familia-lanches.firebaseapp.com',stsTokenManager:{refreshToken:r.refreshToken,accessToken:r.idToken,expirationTime:Date.now()+3500*1000},createdAt:String(Date.now()),lastLoginAt:String(Date.now())}});t.oncomplete=res;t.onerror=rej}})},{r,API});
await p.reload({waitUntil:'load'});await p.waitForTimeout(6000);
await p.screenshot({path:process.argv[2]||'adm-1.png'});
console.log(await p.evaluate(()=>document.body.innerText.slice(0,300)));
await b.close()})();
