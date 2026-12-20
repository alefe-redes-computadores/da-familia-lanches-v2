import {test} from 'node:test'
import assert from 'node:assert/strict'
import {adaptCatalogKnowledge,catalogRelationLabel,eligibleAddonsWithWitness} from '../src/lib/one/catalogKnowledgeAdapter.ts'
import {buildCatalogKnowledgeIndex,searchCatalogRelations} from '../src/lib/one/catalogKnowledge.ts'
const p=(id,other={})=>({id,name:id,category:'tradicionais',disponivel:true,detailsItems:[],...other})
const addons=[{id:'ovo',name:'Ovo',price:1.99},{id:'paused',name:'Bacon',price:2.99,disponivel:false}]
const policy={eligibleAddons:(product,all)=>product.id==='uai'?all:[],permittedRemovals:product=>product.removableIngredients??[],completeCompositionIds:new Set(['uai','ovo-lanche','combo','drink'])}
test('adapter uses actual supplied policies, unit prices and explicit removals',()=>{
 const products=[p('uai'),p('ovo-lanche',{detailsItems:['Ovo'],removableIngredients:[{id:'ovo',label:'Ovo'}]})]
 const idx=buildCatalogKnowledgeIndex(adaptCatalogKnowledge(products,addons,'loaded-v1',policy))
 const hits=searchCatalogRelations(idx,'lanche com ovo')
 assert.deepEqual(hits.map(x=>[x.id,x.match,x.priceCents]),[['ovo-lanche','included',undefined],['uai','configurable',199]])
 assert.match(catalogRelationLabel(hits[1]).detail,/1,99/)
 assert.deepEqual(searchCatalogRelations(idx,'lanche sem ovo').map(x=>[x.id,x.match]),[['uai','not-listed'],['ovo-lanche','removable']])
 assert.equal(searchCatalogRelations(idx,'lanche com bacon').length,0)
})
test('combo resolved by explicit IDs only, no textual beverage invention',()=>{
 const products=[p('combo',{name:'Combo + Fanta 1L',detailsItems:['Fanta 1L'],bundleItems:[{productId:'uai',quantity:3}]}),p('uai'),p('drink',{name:'Fanta 1L',category:'bebidas'})]
 const idx=buildCatalogKnowledgeIndex(adaptCatalogKnowledge(products,addons,'v1',policy))
 assert.deepEqual(searchCatalogRelations(idx,'combo com fanta'),[])
 const linked=[{...products[0],bundleItems:[...products[0].bundleItems,{productId:'drink',quantity:1}]},...products.slice(1)]
 assert.equal(searchCatalogRelations(buildCatalogKnowledgeIndex(adaptCatalogKnowledge(linked,addons,'v2',policy)),'combo com fanta')[0].match,'included')
})
test('no completeness supplied or missing bundle reference never proves exclusion',()=>{
 const products=[p('combo',{bundleItems:[{productId:'missing',quantity:1}]}),p('uai')]
 const idx=buildCatalogKnowledgeIndex(adaptCatalogKnowledge(products,addons,'v1',{...policy,completeCompositionIds:undefined}))
 assert.deepEqual(searchCatalogRelations(idx,'sem ovo'),[])
})
test('cyclic composition and missing child are not falsely asserted',()=>{
 const products=[p('combo',{bundleItems:[{productId:'combo',quantity:1},{productId:'drink',quantity:1}]}),p('drink',{name:'Fanta 1L',category:'bebidas'})]
 const idx=buildCatalogKnowledgeIndex(adaptCatalogKnowledge(products,addons,'v1',policy))
 assert.deepEqual(searchCatalogRelations(idx,'combo com fanta'),[])
})

test('add-on selection witness respects mandatory groups, max and paused options',()=>{
 const items=[{id:'egg',name:'Ovo',price:1.99},{id:'cheese',name:'Queijo',price:2.99},{id:'sauce',name:'Molho',price:0}]
 const groups=[{min:1,max:1,addonIds:['egg','cheese']},{min:1,max:1,addonIds:['sauce']}]
 const validate=ids=>ids.length===2&&ids.includes('sauce')&&(ids.includes('egg')!==ids.includes('cheese'))
 assert.deepEqual(eligibleAddonsWithWitness(items,{valid:true,min:2,max:2,groups},validate).map(a=>a.id),['egg','cheese','sauce'])
 assert.deepEqual(eligibleAddonsWithWitness(items.map(a=>a.id==='sauce'?{...a,disponivel:false}:a),{valid:true,min:2,max:2,groups},validate),[])
 assert.deepEqual(eligibleAddonsWithWitness(items,{valid:true,min:1,max:1,groups},validate),[])
})
