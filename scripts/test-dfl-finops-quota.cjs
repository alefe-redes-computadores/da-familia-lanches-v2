'use strict';
const assert=require('node:assert/strict'),{summarize,inventory}=require('./dfl-finops-quota.cjs');
const now=Date.parse('2026-12-06T16:38:00Z');
const rows=n=>Array.from({length:n},(_,i)=>({uid:'dpl_'+i,name:i%2?'dafamilialanches':'dfl-site-tracking-hml',created:now-i*1000,target:i%2?'production':null,state:i%2?'READY':'CANCELED'}));
(async()=>{
 assert.equal(summarize(rows(19),{complete:true,now}).status,'WITHIN_INTERNAL_BUDGET');
 assert.equal(summarize(rows(20),{complete:true,now}).status,'CONTINGENCY_ONLY');
 assert.equal(summarize(rows(30),{complete:true,now}).status,'HOLD');
 assert.equal(summarize(rows(0),{complete:true,providerBlocked:true,now}).status,'PROVIDER_BLOCKED');
 assert.equal(summarize(rows(1),{complete:false,now}).status,'UNKNOWN');
 assert.equal(summarize([...rows(3),rows(3)[0]],{complete:true,now}).observed,3);
 assert.equal(summarize([...rows(1),{name:'x'}],{complete:true,now}).status,'UNKNOWN');
 assert.equal(summarize(rows(70),{complete:true,now}).authorizesDeploy,false);
 assert.equal(summarize([{uid:'dpl_special',name:'__proto__',created:now}],{complete:true,now}).projects['__proto__'].total,1);
 let calls=0;
 const actual=await inventory({teamId:'team_test',token:'synthetic',now,fetchImpl:async(url,opts)=>{
  assert.equal(new URL(url).origin,'https://api.vercel.com');assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(new URL(url).searchParams.get('teamId'),'team_test');
  calls++;return Response.json(calls===1?{deployments:rows(2),pagination:{next:now-3000}}:{deployments:[{uid:'dpl_2',created:now-4000,name:'another'}],pagination:{next:null}});
 }});
 assert.equal(calls,2);assert.equal(actual.rows.length,3);assert.equal(actual.complete,true);
 await assert.rejects(()=>inventory({teamId:'team_test',token:'synthetic',now,fetchImpl:async()=>new Response('',{status:429})}),/PROVIDER_HTTP_429/);
 await assert.rejects(()=>inventory({teamId:'team_test',token:'synthetic',now,fetchImpl:async()=>Response.json({deployments:[],pagination:{next:now}})}),/PAGINATION_UNCERTAIN/);
 console.log('DFL_DEPLOY_QUOTA_PASS: all projects and states, dedup, rolling window, incomplete data hold, provider rejection wins, GET only');
})().catch(e=>{console.error(e);process.exitCode=1});
