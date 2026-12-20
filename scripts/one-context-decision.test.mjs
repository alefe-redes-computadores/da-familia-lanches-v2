import {test} from 'node:test'
import assert from 'node:assert/strict'
import {selectContextDecision,resolveInstitutionalFact,chooseVoiceVariant} from '../src/lib/one/contextDecision.ts'
const ctx={enabled:true,scope:'public-cart',now:50,sensitive:false,criticalModal:false,permissions:new Set(['cart.modify']),dismissed:new Set(),evidence:new Map([['catalog',{revision:1,revoked:false}]])}
const candidate=(o={})=>({id:'a',scope:'public-cart',reason:'economy',presence:'suggest',relevance:100,evidenceId:'catalog',evidenceRevision:1,validUntil:100,action:'read',...o})
test('stable priority, independent of input order',()=>{
 const a=candidate(),b=candidate({id:'b',reason:'blocker',relevance:1}),c=candidate({id:'c',reason:'blocker',relevance:1})
 assert.equal(selectContextDecision([a,c,b],ctx),b);assert.equal(selectContextDecision([b,a,c],ctx),b)
})
test('disabled, sensitive, critical, dismissed, unpermitted and expired',()=>{
 for(const x of [{enabled:false},{sensitive:true},{criticalModal:true},{now:100},{dismissed:new Set(['a'])}]) assert.equal(selectContextDecision([candidate()],{...ctx,...x}),undefined)
 assert.equal(selectContextDecision([candidate({requiresPermission:'other'})],ctx),undefined)
})
test('stale and revoked evidence, duplicate ID and cross-scope excluded',()=>{
 assert.equal(selectContextDecision([candidate({evidenceRevision:2})],ctx),undefined)
 assert.equal(selectContextDecision([candidate()],{...ctx,evidence:new Map([['catalog',{revision:1,revoked:true}]])}),undefined)
 assert.equal(selectContextDecision([candidate(),candidate({reason:'blocker'})],ctx),undefined)
 assert.equal(selectContextDecision([candidate({scope:'admin'})],ctx),undefined)
})
test('mutating action must be confirmed',()=>{
 assert.equal(selectContextDecision([candidate({action:'mutation',presence:'silent'})],ctx),undefined)
 assert.equal(selectContextDecision([candidate({action:'mutation',presence:'suggest'})],ctx),undefined)
 assert.equal(selectContextDecision([candidate({action:'mutation',presence:'confirm',requiresPermission:'cart.modify'})],ctx).presence,'confirm')
})
const fact=(o={})=>({id:'holiday',scope:'dfl-demo',revision:1,audience:'public',state:'confirmed',startsAt:0,endsAt:100,sourceId:'approved-policy',value:'open',...o})
const factContext={id:'holiday',scope:'dfl-demo',audience:'public',now:50}
test('undecided holiday never invents decision; latest revocation and expiry win',()=>{
 assert.deepEqual(resolveInstitutionalFact([fact({state:'undecided',value:undefined})],factContext),{state:'undecided',revision:1})
 for(const newer of [fact({revision:2,state:'revoked'}),fact({revision:2,endsAt:49}),fact({revision:2,startsAt:51}),fact({revision:2,audience:'team'})]) assert.deepEqual(resolveInstitutionalFact([fact(),newer],factContext),{state:'unknown'})
})
test('internal fact, wrong scope and revision conflict fail closed',()=>{
 for(const rows of [[fact({audience:'team'})],[fact({scope:'other'})],[fact(),fact({value:'closed'})]]) assert.deepEqual(resolveInstitutionalFact(rows,factContext),{state:'unknown'})
 assert.deepEqual(resolveInstitutionalFact([fact()],factContext),{state:'confirmed',revision:1,value:'open'})
})
const variant=(o={})=>({id:'a',eventKind:'order',channel:'push',version:1,severity:'normal',approved:true,tone:'warm',requiredFacts:['order-state'],...o})
const voiceInput={eventId:'evt-a',eventKind:'order',channel:'push',severity:'normal',facts:new Set(['order-state']),recentIds:[]}
test('voice stable, excludes recent, preserves receipt on retry',()=>{
 const v=variant(),b=variant({id:'b'})
 assert.equal(chooseVoiceVariant([v,b],{...voiceInput,recentIds:['a']}).variantId,'b')
 const receipt=chooseVoiceVariant([v,b],voiceInput)
 assert.deepEqual(chooseVoiceVariant([b,v],voiceInput),receipt)
 assert.deepEqual(chooseVoiceVariant([v,b],{...voiceInput,recentIds:[receipt.variantId],previous:receipt}),receipt)
})
test('no missing facts, unapproved variant, wrong channel or critical humor',()=>{
 for(const v of [variant({channel:'email'}),variant({approved:false}),variant({requiredFacts:['missing']}),variant({severity:'critical',tone:'warm'})]) assert.equal(chooseVoiceVariant([v],voiceInput),undefined)
 assert.equal(chooseVoiceVariant([variant({severity:'critical',tone:'warm'})],{...voiceInput,severity:'critical'}),undefined)
 assert.equal(chooseVoiceVariant([variant({severity:'critical',tone:'direct'})],{...voiceInput,severity:'critical'}).variantId,'a')
})
