const fs=require('fs');const path=require('path');let n=0;
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?(p.includes(`${path.sep}admin`)?[]:walk(p)):p.endsWith('.css')?[p]:[]});
for(const f of walk('src')){const s=fs.readFileSync(f,'utf8');
 const bad=[...s.matchAll(/font-size:\s*(\d*\.?\d+)px/g)].filter(m=>parseFloat(m[1])<12).map(m=>m[0]);
 const bad2=[...s.matchAll(/font:\s*(?:(?:italic|normal|bold|\d{3})\s+)*(\d*\.?\d+)px(?=\/|\s)/g)].filter(m=>parseFloat(m[1])<12).map(m=>m[0]);
 if(bad.length||bad2.length){console.error('FALHOU: texto menor que 12px em',f,[...bad,...bad2].slice(0,5));process.exit(1)}n++}
console.log(`A11Y-TEXTO-CLIENTE — ${n} arquivos de estilo do cliente OK (nenhum texto abaixo de 12px)`);
