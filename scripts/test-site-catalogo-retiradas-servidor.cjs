// Servidor do catálogo: lote de retiradas e confirmações tocam só nos campos pertinentes; a restauração não apaga edições posteriores.
const assert=require('assert'),fs=require('fs'),ts=require('typescript'),Module=require('module'),path=require('path');
let tick=0;
class Ts{constructor(){this.n=++tick}isEqual(o){return !!o&&o.n===this.n}}
const DEL={__del:true},NOW={__now:true};
const store=new Map();const clone=v=>v===undefined?v:JSON.parse(JSON.stringify(v,(k,x)=>x instanceof Ts?{__tsn:x.n}:x),(k,x)=>x&&x.__tsn?Object.assign(new Ts(),{n:x.__tsn}):x);
function put(p,data,merge){const cur=store.get(p);const next=merge&&cur?{...cur}:{};for(const [k,v] of Object.entries(data)){if(v===DEL)delete next[k];else if(v===NOW)next[k]=new Ts();else next[k]=clone(v)}store.set(p,next)}
const snap=p=>({id:p.split('/').pop(),exists:store.has(p),data:()=>store.has(p)?clone(store.get(p)):undefined});
class Doc{constructor(p){this.path=p}get id(){return this.path.split("/").pop()}collection(n){return new Coll(this.path+'/'+n)}async get(){return snap(this.path)}async set(d,o){put(this.path,d,o&&o.merge)}async update(d){if(!store.has(this.path))throw new Error("NOT_FOUND");put(this.path,d,true)}async delete(){store.delete(this.path)}}
let auto=0;class Coll{constructor(p){this.path=p}doc(id){return new Doc(this.path+'/'+(id||'auto'+(++auto)))}async get(){const docs=[...store.keys()].filter(k=>k.startsWith(this.path+'/')&&!k.slice(this.path.length+1).includes('/')).map(snap);return {empty:!docs.length,size:docs.length,docs}}}
const writes=[];
const db={collection:n=>new Coll(n),getAll:async(...refs)=>refs.map(r=>snap(r.path)),
 batch:()=>{const ops=[];return {set:(r,d,o)=>ops.push(()=>put(r.path,d,o&&o.merge)),update:(r,d)=>ops.push(()=>put(r.path,d,true)),delete:r=>ops.push(()=>store.delete(r.path)),commit:async()=>ops.forEach(f=>f())}},
 runTransaction:async fn=>{const ops=[];const tx={get:async r=>snap(r.path),set:(r,d,o)=>ops.push(()=>put(r.path,d,o&&o.merge)),update:(r,d)=>ops.push(()=>put(r.path,d,true)),delete:r=>ops.push(()=>store.delete(r.path))};const out=await fn(tx);ops.forEach(f=>f());return out}};
const mocks={
 'next/server':{NextRequest:class{},NextResponse:{json:(body,init)=>({body,status:(init&&init.status)||200})}},
 'next/cache':{revalidateTag(){}},
 '@/lib/server/edgeCache':{EDGE_TAGS:{catalog:'dfl-catalog',campaigns:'dfl-visual-campaigns'},purgeEdge:async()=>true},
 'firebase-admin/firestore':{FieldValue:{delete:()=>DEL,serverTimestamp:()=>NOW}},
 '@/lib/integration/server/adminAuth':{adminAuth:{verifyIdToken:async()=>({email:'dono@exemplo.com'})}},
 '@/lib/integration/server/admin':{adminDb:db},
 '@/lib/adminAuthorization':{isAdminEmail:()=>true},
 '@/lib/catalog':{CATALOG_PRODUCTS_COLLECTION:'catalog_products',CATALOG_ADDONS_COLLECTION:'catalog_addons',optimizeLegacyCatalogImage:x=>x},
 '@/lib/catalogCategories':{CATALOG_CATEGORIES_COLLECTION:'catalog_categories'},
 '@/lib/mediaRetirement':{productRetirement:()=>({})},
 '@/lib/integration/server/mediaRetirementQueue':{queueMediaRetirement(){}},
};
function load(file){const src=fs.readFileSync(file,'utf8');const out=ts.transpileModule(src,{compilerOptions:{module:'commonjs',target:'es2020',esModuleInterop:true}}).outputText;const m=new Module(file);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m.require=r=>{if(mocks[r])return mocks[r];if(r.startsWith('@/'))return load(path.resolve('src',r.slice(2))+'.ts');if(r.startsWith('./'))return load(path.join(path.dirname(file),r)+'.ts');return require(r)};m._compile(out,file);return m.exports}
const {POST}=load(path.resolve('src/app/api/admin/catalog/route.ts'));
const call=async body=>{const r=await POST({headers:{get:h=>h==='authorization'?'Bearer x':h==='content-length'?'100':null},json:async()=>body});return r};
const P='catalog_products/',get=id=>store.get(P+id);
const seed=(id,extra={})=>store.set(P+id,{id,name:id.toUpperCase(),description:'d',price:20,image:'/x.jpg',category:'tradicionais',disponivel:true,detailsItems:['Pão','Cebola','Tomate'],...extra});
(async()=>{
seed('a');seed('b',{removableIngredients:[{id:'tomate',label:'Tomate'}]});seed('c',{detailsItems:undefined});
// 1) o lote só soma retiradas e não sobrescreve o resto; edição simultânea de preço/disponibilidade/foto fica
store.get(P+'a').price=31;store.get(P+'a').disponivel=false;store.get(P+'a').image='/nova.jpg';
let r=await call({action:'setProductRemovals',items:[{id:'a',add:[{id:'cebola',label:'Cebola'}]},{id:'b',add:[{id:'cebola',label:'Cebola'}]}]});
assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.changedCount,2);const backup=r.body.backupId;assert(backup);
assert.deepEqual([get('a').price,get('a').disponivel,get('a').image],[31,false,'/nova.jpg'],'preço, disponibilidade e foto editados depois ficam');
assert.deepEqual(get('a').removableIngredients,[{id:'cebola',label:'Cebola'}]);
assert.deepEqual(get('b').removableIngredients.map(x=>x.id).sort(),['cebola','tomate'],'soma ao que já existia');
// 2) idempotente: repetir não muda nem cria backup vazio
r=await call({action:'setProductRemovals',items:[{id:'a',add:[{id:'cebola',label:'Cebola'}]}]});assert.equal(r.body.changedCount,0);assert.equal(r.body.backupId,'');
// 3) ingrediente que o produto não tem é recusado pela mesma validação do cadastro
r=await call({action:'setProductRemovals',items:[{id:'a',add:[{id:'bacon',label:'Bacon'}]}]});assert.equal(r.status,400);
// 4) restauração só desfaz quem continua como o lote deixou
get('b').removableIngredients=[{id:'tomate',label:'Tomate'}];// b foi editado depois (voltou a só tomate)
const tsBefore=get('a').updatedAt;
r=await call({action:'restoreCatalogBackup',backupId:backup});assert.equal(r.status,200,JSON.stringify(r.body));
assert.equal(r.body.restoredCount,1);assert.equal(r.body.keptCount,1,'b foi editado depois: fica como está');
assert.equal(get('a').removableIngredients,undefined,'a volta ao que era');assert.equal(get('a').price,31,'e o preço novo continua');
assert.deepEqual(get('b').removableIngredients,[{id:'tomate',label:'Tomate'}]);
// 5) composição: só lanche com lista; "sem retirada" não convive com retirada
r=await call({action:'setProductComposition',items:[{id:'c',ingredientsComplete:true}]});assert.equal(r.status,400,'sem lista não pode ser declarada completa');
r=await call({action:'setProductComposition',items:[{id:'b',noRemovalsAllowed:true}]});assert.equal(r.status,400,'b tem retirada');
r=await call({action:'setProductComposition',items:[{id:'a',ingredientsComplete:true,noRemovalsAllowed:true}]});assert.equal(r.status,200,JSON.stringify(r.body));
assert.deepEqual([get('a').ingredientsComplete,get('a').noRemovalsAllowed,get('a').price],[true,true,31]);
// definir retiradas depois limpa "sem retirada"
r=await call({action:'setProductRemovals',items:[{id:'a',add:[{id:'cebola',label:'Cebola'}]}]});assert.equal(r.status,200);assert.equal(get('a').noRemovalsAllowed,undefined);assert.equal(get('a').ingredientsComplete,true,'lista completa continua');
// 6) editar a lista no editor invalida a confirmação de "lista completa"
const full={id:'a',name:'A',description:'d',price:31,image:'/nova.jpg',category:'tradicionais',disponivel:false,detailsItems:['Pão','Cebola','Tomate','Bacon']};
r=await call({action:'saveProduct',id:'a',data:full});assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(get('a').ingredientsComplete,undefined,'lista mudou: a confirmação era da lista anterior');
// 7) padronização: restauração não apaga edição posterior
seed('d');seed('e');
r=await call({action:'standardizeProducts',items:[{id:'d',data:{...full,id:'d',name:'D2'}},{id:'e',data:{...full,id:'e',name:'E2'}}]});assert.equal(r.status,200,JSON.stringify(r.body));const bk=r.body.backupId;
assert.equal(get('d').name,'D2');
get('e').price=77;get('e').updatedAt=new Ts();// editado depois
r=await call({action:'restoreCatalogBackup',backupId:bk});assert.equal(r.status,200,JSON.stringify(r.body));
assert.equal(r.body.restoredCount,1);assert.equal(r.body.keptCount,1);assert.equal(get('d').name,'D','d volta');assert.equal(get('e').name,'E2','e editado depois fica');assert.equal(get('e').price,77);
// 8) backup antigo (sem marcas) não é restaurado às cegas
store.set('catalog_backups/old',{action:'standardizeProducts'});store.set('catalog_backups/old/products/d',{id:'d',name:'Velho'});
r=await call({action:'restoreCatalogBackup',backupId:'old'});assert.equal(r.status,400);assert.equal(r.body.error,'BACKUP_LEGACY');assert.notEqual(get('d').name,'Velho');
console.log('OK Servidor do catálogo: lote só nos campos pertinentes, confirmações explícitas e restauração sem perder edições posteriores');
})().catch(e=>{console.error(e);process.exit(1)});
