import {test} from 'node:test'
import assert from 'node:assert/strict'
import {projectDeliveryBenefit} from '../src/lib/one/deliveryBenefit.ts'
const settings={freeDeliveryEnabled:true,globalMinimum:70,neighborhoodMinimum:0,freeNeighborhoods:['Bairro A']}
const ctx={mode:'delivery',district:'',quoteConfirmed:false,estimate:true}
test('no address cannot show misleading global missing amount when neighborhood rules differ',()=>{
 assert.equal(projectDeliveryBenefit(settings,44.99,ctx).state,'address_needed')
 const local=projectDeliveryBenefit(settings,44.99,{...ctx,district:'bairro a'})
 assert.equal(local.missing,0);assert.equal(local.fee,null);assert.equal(local.state,'estimate')
 const outer=projectDeliveryBenefit(settings,44.99,{...ctx,district:'Bairro B'})
 assert.equal(outer.missing,25.01);assert.equal(outer.fee,null)
 assert.equal(projectDeliveryBenefit(settings,44.99,{...ctx,mode:'pickup'}).state,'pickup')
})
test('confirmed quote and cent arithmetic share the same threshold; zero tariff never asks for more',()=>{
 const q={...ctx,estimate:false,quoteConfirmed:true,district:'Bairro A',referenceFee:6}
 assert.equal(projectDeliveryBenefit(settings,44.99,q).fee,0)
 assert.equal(projectDeliveryBenefit(settings,44.99,q).state,'threshold')
 const outer=projectDeliveryBenefit(settings,44.99,{...q,district:'Bairro B'})
 assert.equal(outer.missing,25.01);assert.equal(outer.fee,6)
 const zero=projectDeliveryBenefit(settings,44.99,{...q,district:'Bairro B',referenceFee:0})
 assert.equal(zero.state,'rate_zero');assert.equal(zero.missing,null)
 assert.equal(projectDeliveryBenefit(settings,44.99,{...q,quoteConfirmed:false}).fee,null)
 assert.equal(projectDeliveryBenefit(settings,44.99,{...q,referenceFee:NaN}).fee,null)
 assert.equal(projectDeliveryBenefit(null,44.99,q).fee,null)
 assert.equal(projectDeliveryBenefit(settings,70-1e-12,{...q,district:'Bairro B'}).fee,0)
})
