'use strict';
// Explicit, bounded public asset audit. No credentials, no writes, no redirects.
const fs=require('node:fs'),crypto=require('node:crypto');
const manifest=JSON.parse(fs.readFileSync('scripts/data/dfl-legacy-media-r2.json','utf8'));
const SITE='https://dafamilialanches.com.br',CDN='https://media.dafamilialanches.com.br';
const RAW='https://raw.githubusercontent.com/alefe-redes-computadores/da-familia-lanches-v2/dfl-media-storage-v1/public/img/';
const SHA=/^[a-f0-9]{64}$/;
async function bounded(response,limit){
 if(!response.body)throw Error('BODY_MISSING');
 const reader=response.body.getReader();let size=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw Error('BODY_LIMIT');}chunks.push(Buffer.from(value));}}
 finally{reader.releaseLock();}
 return Buffer.concat(chunks,size);
}
// Indisponibilidade momentânea (502/503/504) ganha uma segunda leitura; o conteúdo continua sendo conferido byte a byte.
async function fetchAsset(url,entry){
 const first=await readAsset(url,entry);
 if(![502,503,504].includes(first.status))return first;
 await new Promise(done=>setTimeout(done,2000));
 return {...await readAsset(url,entry),retriedAfter:first.status};
}
async function readAsset(url,entry){
 const started=performance.now();
 try{
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(12000)});
  const headers={cache:response.headers.get('cache-control'),vercel:response.headers.get('x-vercel-cache'),cloudflare:response.headers.get('cf-cache-status'),age:response.headers.get('age'),mime:response.headers.get('content-type'),setCookie:response.headers.has('set-cookie')};
  const ttfbMs=Math.round(performance.now()-started);
  if(!response.ok){
   // Bounded diagnostics only; never persist arbitrary remote body contents.
   const robots=response.headers.get('x-robots-tag'),referrer=response.headers.get('referrer-policy');
   let edgeFailoverFingerprint=false;
   if(response.status===404&&headers.mime?.split(';')[0]==='text/plain'&&headers.cache==='private, no-store, max-age=0'&&robots==='noindex, nofollow'&&referrer==='no-referrer'){
    try{edgeFailoverFingerprint=(await bounded(response,128)).equals(Buffer.from('Not found'));}catch{}
   }else{await response.body?.cancel();}
   return {status:response.status,ms:Math.round(performance.now()-started),verified:false,...headers,edgeFailoverFingerprint};
  }
  const bytes=await bounded(response,640*1024);
  const verified=headers.mime?.split(';')[0]==='image/webp'&&bytes.length===entry.bytes&&crypto.createHash('sha256').update(bytes).digest('hex')===entry.sha256;
  return {status:response.status,bytes:bytes.length,ms:Math.round(performance.now()-started),ttfbMs,verified,...headers};
 }catch(e){return {verified:false,error:e?.name==='TimeoutError'?'TIMEOUT':'NETWORK_OR_INVALID_RESPONSE',ms:Math.round(performance.now()-started)};}
}
async function main(){
 const response=await fetch(SITE+'/api/public/catalog',{redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error('CATALOG_UNAVAILABLE');
 const catalog=JSON.parse((await bounded(response,2*1024*1024)).toString('utf8'));
 if(!Array.isArray(catalog.products)||catalog.products.length>300)throw Error('CATALOG_INVALID');
 const active=catalog.products.filter(p=>p?.data?.disponivel!==false);
 const matched=active.map(p=>({id:p.id,entry:manifest.entries.find(x=>x.source===p.data?.image)}));
 const eligible=matched.filter(x=>x.entry&&SHA.test(x.entry.sha256)&&Number.isSafeInteger(x.entry.bytes)&&x.entry.bytes>=20&&x.entry.bytes<=640*1024);
 const sample=[];
 for(const id of ['apruma','combo-4-uai','coca-1l']){const row=eligible.find(x=>x.id===id);if(row)sample.push(row);}
 for(const row of eligible){if(sample.length>=3)break;if(!sample.includes(row))sample.push(row);}
 const report={checkedAt:new Date().toISOString(),active:active.length,manifestMatched:eligible.length,unmatched:matched.filter(x=>!eligible.includes(x)).map(x=>String(x.id).slice(0,80)),samples:[],scope:'three public images, fixed origins, exact SHA-256; not private R2 inventory'};
 for(const {id,entry} of sample){
  const key='catalog/legacy-'+entry.sha256+'.webp';
  const [cdn,site,raw]=await Promise.all([fetchAsset(CDN+'/'+key,entry),fetchAsset(SITE+'/api/public/media/'+key,entry),fetchAsset(RAW+key,entry)]);
  const [warm,cdnRepeat]=await Promise.all([fetchAsset(SITE+'/api/public/media/'+key,entry),fetchAsset(CDN+'/'+key,entry)]);
  report.samples.push({id,cdn,site,raw,warm,cdnRepeat});
 }
 const verifiedEdge=report.samples.flatMap(row=>[row.cdn,row.cdnRepeat]).filter(row=>row.verified);
 report.cacheObservation={scope:"single runner, same public asset twice; not a global hit ratio or Core Web Vitals",verifiedResponses:verifiedEdge.length,hit:verifiedEdge.filter(row=>row.cloudflare==="HIT").length,miss:verifiedEdge.filter(row=>row.cloudflare==="MISS").length,other:verifiedEdge.filter(row=>row.cloudflare&&row.cloudflare!=="HIT"&&row.cloudflare!=="MISS").length,unknown:verifiedEdge.filter(row=>!row.cloudflare).length,matchedAssetBytes:eligible.reduce((sum,row)=>sum+row.entry.bytes,0),sampledBytes:sample.reduce((sum,row)=>sum+row.entry.bytes,0)};
 report.passed=sample.length===3&&eligible.length===active.length&&report.samples.every(x=>x.site.verified&&x.raw.verified&&x.cdn.verified&&x.warm.verified&&x.cdnRepeat.verified&&![x.site,x.cdn,x.warm,x.cdnRepeat].some(row=>row.setCookie));
 fs.mkdirSync('infrastructure-evidence',{recursive:true});fs.writeFileSync('infrastructure-evidence/public-media.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
 if(!report.passed)process.exitCode=2;
}
main().catch(e=>{console.error('PUBLIC_MEDIA_EVIDENCE_UNAVAILABLE',String(e.message).replace(/[^A-Z_]/g,'').slice(0,60));process.exitCode=2;});
