'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function load(p,imports={}){const code=ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});const m={exports:{}};new Function('require','module','exports',code.outputText)(k=>Object.hasOwn(imports,k)?imports[k]:require(k),m,m.exports);return m.exports;}
const policy=load('src/lib/christmasLaunchPolicy.ts'),vc=load('src/lib/visualCampaigns.ts');
const now=policy.CHRISTMAS_LAUNCH_AUTHORIZED_AT+1000,today='2026-12-05';
assert.equal(policy.isChristmasLaunchWindow('production','dafamilialanches.vercel.app',now),true);
assert.equal(policy.isChristmasLaunchWindow('preview','dafamilialanches.vercel.app',now),false);
assert.equal(policy.isChristmasLaunchWindow('production','dafamilialanches.vercel.app',policy.CHRISTMAS_LAUNCH_EXPIRES_AT),false);
const base=structuredClone(vc.DEFAULT_VISUAL_CAMPAIGNS);base[1].endsOn='2026-12-31';base[1].offerProductIds=['combo-7-uai','combo-4-uai'];base[1].customMetadata='preserve';
const data={items:base};
assert.deepEqual(policy.decideChristmasLaunch(data,now-2000,today),{code:'activate',index:1});
assert.equal(policy.decideChristmasLaunch(data,now,today).code,'newer_admin_configuration_preserved');
for(const st of ['active','scheduled','paused'])assert.notEqual(policy.decideChristmasLaunch({items:[{...base[1],status:st}]},now-2000,today).code,'activate');
assert.equal(policy.decideChristmasLaunch({items:base,[policy.CHRISTMAS_LAUNCH_MARKER]:true},now-2000,today).code,'already_applied');
let current=structuredClone(data),writes=0,tags=0,revision=now-2000;
const db={doc(p){assert.equal(p,'settings/visualCampaigns');return p},runTransaction:fn=>fn({get:async()=>({exists:true,data:()=>current,updateTime:{toMillis:()=>revision}}),update:(p,patch)=>{writes++;current={...current,...patch};revision=now;}})};
const imports={'server-only':{},'@/lib/server/edgeCache':{EDGE_TAGS:{catalog:'dfl-catalog',campaigns:'dfl-visual-campaigns'},purgeEdge:async()=>true},'firebase-admin/firestore':{FieldValue:{serverTimestamp:()=>({sentinel:true})}},'next/cache':{revalidateTag:()=>{tags++;}},'@/lib/integration/server/admin':{adminDb:db},'@/lib/christmasLaunchPolicy':policy,'@/lib/visualCampaigns':{...vc,brazilDate:()=>today}};
(async()=>{const oldNow=Date.now,oldEnv=process.env.VERCEL_ENV;try{
 Date.now=()=>now;process.env.VERCEL_ENV='preview';const path='src/lib/integration/server/christmasLaunch.ts';
 await load(path,imports).applyOwnerAuthorizedChristmasLaunch('dafamilialanches.vercel.app');assert.equal(writes,0);
 process.env.VERCEL_ENV='production';await load(path,imports).applyOwnerAuthorizedChristmasLaunch('dafamilialanches.vercel.app');
 assert.equal(writes,1);assert.equal(tags,1);assert.deepEqual(current.items[1],{...base[1],status:'active'});assert.deepEqual(current.items[0],base[0]);assert.deepEqual(current.items[2],base[2]);
 current.items[1].status='paused';await load(path,imports).applyOwnerAuthorizedChristmasLaunch('dafamilialanches.vercel.app');assert.equal(writes,1);assert.equal(current.items[1].status,'paused');
 console.log('CHRISTMAS_LAUNCH_PASS: target only, preserve offers/art/admin override, preview isolated');
}finally{Date.now=oldNow;if(oldEnv===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=oldEnv;}})().catch(e=>{console.error(e);process.exitCode=1;});
