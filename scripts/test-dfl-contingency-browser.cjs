'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const deps=path.join(process.env.RUNNER_TEMP,'dfl-platform-browser','node_modules');
const {chromium}=require(path.join(deps,'playwright'));
(async()=>{const browser=await chromium.launch({headless:true});try{
 for(const width of [360,390,430]){
  const page=await browser.newPage({viewport:{width,height:850},isMobile:true,hasTouch:true});
  const requests=[];page.on('request',req=>{if(/^https?:/.test(req.url()))requests.push(req.url())});
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(path.resolve('contingency/cloudflare-pages/index.html')).href);
  await page.getByRole('heading',{name:'Cardápio de contingência'}).waitFor();
  assert.equal(await page.locator('article[data-product]').count(),29);
  assert.equal(await page.locator('form,input,script,iframe').count(),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  assert.equal(await page.getByRole('link',{name:'Consultar pelo WhatsApp'}).getAttribute('href').then(x=>x.startsWith('https://wa.me/5534997178336?text=')),true);
  assert.deepEqual(requests,[]);
  fs.mkdirSync('platform-browser-evidence',{recursive:true});await page.screenshot({path:'platform-browser-evidence/contingency-'+width+'.png',fullPage:true});
  await page.close();
  console.log('DFL_CONTINGENCY_OFFLINE_BROWSER_PASS',width);
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
