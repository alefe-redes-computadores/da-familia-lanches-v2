import {test} from 'node:test'
import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {buildCatalogKnowledgeIndex,searchCatalogRelations} from '../src/lib/one/catalogKnowledge.ts'
const r=(kind,o={})=>({id:'ovo',label:'Ovo',kind,sourceId:'catalog-demo',revision:'v1',...o})
const p=(id,relations=[],o={})=>({id,name:id,category:'lanches',available:true,revision:'v1',compositionComplete:true,relations,...o})
const search=(ps,q)=>searchCatalogRelations(buildCatalogKnowledgeIndex(ps),q)
test('included, paid extra, similar distinct; paused and stale excluded',()=>{
 const hits=search([p('paid',[r('accepts-addon',{priceCents:199})]),p('included',[r('contains')]),p('approx',[r('similar')]),p('paused',[r('contains')],{available:false}),p('old',[r('contains',{revision:'old'})]),p('bad',[r('accepts-addon')])],'lanche com ovo')
 assert.deepEqual(hits.map(x=>[x.id,x.match,x.priceCents]),[['included','included',undefined],['paid','configurable',199],['approx','similar',undefined]])
})
test('exclusion honors explicit removal, unknown composition and never recommends extra egg',()=>{
 const hits=search([p('present',[r('contains')]),p('removable',[r('contains'),r('permits-removal')]),p('optional',[r('accepts-addon',{priceCents:199})]),p('unknown',[],{compositionComplete:false}),p('stale',[r('contains',{revision:'old'})]),p('drink',[r('contains')],{category:'bebidas'})],'lanche sem ovo')
 assert.deepEqual(hits.map(x=>[x.id,x.match]),[['optional','not-listed'],['removable','removable']])
 assert.ok(hits.every(x=>x.evidence.every(e=>e.kind!=='accepts-addon')))
})
test('description/name alone is not evidence and removal permission not invented',()=>{
 assert.deepEqual(search([p('Ovo',[],{compositionComplete:false})],'lanche com ovo'),[])
 assert.deepEqual(search([p('x',[r('contains'),r('permits-removal',{id:'other'})])],'lanche sem ovo'),[])
})
test('duplicate SKU excluded and unrelated query does not change conventional search',()=>{
 assert.deepEqual(search([p('x',[r('contains')]),p('x',[r('contains')])],'lanche com ovo'),[])
 assert.deepEqual(search([p('x',[r('contains')])],'Uai'),[])
 assert.deepEqual(search([p('x',[r('contains')])],'lanche sem ovo com bacon'),[])
})
test('1,000 SKU synthetic benchmark, 30 warm lookups, no remote calls',()=>{
 const index=buildCatalogKnowledgeIndex(Array.from({length:1000},(_,i)=>p('sku-'+i,[r(i%2?'contains':'accepts-addon',{priceCents:199})])))
 const samples=[]
 for(let i=0;i<30;i++){const t=performance.now();const hits=searchCatalogRelations(index,'lanche com ovo');samples.push(performance.now()-t);assert.equal(hits.length,1000)}
 samples.sort((a,b)=>a-b);console.log('ONE synthetic Node 1000 SKUs: P50='+samples[14].toFixed(2)+'ms P95='+samples[28].toFixed(2)+'ms; not Android or browser certification')
})
