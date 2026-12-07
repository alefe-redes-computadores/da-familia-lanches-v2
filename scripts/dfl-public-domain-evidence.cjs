'use strict';
// Public DNS/HTTPS evidence only. No credentials, writes, or production mutations.
const fs = require('node:fs');
const {Resolver} = require('node:dns/promises');
const DOMAIN = 'dafamilialanches.com.br';
const SITE = 'https://' + DOMAIN;
const FALLBACK = 'https://contingencia.' + DOMAIN;
const LIMIT = 3 * 1024 * 1024;
const resolver = new Resolver({timeout:4000,tries:2});
const safeError = e => /^[A-Z0-9_]{1,40}$/.test(e?.code||'') ? e.code : e?.name==='TimeoutError' ? 'TIMEOUT' : 'REQUEST_FAILED';
async function dnsCheck(name,type){
  try {
    const rows = await (type==='MX' ? resolver.resolveMx(name) : resolver.resolveTxt(name));
    return {state:'ANSWER',records:type==='MX'?rows:rows.map(x=>x.join(''))};
  } catch(e) {
    return {state:['ENODATA','ENOTFOUND'].includes(e.code)?'ABSENT':'UNKNOWN',error:safeError(e),records:[]};
  }
}
async function http(url,limit=LIMIT){
  try {
    const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(18000),headers:{'user-agent':'DFL-Public-Evidence/1'}});
    const selected=['content-type','x-robots-tag','x-content-type-options','referrer-policy','content-security-policy','permissions-policy','cache-control','location'];
    const headers=Object.fromEntries(selected.map(k=>[k,r.headers.get(k)]));
    if(!r.body)return {status:r.status,headers,body:''};
    const reader=r.body.getReader();let n=0;const chunks=[];
    try{
      for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>limit){await reader.cancel();throw Error('BODY_LIMIT');}chunks.push(Buffer.from(value));}
    } finally {reader.releaseLock();}
    return {status:r.status,headers,body:Buffer.concat(chunks,n).toString('utf8'),bytes:n};
  } catch(e){return {status:null,error:safeError(e),headers:{},body:''};}
}
function dmarc(q){
  if(q.state==='UNKNOWN')return {state:'UNKNOWN'};
  const matches=q.records.filter(x=>/^v=DMARC1(?:\s*;|$)/i.test(x));
  if(matches.length===0)return {state:'ABSENT'};
  if(matches.length!==1)return {state:'MULTIPLE_POLICY_RECORDS'};
  const tags=Object.create(null);
  for(const part of matches[0].split(';').map(x=>x.trim()).filter(Boolean)){
    const m=part.match(/^([a-zA-Z0-9]+)\s*=\s*(.*)$/);
    if(!m||Object.hasOwn(tags,m[1].toLowerCase()))return {state:'INVALID_POLICY'};
    tags[m[1].toLowerCase()]=m[2];
  }
  const policy=tags.p?.toLowerCase();
  if(!['none','quarantine','reject'].includes(policy))return {state:'POLICY_REVIEW_REQUIRED'};
  return {state:'PRESENT',policy,aggregateReporting:Boolean(tags.rua)};
}
function spf(q){
  if(q.state==='UNKNOWN')return {state:'UNKNOWN'};
  const records=q.records.filter(x=>/^v=spf1(?:\s|$)/i.test(x));
  return {state:records.length===1?'ONE_RECORD':records.length===0?'ABSENT':'MULTIPLE_RECORDS',records:records.length};
}
function fallback(page,robots){
  const h=page.headers;
  return {status:page.status,bytes:page.bytes??null,reachable:page.status===200,
    noindexMeta:/<meta\b[^>]*name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(page.body),
    premiumEmbeddedImageCount:(page.body.match(/<img\b[^>]*src=["']data:image\//gi)||[]).length,
    products:(page.body.match(/<article data-product>/g)||[]).length,
    securityHeaders:{
      robots:/\bnoindex\b/i.test(h['x-robots-tag']||''),
      nosniff:h['x-content-type-options']==='nosniff',
      referrer:h['referrer-policy']==='no-referrer',
      csp:/frame-ancestors\s+'none'/.test(h['content-security-policy']||''),
      permissions:/camera=\(\)/.test(h['permissions-policy']||'')
    },robotsTxt:{status:robots.status,textFile:robots.status===200&&/^text\/plain\b/i.test(robots.headers['content-type']||'')&&/^User-agent:/im.test(robots.body)}};
}
async function main(){
  const [dm,root,send,mx,dkim,page,robots,worker,unauth]=await Promise.all([
    dnsCheck('_dmarc.'+DOMAIN,'TXT'),dnsCheck(DOMAIN,'TXT'),dnsCheck('send.'+DOMAIN,'TXT'),dnsCheck(DOMAIN,'MX'),
    dnsCheck('resend._domainkey.'+DOMAIN,'TXT'),http(FALLBACK+'/'),http(FALLBACK+'/robots.txt',64*1024),
    http(SITE+'/customer-sw.js',128*1024),http(SITE+'/api/customer/push?orderId=public_evidence_no_order',16*1024)
  ]);
  const report={checkedAt:new Date().toISOString(),scope:'public DNS/HTTPS; no email, order creation, authentication or provider changes',
    dmarc:dmarc(dm),rootSpf:spf(root),sendSpf:spf(send),mx:{state:mx.state,count:mx.records.length,hosts:mx.records.map(x=>x.exchange)},
    resendDefaultDkim:{state:dkim.state,records:dkim.records.length,scope:'default selector only; no signature alignment certification'},
    contingency:fallback(page,robots),
    customerPush:{serviceWorkerStatus:worker.status,serviceWorkerJavascript:worker.status===200&&/(javascript|ecmascript)/i.test(worker.headers['content-type']||''),anonymousApiStatus:unauth.status,anonymousAccessDenied:[401,403].includes(unauth.status)},
    gaps:'DNS publication does not certify mail alignment. HTTP evidence does not certify browser notification delivery. Existing missing records or headers remain open, not green.'};
  fs.mkdirSync('infrastructure-evidence',{recursive:true});
  fs.writeFileSync('infrastructure-evidence/public-domain.json',JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
}
if(require.main===module)main().catch(e=>{console.error('DFL_PUBLIC_DOMAIN_EVIDENCE_FAILED',safeError(e));process.exitCode=1;});
module.exports={dmarc,spf,fallback};
