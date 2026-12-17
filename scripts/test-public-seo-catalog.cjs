'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function load(path,imports){const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,m={exports:{}};new Function('require','module','exports',code)(k=>{assert.ok(Object.hasOwn(imports,k),k);return imports[k];},m,m.exports);return m.exports;}
const row=(id,data)=>({id,data:()=>data});
const data={products:[{id:'good',data:{name:'Good',category:'active',disponivel:true}},{id:'paused',data:{name:'Paused',category:'active',disponivel:false}},{id:'hidden',data:{name:'Hidden',category:'inactive',disponivel:true}}],addons:[],categories:[{id:'active',data:{active:true}},{id:'inactive',data:{active:false}}]};
let snapshot={...data,generatedAt:new Date().toISOString()},reads=0,scans=0,writes=0,fail=false;
const db={collection(name){return name==='public_materialized'?{doc(id){assert.equal(id,'catalog_v1');return{get:async()=>{reads++;await Promise.resolve();if(fail)throw Error('synthetic');return{exists:!!snapshot,data:()=>snapshot};},set:async(payload,opts)=>{writes++;assert.equal(opts.merge,false);snapshot=payload;}}}}:{get:async()=>{scans++;if(fail)throw Error('synthetic');const docs=data[name].map(r=>row(r.id,r.data));return {docs,size:docs.length};}};}};
const cat={CATALOG_ADDONS_COLLECTION:'addons',CATALOG_PRODUCTS_COLLECTION:'products',mergeProducts:rows=>rows,normalizeRemoteProductRecord:(id,d)=>({id,...d})};
const cats={CATALOG_CATEGORIES_COLLECTION:'categories',mergeCategories:rows=>rows,normalizeRemoteCategoryRecord:(id,d)=>({id,...d})};
let forceCache=null,cachedCalls=0;
const mod=load('src/lib/integration/server/publicCatalogSnapshot.ts',{'server-only':{},'next/cache':{unstable_cache:(fn,keys,opts)=>{cachedCalls++;assert.deepEqual(keys,['public-catalog-v3-budget']);assert.equal(opts.revalidate,900);assert.deepEqual(opts.tags,['public-catalog']);return()=>forceCache?Promise.resolve(forceCache):fn();}},'@/lib/integration/server/admin':{adminDb:db},'@/lib/catalog':cat,'@/lib/catalogCategories':cats,'@/lib/server/observability':{errorCode:()=>'',finishRouteTrace:()=>{},startRouteTrace:()=>({id:'fixture'})}});
const seo=load('src/lib/integration/server/publicSeoCatalog.ts',{'server-only':{},'./publicCatalogSnapshot':mod,'@/data/products':{products:[{id:'fallback',disponivel:true},{id:'hidden-fallback',disponivel:false}]},'@/lib/catalog':cat,'@/lib/catalogCategories':cats});
(async()=>{
 assert.equal(cachedCalls,1);
 const fresh=await Promise.all([mod.getPublicCatalogSnapshot(),seo.publicSeoCatalog()]);assert.equal(reads,1);assert.equal(scans,0);assert.equal(fresh[1].verified,true);assert.deepEqual(fresh[1].products.map(p=>p.id),['good']);
 snapshot={...data,generatedAt:new Date(Date.now()-3600001).toISOString()};
 const rebuilt=await Promise.all([mod.getPublicCatalogSnapshot(),seo.publicSeoCatalog(),seo.publicSeoCatalog()]);
 assert.equal(reads,2);assert.equal(scans,3);assert.equal(writes,1);assert.equal(rebuilt[1].verified,true);assert.deepEqual(rebuilt[2].products.map(p=>p.id),['good']);
 forceCache={...data,generatedAt:new Date(Date.now()-3600001).toISOString()};assert.equal((await seo.publicSeoCatalog()).verified,true,'cache servido com snapshot de 1h+ ainda é aceito pelo SEO');assert.equal(scans,3);
 forceCache={...data,generatedAt:new Date(Date.now()-7200001).toISOString()};assert.equal((await seo.publicSeoCatalog()).verified,false);assert.equal(scans,3);
 forceCache={...data,generatedAt:new Date(Date.now()+600000).toISOString()};assert.equal((await seo.publicSeoCatalog()).verified,false);
 forceCache=null;fail=true;const unavailable=await seo.publicSeoCatalog();assert.equal(unavailable.verified,false);assert.deepEqual(unavailable.products.map(p=>p.id),['fallback']);
 fail=false;assert.equal((await seo.publicSeoCatalog()).verified,true);
 console.log('PUBLIC_SEO_CATALOG_PASS: shared cache, one materialized hit, one concurrent stale rebuild, no stale authority, fallback and recovery');
})().catch(e=>{console.error(e);process.exitCode=1});
