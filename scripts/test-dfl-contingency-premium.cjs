'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {pathToFileURL} = require('node:url');
const {chromium} = require(path.join(process.env.RUNNER_TEMP, 'dfl-contingency-browser/node_modules/playwright'));
const dir = path.resolve(process.argv[2]);
const evidence = JSON.parse(fs.readFileSync(path.join(dir, 'evidence.json'), 'utf8'));
for (const [name, hash] of Object.entries(evidence.files)) {
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, name))).digest('hex'), hash);
}
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
assert.ok(evidence.products > 0 && evidence.products <= 100);
assert.ok(evidence.htmlBytes <= 3 * 1024 * 1024);
assert.equal((html.match(/<article data-product>/g) || []).length, evidence.products);
assert.doesNotMatch(html, /<(script|form|iframe|input|link)\b/i);
assert.match(fs.readFileSync(path.join(dir, '_headers'), 'utf8'), /frame-ancestors 'none'/);
assert.match(html, /Pedidos e pagamentos são combinados diretamente com a loja pelo WhatsApp/);
assert.doesNotMatch(html, /Cardápio de contingência|Cópia registrada|atendimento manual|Acesso alternativo/);
(async () => {
  const browser = await chromium.launch({headless:true});
  try {
    for (const width of [320,360,390,430,1024]) {
      const page = await browser.newPage({viewport:{width,height:850},isMobile:width<700,hasTouch:width<700});
      const requests = [];
      page.on('request', r => { if (/^https?:/.test(r.url())) requests.push(r.url()); });
      await page.context().setOffline(true);
      await page.goto(pathToFileURL(path.join(dir, 'index.html')).href);
      await page.getByRole('heading',{name:'Nosso cardápio'}).waitFor();
      assert.equal(await page.locator('article[data-product]').count(), evidence.products);
      assert.equal(await page.locator('script,form,iframe,input').count(), 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth<=innerWidth+1), true);
      assert.equal(await page.locator('img').count(), evidence.products+1);
      assert.equal(await page.getByRole('link',{name:'Voltar ao site'}).getAttribute('href'),'https://dafamilialanches.com.br/');
      const labels=await page.getByRole('navigation',{name:'Categorias'}).getByRole('link').allTextContents();
      assert.equal(new Set(labels).size,labels.length);
      assert.equal(await page.locator('article img').first().evaluate(img=>Math.abs(img.clientWidth-img.clientHeight)<=1),true);
      assert.ok(await page.locator('.hero').evaluate(el=>el.clientHeight<230));
      const decoded = await page.locator('img').evaluateAll(async imgs => {
        await Promise.all(imgs.map(async img => { img.loading='eager'; await img.decode(); }));
        return imgs.every(img=>img.naturalWidth>0 && img.src.startsWith('data:image/'));
      });
      assert.equal(decoded,true);
      const cta=page.getByRole('link',{name:'Pedir pelo WhatsApp'});
      assert.ok(await cta.isVisible());
      assert.match(await cta.getAttribute('href'), /^https:\/\/wa\.me\/5534997178336\?text=/);
      const external=await page.locator('a[href^="https:"]').count();
      assert.equal(external,2);
      const first=page.getByRole('navigation',{name:'Categorias'}).getByRole('link').first();
      const anchor=await first.getAttribute('href');
      await first.click();
      assert.equal(await page.evaluate(()=>location.hash),anchor);
      assert.deepEqual(requests,[]);
      if(width===390||width===1024) {
        await page.evaluate(()=>window.scrollTo(0,0));
        await page.screenshot({path:path.join(dir,'preview-'+width+'.png')});
      }
      await page.close();
      console.log('DFL_CONTINGENCY_PREMIUM_OFFLINE_PASS',width);
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
