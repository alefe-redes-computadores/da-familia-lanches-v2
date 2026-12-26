/** Session-local continuity, never an order authority. No raw address, phone or cart is stored. */
type Entry={scope:string;key:string;cart:string};
const STORAGE="dfl:checkout-attempt-fence:v1";
let memory:Entry[]=[];
const valid=(x:unknown):x is Entry=>Boolean(x&&typeof x==="object"&&typeof (x as Entry).scope==="string"&&/^[A-Za-z0-9_-]{16,80}$/.test((x as Entry).key)&&/^[a-f0-9]{64}$/.test((x as Entry).cart));
function read():Entry[]{try{const raw=sessionStorage.getItem(STORAGE);if(raw){const x:unknown=JSON.parse(raw);if(Array.isArray(x))return [...new Map([...memory,...x.filter(valid)].map(e=>[e.scope+":"+e.key,e])).values()]}}catch{}return memory}
function persist(rows:Entry[]){memory=rows;try{sessionStorage.setItem(STORAGE,JSON.stringify(rows))}catch{}}
export async function checkoutCartDigest(cart:string){const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(cart));return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("")}
export function listCheckoutFences(scope:string){return read().filter(e=>e.scope===scope)}
/** A manual parallel channel has no shared idempotency key. Fail closed while this session has any unresolved fence. */
export function hasUnresolvedCheckoutFence(){return read().length>0}
export function readLegacyCheckoutAttempt(scope:string):string|null{
 try{const key=sessionStorage.getItem(scope);return key&&/^[A-Za-z0-9_-]{16,80}$/.test(key)?key:null}catch{return null}
}
export function reserveCheckoutFence(scope:string,key:string,cart:string,independent=false):"reserved"|"other_scope"|"original_cart"{
 const rows=read(),own=rows.filter(e=>e.scope===scope),sameKey=own.find(e=>e.key===key),sameCart=own.find(e=>e.cart===cart);
 if(sameKey&&sameKey.cart!==cart||sameCart&&sameCart.key!==key)return "original_cart";
 if(rows.some(e=>e.scope!==scope&&e.cart===cart))return "other_scope";
 if(sameKey)return "reserved";
 if(own.length&&!independent)return "original_cart";
 persist([...rows,{scope,key,cart}]);return "reserved";
}
export function releaseCheckoutFence(scope:string,key:string){persist(read().filter(e=>e.scope!==scope||e.key!==key))}
export function existingCheckoutFence(scope:string){return listCheckoutFences(scope).at(-1)??null}
export function createCheckoutAttemptKey(){if(typeof crypto.randomUUID==="function")return crypto.randomUUID();return Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,"0")).join("")}

/** Consume only the cart actually tied to a recovered confirmed order.
 * The digest, scope, fence and live snapshot are rechecked after the await.
 * Legacy attempts without a matching digest never clear the current cart.
 */
export async function clearRecoveredCheckoutCart(scope:string,key:string,
 readCart:()=>string|null,scopeMatches:()=>boolean,clearCart:()=>void):Promise<boolean>{
 if(!scopeMatches())return false;
 const before=readCart();
 if(before===null)return false;
 const fence=listCheckoutFences(scope).find(entry=>entry.key===key);
 if(!fence)return false;
 const digest=await checkoutCartDigest(before);
 if(digest!==fence.cart||!scopeMatches()||readCart()!==before||
    !listCheckoutFences(scope).some(entry=>entry.key===key&&entry.cart===digest))return false;
 clearCart();
 return true;
}
