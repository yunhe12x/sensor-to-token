// Serve from the checkout itself, with external resources disabled.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

async function test() {
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'msedge'});
  try {
    const page = await browser.newPage({reducedMotion:'reduce'});
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', e=>errors.push(e.message));
    await page.route('https://**/*', route=>route.abort());
    const url = pathToFileURL(path.join(__dirname,'../index.html')).href;
    const text = selector => page.locator(selector).textContent();
    const fit = async () => assert.equal(await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth), true);
    for (const width of [1440,1024,768,740,431,390,320]) {
      await page.setViewportSize({width,height:850});
      await page.goto(url);
      await page.reload();
      if (width===740 || width===320) await page.click('#theme');
      const missing = await page.evaluate(() => [...document.querySelectorAll('a[href^="#"]')]
        .map(a=>a.hash.slice(1)).filter(id=>!document.getElementById(id)));
      assert.deepEqual(missing,[]);
      await fit();
      assert.equal(await text('#age'),'15 ms');
      await page.click('[data-match="latest"]');
      assert.equal(await text('#age'),'27 ms');
      assert.equal(await text('#spread'),'17 ms');
      await page.click('[data-match="window"]');
      for(const ms of [3,10,11,12,13,15]) {
        await page.locator('#wrist').fill(String(ms));
        assert.equal(await text('#age'),ms>12?'—':(ms+8)+' ms');
        assert.equal(await page.locator('.frame-table .picked').count(),ms>12?0:3);
        assert.match(await text('#alignment-title'), ms>12?/未配对/:ms>10?/过期/:/按时/);
      }
      for(const stage of await page.locator('#arch-paths button').all()) {
        await stage.click();
        assert.equal(await stage.getAttribute('aria-pressed'),'true');
      }
      for (const [i,expect] of ['等待空槽','等待空槽','等待消费完成','可申请复用'].entries()) {
        await page.locator('#slot-steps button').nth(i).click();
        assert.equal(await text('#dma-write'),expect);
      }
      assert.equal(await page.locator('#decoded .mismatch').count(),6);
      assert.deepEqual(await page.locator('#decoded b').allTextContents(),['11','12','13','255','21','22','23','255','31']);
      await page.click('[data-pitch="4"]');
      assert.equal(await page.locator('#decoded .mismatch').count(),0);
      assert.deepEqual(await page.locator('#decoded b').allTextContents(),['11','12','13','21','22','23','31','32','33']);
      for(const available of [0,35,55,75,100]){
        await page.locator('#available').fill(String(available));
        const totals=[75,35].map(t=>String(Math.max(t,available)+25));
        assert.deepEqual(await page.locator('#gate-bars b').allTextContents(),totals);
        assert.ok((await text('#gate-reason')).includes('少 '+(totals[0]-totals[1])+' 个单位'));
      }
      await page.click('[data-bench="tail"]');
      assert.match(await text('#bench-tail .bench-detail'),/超期比例/);
      await page.locator('#deadline').fill('45');
      assert.match(await text('#late-count'),/示例 A 有 20000 \/ 20000/);
      await page.locator('#deadline').fill('155');
      assert.equal((await text('#late-count')).match(/有 0 \/ 20000/g).length,2);
      await fit();
      await page.click('[data-bench="timeline"]');
      await page.locator('.lab-switch input').uncheck();
      for(let i=0;i<4;i++) await page.click('.lab-next');
      assert.equal(await text('.lab-status h4'),'背压到达入口');
      assert.equal(await page.locator('.lab-output div span:not(.lab-empty)').count(),0);
      await page.locator('.lab-switch input').check();
      for(let i=0;i<6;i++) await page.click('.lab-next');
      assert.equal(await text('.lab-output div'),'#1#2#3#4#5#6');
      await fit();
      await page.click('#lab-nccl');
      for(let i=0;i<6;i++) await page.click('.lab-next');
      for(const rank of await page.locator('.lab-rank').all()) {
        assert.deepEqual(await rank.locator('.lab-chunk b').allTextContents(),['104','108','112','116']);
      }
      await fit();
      await page.goto(url+'#streaming');
      await page.locator('#streaming[open]').waitFor();
      await fit();
      console.log('PASS '+width);
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}
test().catch(e=>{console.error(e);process.exitCode=1;});
