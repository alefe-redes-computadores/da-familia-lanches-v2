const {chromium,devices}=require('playwright');const port=process.argv[2];
(async()=>{const b=await chromium.launch();for(const path of ['/','/admin','/acompanhar']){const runs=[];for(let i=0;i<5;i++){const c=await b.newContext({...devices['Pixel 7']});const p=await c.newPage();
await p.addInitScript(()=>{window.__lcp=0;new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true})});
await p.goto('http://127.0.0.1:'+port+path,{waitUntil:'load'});await p.waitForTimeout(2500);
runs.push(await p.evaluate(()=>{const n=performance.getEntriesByType('navigation')[0];return [Math.round(n.domContentLoadedEventEnd),Math.round(window.__lcp),Math.round(performance.getEntriesByType('resource').reduce((s,r)=>s+r.encodedBodySize,n.encodedBodySize)/1024)]}));await c.close();}
const med=k=>runs.map(r=>r[k]).sort((a,b)=>a-b)[2];console.log('MED',path,'dcl',med(0),'lcp',med(1),'kb',med(2));}
await b.close()})().catch(e=>{console.log('FAIL',e.message.split('\n')[0]);process.exit(1)});
