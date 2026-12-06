'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function load(p,imports={}){const code=ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,m={exports:{}};new Function('require','module','exports',code)(k=>Object.hasOwn(imports,k)?imports[k]:require(k),m,m.exports);return m.exports;}
const p=load('src/lib/customerPush/policy.ts'),crypto=require('node:crypto');
const k=crypto.createECDH('prime256v1');k.generateKeys();const pub=k.getPublicKey().toString('base64url'),priv=k.getPrivateKey().toString('base64url'),auth=Buffer.alloc(16,3).toString('base64url');
const sub={endpoint:'https://fcm.googleapis.com/fcm/send/example',keys:{p256dh:pub,auth}};
assert.deepEqual(p.parseSubscription(sub),sub);
for(const endpoint of ['http://fcm.googleapis.com/fcm/send/x','https://fcm.googleapis.com.evil.invalid/fcm/send/x','https://evil.invalid/','https://fcm.googleapis.com:444/fcm/send/x','https://user@fcm.googleapis.com/fcm/send/x','https://127.0.0.1/'])assert.equal(p.parseSubscription({...sub,endpoint}),null,endpoint);
assert.equal(p.parseSubscription({...sub,keys:{...sub.keys,auth:'abc'}}),null);
const env={VERCEL_ENV:'production',DFL_CUSTOMER_PUSH_ENABLED:'true',DFL_CUSTOMER_PUSH_PUBLIC_KEY:pub,DFL_CUSTOMER_PUSH_PRIVATE_KEY:priv};
assert.ok(p.pushConfig(env));assert.equal(p.pushConfig({...env,VERCEL_ENV:'preview'}),null);assert.equal(p.pushConfig({...env,DFL_CUSTOMER_PUSH_ENABLED:'false'}),null);
const order={userId:'buyer',tipoEntrega:'pickup',status:'Em Produção'};
assert.equal(p.orderPushState(order,'buyer'),'waiting');assert.equal(p.orderPushState({...order,status:'Pronto'},'buyer'),'ready');assert.equal(p.orderPushState(order,'other'),'invalid');assert.equal(p.orderPushState({...order,tipoEntrega:'delivery'},'buyer'),'invalid');assert.equal(p.orderPushState({...order,status:'Finalizado'},'buyer'),'terminal');
assert.ok(!p.validOrderId('../secret'));assert.ok(p.validOrderId('order_123'));
const ui=fs.readFileSync('src/components/home/CustomerPushPreference.tsx','utf8');assert.match(ui,/Notification\.requestPermission\(\)/);assert.match(ui,/onClick=\{\(\)=>void change\(\)\}/);assert.match(ui,/customer-sw\.js/);
console.log('CUSTOMER_PUSH_POLICY_PASS: exact provider host, key lengths, production gate, ownership, pickup only, explicit permission.');
