'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function load(path,imports){const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,m={exports:{}};new Function('require','module','exports',code)(k=>{assert.ok(Object.hasOwn(imports,k),k);return imports[k];},m,m.exports);return m.exports;}
const row=(id,data)=>({id,data:()=>data});
const data={products:[{id:'good',data:{name:'Good',category:'active',disponivel:true,price:11}},{id:'paused',data:{name:'Paused',category:'active',disponivel:false}},{id:'hidden',data:{name:'Hidden',category:'inactive',disponivel:true}}],addons:[],categories:[{id:'active',data:{active:true}},{id:'inactive',data:{active:false}}]};
let snapshot={...structuredClone(data),generatedAt:new Date().toISOString()},reads=0,scans=0,writes=0,fail=false,serialized=Promise.resolve();
const materialized={get:async()=>{reads++;if(fail)throw Error('synthetic');return{exists:!!snapshot,data:()=>snapshot};}};
const db={collection(name){return name==='public_materialized'?{doc(id){assert.equal(id,'catalog_v1');return materialized;}}:{get:async()=>{scans++;if(fail)throw Error('synthetic');const docs=data[name].map(r=>row(r.id,r.data));return {docs,size:docs.length};}};},runTransaction(fn){const next=serialized.then(()=>fn({get:ref=>ref.get(),set:(ref,payload,opts)=>{assert.equal(ref,materialized);assert.equal(opts.merge,false);writes++;snapshot=structuredClone(payload);}}));serialized=next.catch(()=>{});return next;}};
const cat={CATALOG_ADDONS_COLLECTION:'addons',CATALOG_PRODUCTS_COLLECTION:'products',publishedProducts:rows=>rows.map(r=>({id:r.id,...r.data}))};
const cats={CATALOG_CATEGORIES_COLLECTION:'categories',mergeCategories:rows=>rows,normalizeRemoteCategoryRecord:(id,d)=>({id,...d})};
const mod=load('src/lib/integration/server/publicCatalogSnapshot.ts',{'server-only':{},'@/lib/integration/server/admin':{adminDb:db},'@/lib/catalog':cat,'@/lib/catalogCategories':cats,'@/lib/hmlSeed/bootstrap':{ensureHmlCatalog:async()=>{},correctHmlCatalog:async()=>false},'@/lib/server/observability':{errorCode:()=>'',finishRouteTrace:()=>{},startRouteTrace:()=>({id:'fixture'})}});
const seo=load('src/lib/integration/server/publicSeoCatalog.ts',{'server-only':{},react:{cache:fn=>fn},'./publicCatalogSnapshot':mod,'@/data/products':{products:[{id:'fallback',disponivel:true},{id:'hidden-fallback',disponivel:false}]},'@/lib/catalog':cat,'@/lib/catalogCategories':cats});
(async()=>{
 const fresh=await seo.publicSeoCatalog();assert.equal(reads,1);assert.equal(scans,0);assert.equal(fresh.verified,true);assert.deepEqual(fresh.products.map(p=>p.id),['good']);assert.equal(fresh.products[0].price,11);
 // Simulate atomic catalog mutation + deletion of the materialization.
 data.products[0].data.price=12;snapshot=null;
 const rebuilt=await Promise.all([mod.getPublicCatalogSnapshot(),seo.publicSeoCatalog(),seo.publicSeoCatalog()]);
 assert.equal(scans,3,'parallel misses serialize to one materialized rebuild');assert.equal(writes,1);
 assert.equal(rebuilt[1].products[0].price,12);assert.equal(rebuilt[2].products[0].price,12);
 snapshot={...snapshot,generatedAt:new Date(Date.now()-3600001).toISOString()};await mod.getPublicCatalogSnapshot();assert.equal(writes,2);
 assert(!mod.isFreshCatalogSnapshot({...snapshot,generatedAt:new Date(Date.now()+600000).toISOString()}));
 fail=true;const unavailable=await seo.publicSeoCatalog();assert.equal(unavailable.verified,false);assert.deepEqual(unavailable.products.map(p=>p.id),['fallback']);
 fail=false;assert.equal((await seo.publicSeoCatalog()).verified,true);
 console.log('PUBLIC_SEO_CATALOG_PASS: current materialized authority, no prior price after mutation, transactional single rebuild, fallback unverified and recovery');
})().catch(e=>{console.error(e);process.exitCode=1});
