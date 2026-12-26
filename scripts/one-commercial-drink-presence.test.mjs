import {registerHooks} from 'node:module'
import {test} from 'node:test'
import assert from 'node:assert/strict'
registerHooks({resolve(specifier,context,next){if(specifier.startsWith('@/'))return next(new URL('../src/'+specifier.slice(2)+'.ts',import.meta.url).href,context);return next(specifier,context)}})
const {catalogDrinkPresence,isCatalogDrink}=await import('../src/lib/one/catalogDrinkPresence.ts')
const {selectSmartCartSuggestions}=await import('../src/lib/smartCart.ts')
const {getCommercialRecommendations}=await import('../src/lib/commercialRecommendations.ts')
const {comboDrinkGaps}=await import('../src/lib/comboDrinkCheck.ts')
const product=(id,name,category,extra={})=>({id,name,category,description:'',price:10,image:'',disponivel:true,...extra})
const burger=product('t','Trem','tradicionais',{description:'Lanche sem refrigerante'})
const fanta=product('f','Fanta 1000ml','bebidas',{isSuggestion:true})
const other=product('c','Coca 600ml','bebidas',{isSuggestion:true})
const inner=product('i','Combo interno','promocoes',{bundleItems:[{productId:'f',quantity:1}]})
const outer=product('o','3 Trem + 1 Fanta 1L','promocoes',{bundleItems:[{productId:'t',quantity:3},{productId:'i',quantity:1}]})
const missing=product('m','3 Trem + 1 Fanta 1L','promocoes',{bundleItems:[{productId:'t',quantity:3}]})
const cart=p=>({...p,cartId:p.id,quantity:1,selectedAddons:[],observation:''})
const catalog=[burger,fanta,other,inner,outer,missing]
const map=new Map(catalog.map(p=>[p.id,p]))
test('actual nested drink is confirmed, text-only mismatch uncertain, ordinary no-drink lanche absent',()=>{
 assert.equal(catalogDrinkPresence([outer],map),'confirmed')
 assert.equal(catalogDrinkPresence([missing],map),'uncertain')
 assert.equal(catalogDrinkPresence([burger],map),'absent')
 assert.equal(isCatalogDrink(outer),false)
 assert.deepEqual(comboDrinkGaps(outer,catalog),[])
 assert.deepEqual(comboDrinkGaps(missing,catalog),['fanta 1l'])
})
test('both recommender surfaces suppress duplicate drinks and preserve ordinary suggestion',()=>{
 for(const p of [outer,missing]){
   assert.equal(selectSmartCartSuggestions([cart(p)],catalog).some(x=>x.kind==='drink'),false)
   assert.equal(getCommercialRecommendations(p,catalog).some(x=>x.kind==='drink'),false)
 }
 assert.equal(selectSmartCartSuggestions([cart(burger)],catalog).some(x=>x.kind==='drink'),true)
 assert.equal(getCommercialRecommendations(burger,catalog).some(x=>x.kind==='drink'),true)
 assert.equal(getCommercialRecommendations(burger,catalog,[cart(outer)]).some(x=>x.kind==='drink'),false)
})
test('unknown or paused nested components do not prove an absence or commercial upgrade',()=>{
 const paused={...fanta,disponivel:false}
 const current=catalog.map(p=>p.id===paused.id?paused:p)
 assert.equal(catalogDrinkPresence([outer],new Map(current.map(p=>[p.id,p]))),'uncertain')
 assert.deepEqual(comboDrinkGaps(outer,current),['fanta 1l'])
 assert.equal(getCommercialRecommendations(burger,current).some(x=>x.product.id===outer.id),false)
 const like=product('like','Trem especial','tradicionais',{detailsItems:['Trem']})
 assert.equal(getCommercialRecommendations(burger,[burger,like]).some(x=>x.kind==='upgrade'),false)
})

test('V20 product-detail complements never auto-recommend a family combo as an addition',()=>{
 const family={...burger,id:'family',name:'Combo Família',category:'combos',price:60,isSuggestion:true,bundleItems:[{productId:burger.id,quantity:4}]}
 const catalog=[burger,family,{...burger,id:'unstructured',name:'Combo Especial',category:'combos',isSuggestion:true,price:50}]
 assert.equal(getCommercialRecommendations(burger,catalog).some(x=>x.product.id==='family'||x.product.id==='unstructured'),false)
})
