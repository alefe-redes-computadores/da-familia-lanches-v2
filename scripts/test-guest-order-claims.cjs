"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript"),crypto=require("node:crypto");
function load(path,imports={}){const m={exports:{}};new Function("module","exports","require",ts.transpileModule(fs.readFileSync(path,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>{if(!(id in imports))throw Error(id);return imports[id]});return m.exports}
const compat=load("src/lib/orderCompat.ts"),pix=load("src/lib/integration/pixCustomerPolicy.ts"),reader=load("src/lib/server/readBoundedJson.ts"),moment=load("src/lib/pixMoment.ts"),policy=load("src/lib/integration/server/guestOrderClaimPolicy.ts",{"server-only":{},"node:crypto":crypto,"@/lib/orderCompat":compat,"@/lib/integration/pixCustomerPolicy":pix,"@/lib/pixMoment":moment});
const orders=new Map(),claims=new Map();let reads=0,writes=0,fail=false;
const snap=(collection,id)=>({id,exists:(collection==="Pedidos"?orders:claims).has(id),data:()=> (collection==="Pedidos"?orders:claims).get(id)});
const sha=s=>crypto.createHash("sha256").update(s).digest("hex");
function fixture(i){const key="synthetic-private-"+String(i).padStart(4,"0"),actor="guest_"+sha(key).slice(0,24),id="site_"+sha(actor+":"+key).slice(0,40);orders.set(id,{userId:actor,clientRequestId:key,sourceSystem:"dfl_site",customerMode:"guest",checkoutChannel:"site",status:"Pendente",total:30,data:1700000000000,tipoEntrega:"pickup",metodoPagamento:"pix",isPaid:true,itens:[{name:"Combo sintético",quantity:2,observation:"PRIVATE_NOTE"}],userPhone:"PRIVATE_PHONE",endereco:"PRIVATE_ADDRESS",cancelInternalNote:"PRIVATE_INTERNAL",deliveryMotoboyName:"PRIVATE_ROUTE"});return {id,key,actor}}
const query=(uid,cursor=null,size=100)=>({orderBy(){return this},startAfter(next){return query(uid,next,size)},limit(n){return query(uid,cursor,n)},get:async()=>({docs:[...claims].filter(([id,value])=>value.uid===uid&&(!cursor||id>cursor)).map(([id])=>id).sort().slice(0,size).map(id=>snap("claims",id))})});
const db={collection:name=>({doc:id=>({name,id}),where:(field,op,uid)=>{assert.equal(field,"uid");assert.equal(op,"==");return query(uid)}}),getAll:async(...refs)=>refs.map(r=>snap(r.name,r.id)),runTransaction:async work=>{const staged=[];const result=await work({get:async r=>{reads++;return snap(r.name,r.id)},create:(ref,value)=>staged.push([ref,value])});if(fail)throw Error("synthetic failure");for(const [ref,value] of staged){assert.notEqual(ref.name,"Pedidos");assert.equal(claims.has(ref.id),false);claims.set(ref.id,value);writes++;}return result}};
const route=load("src/app/api/customer/guest-order-claims/route.ts",{"next/server":{NextResponse:{json:(body,options)=>({body,status:options.status,headers:options.headers})}},"firebase-admin/firestore":{FieldPath:{documentId:()=> "__name__"},FieldValue:{serverTimestamp:()=>1}},"@/lib/integration/server/adminAuth":{adminAuth:{verifyIdToken:async token=>{if(!["alice","bob"].includes(token))throw Error("invalid");return {uid:token}}}},"@/lib/integration/server/admin":{adminDb:db},"@/lib/server/readBoundedJson":reader,"@/lib/integration/server/guestOrderClaimPolicy":policy});
const post=(fixture,user="alice",override={})=>route.POST(new Request("https://fixture.invalid",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+user},body:JSON.stringify({orderId:fixture.id,trackingKey:fixture.key,confirmOwnOrder:true,...override})}));
const get=(user,cursor)=>route.GET({headers:new Headers({Authorization:"Bearer "+user}),nextUrl:new URL("https://fixture.invalid"+(cursor?"?cursor="+cursor:""))});
(async()=>{
 const a=fixture(0);const original=JSON.stringify(orders.get(a.id));
 assert.equal((await post(a,"bad")).status,401);assert.equal((await post(a,"alice",{confirmOwnOrder:false})).status,404);assert.equal((await post(a,"alice",{trackingKey:"other-private-key-1234"})).status,404);assert.equal(reads,0);
 const first=await post(a);assert.equal(first.status,200);assert.equal(first.body.order.id,a.id);assert.equal(first.body.order.pixConfirmed,true);assert.equal(writes,1);
 assert.doesNotMatch(JSON.stringify(first),/PRIVATE_|synthetic-private|guestActorId|clientRequestId/);assert.doesNotMatch(JSON.stringify(claims.get(a.id)),/synthetic-private/);
 assert.equal((await post(a)).body.alreadyLinked,true);assert.equal(writes,1);
 assert.equal((await post(a,"bob")).status,404);assert.equal(writes,1);assert.equal((await get("bob")).body.items.length,0);
 assert.equal(JSON.stringify(orders.get(a.id)),original);
 const b=fixture(1);fail=true;assert.equal((await post(b)).status,503);assert.equal(claims.has(b.id),false);fail=false;
 const other=fixture(2);assert.equal((await post(other,"bob")).status,200);
 for(let i=3;i<18;i++)assert.equal((await post(fixture(i))).status,200);
 const page=await get("alice");assert.equal(page.body.items.length,12);assert.ok(page.body.nextCursor);
 const more=await get("alice",page.body.nextCursor);assert.equal(more.body.items.length,4);assert.equal(more.body.nextCursor,null);
 assert.equal(new Set([...page.body.items,...more.body.items].map(x=>x.id)).size,16);assert.ok([...page.body.items,...more.body.items].every(x=>x.id!==other.id));
 orders.delete(a.id);const pages=[await get("alice"),await get("alice",page.body.nextCursor)];assert.equal(pages.reduce((n,r)=>n+r.body.unavailableCount,0),1);
 assert.equal((await get("bad")).status,401);
 assert.match(fs.readFileSync("src/components/ui/OrdersModal.tsx","utf8"),/<LinkedGuestOrders key=\{currentUser.uid\}/);
 console.log("GUEST_ORDER_CLAIMS_PASS: explicit private capability, account ownership, transaction replay, pagination and minimized projection; zero production writes");
})().catch(e=>{console.error(e);process.exitCode=1});