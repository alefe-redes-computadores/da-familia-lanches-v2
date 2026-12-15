/** Session-local continuity, never an order authority. No raw address, phone or cart is stored. */
type Entry={scope:string;key:string;cart:string};
const STORAGE="dfl:checkout-attempt-fence:v1";
let memory:Entry[]=[];
const valid=(x:unknown):x is Entry=>Boolean(x&&typeof x==="object"&&typeof (x as Entry).scope==="string"&&/^[A-Za-z0-9_-]{16,80}$/.test((x as Entry).key)&&/^[a-f0-9]{64}$/.test((x as Entry).cart));
function read():Entry[]{try{const raw=sessionStorage.getItem(STORAGE);if(raw){const x:unknown=JSON.parse(raw);if(Array.isArray(x))return [...new Map([...memory,...x.filter(valid)].map(e=>[e.scope,e])).values()]}}catch{}return memory}
function persist(rows:Entry[]){memory=rows;try{sessionStorage.setItem(STORAGE,JSON.stringify(rows))}catch{}}
export async function checkoutCartDigest(cart:string){const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(cart));return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("")}
export function reserveCheckoutFence(scope:string,key:string,cart:string):"reserved"|"other_scope"|"original_cart"{
 const rows=read(),own=rows.find(e=>e.scope===scope);
 if(own&&(own.key!==key||own.cart!==cart))return "original_cart";
 if(rows.some(e=>e.scope!==scope&&e.cart===cart))return "other_scope";
 persist([...rows.filter(e=>e.scope!==scope),{scope,key,cart}]);return "reserved";
}
export function releaseCheckoutFence(scope:string,key:string){persist(read().filter(e=>e.scope!==scope||e.key!==key))}
export function existingCheckoutFence(scope:string){return read().find(e=>e.scope===scope)??null}
export function createCheckoutAttemptKey(){if(typeof crypto.randomUUID==="function")return crypto.randomUUID();return Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,"0")).join("")}
