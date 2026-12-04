'use strict';
// Independent R2-only verification. No Firebase credential or API access.
const a=require('node:assert/strict'),crypto=require('node:crypto');
const ROOT='/opt/dfl-private-backup-r4/';
const KEY=/^backups\/dfl\/manifests\/[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}\.dflbkp$/;
const DATA=/^backups\/dfl\/[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}\.dflbkp$/;
const DOCROOT='projects/da-familia-lanches/databases/(default)/documents/';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
async function verify(manifest,restore,now=Date.now()){
 a(KEY.test(manifest));const m=await restore(manifest);let lines;
 try{a(m.length<=262144);lines=m.toString('utf8').split('\n');}finally{m.fill(0);}
 a.equal(lines.pop(),'');a.equal(lines.shift(),'# DFL_FIRESTORE_BACKUP_V1');
 const rt=lines.shift();a(/^# READ_TIME \d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(rt));
 const readTime=rt.slice(12),age=now-Date.parse(readTime);a(age>=0&&age<=24*3600000);
 const counts=lines.shift();a(/^# COUNTS \d+ \d+ \d+ \d+$/.test(counts));
 const [documents,missing,collections,estimated_reads]=counts.slice(9).split(' ').map(Number);
 a([documents,missing,collections,estimated_reads].every(Number.isSafeInteger));a(documents+missing<=estimated_reads&&estimated_reads<=10000);
 a.equal(lines.pop(),'# COMPLETE');a(lines.length>0&&lines.length<=128);
 let bytes=0,header,footer,nd=0,nm=0;const paths=new Set(),keys=new Set(),cols=new Set(),parents=new Set();
 for(let i=0;i<lines.length;i++){
  const f=lines[i].split('\t');a(f.length===6&&f[0]==='data'&&f[1]==='firestore.ndjson'&&f[2]===String(i)&&/^[1-9][0-9]*$/.test(f[3])&&/^[a-f0-9]{64}$/.test(f[4])&&DATA.test(f[5])&&!keys.has(f[5]));
  const size=Number(f[3]);a(size<=8388608);bytes+=size;a(bytes<=134217728);keys.add(f[5]);
  const b=await restore(f[5]);
  try{
   a.equal(b.length,size);a.equal(sha(b),f[4]);const rows=b.toString('utf8').split('\n');a.equal(rows.pop(),'');
   for(const line of rows){const r=JSON.parse(line);a(!footer);
    if(!header){a(r.kind==='header'&&r.format==='DFL_FIRESTORE_REST_V1'&&r.root===DOCROOT.slice(0,-1)&&r.readTime===readTime);header=r;continue;}
    if(r.kind==='footer'){footer=r;continue;}
    const d=r.document,n=r.kind==='missing'?r.name:d?.name;a(typeof n==='string'&&n.startsWith(DOCROOT)&&!paths.has(n));
    const p=n.slice(DOCROOT.length).split('/');a(p.length>=2&&p.length%2===0&&p.every(x=>x&&x!=='.'&&x!=='..'&&!x.includes('\0')));
    paths.add(n);cols.add(p.slice(0,-1).join('/'));if(p.length>2)parents.add(DOCROOT+p.slice(0,-2).join('/'));
    if(r.kind==='missing'){a(!d);nm++;}else{a(r.kind==='document'&&typeof d.createTime==='string'&&typeof d.updateTime==='string'&&Number.isFinite(Date.parse(d.createTime))&&Number.isFinite(Date.parse(d.updateTime)));nd++;}
   }
  }finally{b.fill(0);}
 }
 a(header&&footer);a.equal(nd,documents);a.equal(nm,missing);a([...parents].every(x=>paths.has(x)));
 for(const [k,v] of Object.entries({documents,missing,collections,estimated_reads,readTime}))a.equal(footer[k],v);
 a(cols.size<=collections);return {documents,missing,collections,estimated_reads,readTime,bytes,blocks:lines.length};
}
async function selftest(){
 const t='2026-12-03T00:00:00.000Z',now=Date.parse(t)+1000;
 const k='backups/dfl/20261203T000000Z-'+'a'.repeat(64)+'.dflbkp',m='backups/dfl/manifests/20261203T000000Z-'+'b'.repeat(64)+'.dflbkp';
 const r={documents:1,missing:1,collections:2,estimated_reads:5,readTime:t};
 const rows=[{kind:'header',format:'DFL_FIRESTORE_REST_V1',root:DOCROOT.slice(0,-1),readTime:t},{kind:'missing',name:DOCROOT+'p/a'},{kind:'document',document:{name:DOCROOT+'p/a/c/b',createTime:t,updateTime:t,fields:{integer:{integerValue:'9223372036854775807'}}}},{kind:'footer',...r}];
 const b=Buffer.from(rows.map(x=>JSON.stringify(x)).join('\n')+'\n'),s=Buffer.from(['# DFL_FIRESTORE_BACKUP_V1','# READ_TIME '+t,'# COUNTS 1 1 2 5',['data','firestore.ndjson',0,b.length,sha(b),k].join('\t'),'# COMPLETE',''].join('\n'));
 const get=async x=>Buffer.from(x===m?s:b);
 a.equal((await verify(m,get,now)).documents,1);
 await a.rejects(()=>verify(m,get,now+25*3600000));
 await a.rejects(()=>verify(m,async x=>x===m?Buffer.from(s):Buffer.alloc(b.length),now));
 console.log('DFL_R12_RESTORE_SELFTEST_OK');
}
async function main(){
 if(process.argv[2]==='--self-test')return selftest();
 a.equal(process.argv.length,3);const core=require(ROOT+'dfl-private-backup-r2.cjs'),env=require(ROOT+'dfl-private-backup-envelope.cjs'),key=env.keyFromEnv();
 try{const r=await verify(process.argv[2],k=>core.restore(k,key));console.log(JSON.stringify(r));console.log('DFL_FIRESTORE_RESTORE_VERIFIED_OK manifest='+process.argv[2]);}finally{key.fill(0);}
}
if(require.main===module)main().catch(()=>{console.error('DFL_FIRESTORE_RESTORE_BLOCKED');process.exitCode=1;});
