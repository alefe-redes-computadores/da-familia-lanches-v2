'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function load(path,imports){
 const c=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,m={exports:{}};
 new Function('require','module','exports',c)(k=>Object.hasOwn(imports,k)?imports[k]:{},m,m.exports);return m.exports;
}
const response=(kind,url)=>({kind,url,headers:new Headers()});
const {middleware}=load('middleware.ts',{'next/server':{NextResponse:{next:()=>response('next'),rewrite:u=>response('rewrite',u)}}});
const request=(host,pathname)=>({headers:new Headers({host}),nextUrl:{pathname,clone:()=>({pathname})}});
for(const [host,path,kind,target] of [
 ['admin.dafamilialanches.com.br','/','rewrite','/admin'],
 ['admin.dafamilialanches.com.br','/catalogo','rewrite','/admin/catalogo'],
 ['admin.dafamilialanches.com.br','/admin','next'],
 ['dafamilialanches.com.br','/admin','next'],
 ['dafamilialanches.vercel.app','/admin/orders','next'],
 ['dafamilialanches.com.br','/','next'],
 ['dafamilialanches.com.br','/lanches/bitela','next'],
 ['dafamilialanches.com.br','/admin-public','next']
]){
 const r=middleware(request(host,path));assert.equal(r.kind,kind);if(target)assert.equal(r.url.pathname,target);
 const blocked=host==='admin.dafamilialanches.com.br'||path==='/admin'||path.startsWith('/admin/');
 assert.equal(r.headers.get('X-Robots-Tag'),blocked?'noindex, nofollow, noarchive':null);
}
const tracking=middleware(request('dafamilialanches.com.br','/acompanhar'));
assert.equal(tracking.headers.get('Cache-Control'),'no-store');assert.equal(tracking.headers.get('Referrer-Policy'),'no-referrer');
assert.match(tracking.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);
const {metadata}=load('src/app/admin/layout.tsx',{'@/lib/appIdentity':load('src/lib/appIdentity.ts',{})});
assert.equal(metadata.robots.index,false);assert.equal(metadata.robots.follow,false);assert.equal(metadata.robots.googleBot.index,false);
assert.equal(metadata.alternates.canonical,null);assert.equal(metadata.openGraph,null);assert.equal(metadata.twitter,null);
console.log('ADMIN_INDEX_ISOLATION_PASS: admin host and paths, public commerce preserved, tracking privacy preserved');
