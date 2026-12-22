import assert from 'node:assert/strict';
import {test} from 'node:test';
import {checkoutCartDigest,reserveCheckoutFence,releaseCheckoutFence,clearRecoveredCheckoutCart} from '../src/lib/checkoutAttemptFence.ts';
let store=new Map();globalThis.sessionStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v))};
test('confirmed receipt clears only its own unchanged cart',async()=>{
 const scope='fixture:user',key='fixture-confirmed-0001',original='[{"id":"synthetic","quantity":1}]';
 const digest=await checkoutCartDigest(original);assert.equal(reserveCheckoutFence(scope,key,digest),'reserved');
 let current=original,active=true,cleared=0;
 const consume=(s=scope,k=key)=>clearRecoveredCheckoutCart(s,k,()=>current,()=>active,()=>{cleared++;current='[]'});
 assert.equal(await consume('fixture:other'),false);
 assert.equal(await consume(scope,'unknown-key-00000000'),false);
 current='changed';assert.equal(await consume(),false);
 current=original;active=false;assert.equal(await consume(),false);active=true;
 const inFlight=consume();current='changed while hashing';assert.equal(await inFlight,false);
 assert.equal(cleared,0);
 current=original;assert.equal(await consume(),true);assert.equal(cleared,1);
 releaseCheckoutFence(scope,key);current=original;assert.equal(await consume(),false);
});
