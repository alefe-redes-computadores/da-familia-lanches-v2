import {registerHooks} from 'node:module';
import {test} from 'node:test';
import assert from 'node:assert/strict';
registerHooks({resolve(specifier,context,next){if(specifier.startsWith('@/'))return next(new URL('../src/'+specifier.slice(2)+'.ts',import.meta.url).href,context);return next(specifier,context);}});
const {auditCommercialCatalog}=await import('../src/lib/catalogCommercialAudit.ts');
const {publicCampaignProductLabel,dayToEndISO,endISOToDay}=await import('../src/lib/commercialLinks.ts');
const p=(id,price,items=undefined,extra={})=>({id,name:id,price,disponivel:true,category:'tradicionais',bundleItems:items,...extra});
const parts=[{productId:'uai',quantity:2},{productId:'fanta',quantity:1}];
test('existing diagnostic reports exact linked matching components, not assumed margin nor missing/paused links',()=>{
 const catalog=[p('uai',10),p('fanta',8),p('a',29,parts),p('b',30,[...parts].reverse()),p('c',28,[{productId:'uai',quantity:3},{productId:'fanta',quantity:1}]),p('unknown',25,[{productId:'ghost',quantity:1}]),p('unknown2',26,[{productId:'ghost',quantity:1}])];
 assert.deepEqual(auditCommercialCatalog(catalog).filter(x=>x.kind==='matching_components_different_values').map(x=>x.productId),['a','b']);
 assert.equal(auditCommercialCatalog(catalog.map(x=>x.id==='fanta'?{...x,disponivel:false}:x)).filter(x=>x.kind==='matching_components_different_values').length,0);
 assert.equal(catalog[2].price,29);
});
test('campaign public label only from confirmed product; expiry is exclusive',()=>{
 assert.equal(publicCampaignProductLabel({name:'Uai'},true),'Uai');
 assert.equal(publicCampaignProductLabel({name:'R$ 11,00'},false),'Oferta do cardápio');
 assert.equal(endISOToDay(dayToEndISO('2026-12-25')),'2026-12-25');
});
