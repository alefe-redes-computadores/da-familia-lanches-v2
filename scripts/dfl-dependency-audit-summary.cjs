'use strict';
const fs=require('node:fs');
const raw=JSON.parse(fs.readFileSync('infrastructure-evidence/npm-audit.json','utf8'));
if(raw.error||!raw.metadata?.vulnerabilities||!raw.vulnerabilities){console.error('DEPENDENCY_AUDIT_UNAVAILABLE');process.exitCode=2;}
else{
 const totals=raw.metadata.vulnerabilities;
 const findings=Object.entries(raw.vulnerabilities).filter(([,v])=>['high','critical'].includes(v.severity)).map(([name,v])=>({name,severity:v.severity,direct:v.isDirect,range:v.range,fixAvailable:v.fixAvailable,advisories:v.via.filter(x=>typeof x==='object').map(x=>({title:x.title,url:x.url,range:x.range}))}));
 console.log(JSON.stringify({scope:'production dependencies',totals,findings},null,2));
 if(totals.high>0||totals.critical>0)process.exitCode=1;
}
