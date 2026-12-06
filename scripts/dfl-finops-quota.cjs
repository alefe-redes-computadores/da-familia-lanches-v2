'use strict';
// Read-only deployment inventory. This is a DFL planning guard, not the provider's billing counter.
const fs=require('node:fs');
const DAY=86400000;
function summarize(rows,{complete,providerBlocked=false,now=Date.now()}){
 if(!Array.isArray(rows))throw Error('INVALID_INVENTORY');
 const map=new Map();let invalid=0;
 for(const row of rows){
  const id=row.uid??row.id,created=Number(row.createdAt??row.created);
  if(typeof id!=='string'||!id||!Number.isFinite(created)){invalid++;continue;}
  if(created<now-DAY||created>now)continue;
  map.set(id,row);
 }
 const projects=Object.create(null);
 for(const row of map.values()){
  const name=typeof row.name==='string'&&/^[a-zA-Z0-9_.-]{1,100}$/.test(row.name)?row.name:'unknown';
  const bucket=projects[name]??={total:0,production:0,other:0};bucket.total++;bucket[row.target==='production'?'production':'other']++;
 }
 const count=map.size,known=complete===true&&invalid===0;
 const status=providerBlocked?'PROVIDER_BLOCKED':!known?'UNKNOWN':count>=30?'HOLD':count>=20?'CONTINGENCY_ONLY':'WITHIN_INTERNAL_BUDGET';
 return {source:'visible deployment records, not billing quota',windowHours:24,observed:count,complete:known,invalid,providerBlocked,status,projects,plannedBudget:20,contingencyBudget:10,providerLimitReference:100,authorizesDeploy:false};
}
async function inventory({teamId,token,now=Date.now(),fetchImpl=fetch}){
 if(!/^team_[a-zA-Z0-9]+$/.test(teamId??'')||typeof token!=='string'||!token)throw Error('CREDENTIALS_UNAVAILABLE');
 const rows=[];const seen=new Set();let cursor=now;
 for(let page=0;page<10;page++){
  const url=new URL('https://api.vercel.com/v6/deployments');url.search=new URLSearchParams({teamId,since:String(now-DAY),until:String(cursor),limit:'100'}).toString();
  const response=await fetchImpl(url.toString(),{method:'GET',headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('PROVIDER_HTTP_'+response.status);
  const body=await response.json();
  if(!Array.isArray(body.deployments)||!body.pagination||!Object.hasOwn(body.pagination,'next'))throw Error('INVENTORY_INCOMPLETE');
  rows.push(...body.deployments);
  const next=body.pagination.next;
  if(next===null)return {rows,complete:true};
  if(!Number.isSafeInteger(next)||next>=cursor||seen.has(next))throw Error('PAGINATION_UNCERTAIN');
  seen.add(next);cursor=next;
 }
 return {rows,complete:false};
}
async function main(){
 const args=process.argv.slice(2),now=Date.now(),blocked=args.includes('--provider-blocked');
 let data;
 if(args[0]==='--input'&&args[1]){const obj=JSON.parse(fs.readFileSync(args[1],'utf8'));data={rows:obj.deployments,complete:obj.complete===true&&obj.teamWide===true&&Number.isFinite(obj.capturedAt)&&Math.abs(now-obj.capturedAt)<300000};}
 else if(args[0]==='--live')data=await inventory({teamId:process.env.DFL_VERCEL_TEAM_ID,token:process.env.VERCEL_TOKEN,now});
 else throw Error('USE_INPUT_OR_LIVE');
 const report=summarize(data.rows,{complete:data.complete,providerBlocked:blocked,now});
 console.log(JSON.stringify(report,null,2));
 if(report.status!=='WITHIN_INTERNAL_BUDGET')process.exitCode=2;
}
if(require.main===module)main().catch(()=>{console.error('DFL_DEPLOY_QUOTA_UNKNOWN: HOLD; no deploy attempted');process.exitCode=2;});
module.exports={summarize,inventory};
