/** Histórico do Admin: servidor lê o estado real, desfaz só se nada mudou depois, e só o administrador grava. */
const fs=require('fs'),ts=require('typescript'),assert=require('assert');
const compile=(file,requires)=>{const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,(id)=>requires[id]);return m.exports;};
const lib=compile('src/lib/changeHistory.ts',{});
assert.equal(lib.canonical({b:1,a:[2,{d:1,c:2}]}),lib.canonical({a:[2,{c:2,d:1}],b:1}));
assert.equal(lib.isRestorable({a:[1,'x',null,{b:true}]}),true);
assert.equal(lib.isRestorable({a:new Date()}),false);
assert.deepEqual(lib.historySnapshot({a:1,updatedAt:new Date()}),{a:1});
assert.deepEqual(lib.changedFields({everyOrders:5,title:'a'},{everyOrders:6,title:'a'}),['pedidos por benefício']);
assert.deepEqual(lib.describeChanges({everyOrders:5,active:true},{everyOrders:7,active:false}),[{label:'pedidos por benefício',from:'5',to:'7'},{label:'campanha ligada/pausada',from:'ligada',to:'pausada'}]);
assert.deepEqual(lib.describeChanges(null,{a:1}),[],'sem registro anterior não inventa antes');
assert.deepEqual(lib.describeChanges({testAllowedEmails:['a@x.invalid']},{testAllowedEmails:[]}),[{label:'e-mails de teste',from:null,to:null}],'e-mails não são exibidos');
const store=new Map();let auto=0;
const snap=(p)=>({id:p.split('/').pop(),exists:store.has(p),data:()=>store.has(p)?structuredClone(store.get(p)):undefined});
const doc=(p)=>({path:p,get:async()=>snap(p),collection:(n)=>col(`${p}/${n}`)});
const col=(p)=>({doc:(id)=>doc(`${p}/${id??'n'+(++auto)}`),add:async(d)=>store.set(`${p}/n${++auto}`,d),orderBy:()=>({limit:()=>({get:async()=>({docs:[...store.keys()].filter(k=>k.startsWith(p+'/')).reverse().map(snap)})})})});
const adminDb={doc,collection:col,runTransaction:async(fn)=>{const ops=[];const out=await fn({get:async(r)=>snap(r.path),set:(r,d)=>ops.push(()=>store.set(r.path,d)),update:(r,d)=>ops.push(()=>store.set(r.path,{...store.get(r.path),...d}))});ops.forEach(f=>f());return out;}};
let email='dono@x.invalid';
const route=compile('src/app/api/admin/history/route.ts',{
  'next/server':{NextResponse:{json:(body,o={})=>({status:o.status||200,body})}},
  'firebase-admin/firestore':{FieldValue:{serverTimestamp:()=>'now'}},
  '@/lib/integration/server/adminAuth':{adminAuth:{verifyIdToken:async()=>({email})}},
  '@/lib/integration/server/admin':{adminDb},
  '@/lib/integration/server/adminReader':{isAdminReader:async(c)=>c.email==='dono@x.invalid'||c.email==='teste@x.invalid'},
  '@/lib/adminAuthorization':{isAdminEmail:(e)=>e==='dono@x.invalid'},
  '@/lib/changeHistory':lib,
});
const post=(body)=>route.POST({headers:{get:()=>'Bearer t'},text:async()=>JSON.stringify(body)});
const list=()=>route.GET({headers:{get:()=>'Bearer t'},nextUrl:{searchParams:new URLSearchParams('target=loyalty')}});
const PATH='RecompensasConfig/loyalty';
(async()=>{
  store.set(PATH,{everyOrders:6,active:true,updatedAt:'x'});
  assert.equal((await post({action:'record',target:'loyalty',before:{everyOrders:5,active:true}})).body.recorded,true);
  assert.equal((await post({action:'record',target:'loyalty',before:{everyOrders:6,active:true}})).body.recorded,false,'nada mudou, nada registrado');
  let entry=(await list()).body.entries[0];assert.equal(entry.reversible,true);
  email='teste@x.invalid';
  assert.equal((await list()).status,200,'conta de teste lê');
  assert.equal((await post({action:'revert',target:'loyalty',id:entry.id})).status,401,'conta de teste não desfaz');
  email='dono@x.invalid';
  store.set(PATH,{everyOrders:9,active:true});
  assert.equal((await post({action:'revert',target:'loyalty',id:entry.id})).body.error,'CHANGED_SINCE');
  assert.equal(store.get(PATH).everyOrders,9,'mudança posterior preservada');
  store.set(PATH,{everyOrders:6,active:true});
  assert.equal((await post({action:'revert',target:'loyalty',id:entry.id})).status,200);
  assert.equal(store.get(PATH).everyOrders,5);
  assert.equal((await post({action:'revert',target:'loyalty',id:entry.id})).status,409,'não desfaz duas vezes');
  assert.equal((await post({action:'record',target:'Pedidos/x',before:{}})).status,400,'só configurações listadas');
  for(const rules of ['firestore.rules','firestore.hml.rules'])assert(!fs.readFileSync(rules,'utf8').includes('admin_change_history'),'coleção só pelo servidor');
  console.log('ok histórico de alterações');
})().catch((e)=>{console.error(e);process.exit(1);});
