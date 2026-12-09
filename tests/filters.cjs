// Run against a served checkout with Playwright and Chromium installed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {gunzipSync} = require('node:zlib');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..');
const catalog = JSON.parse(gunzipSync(fs.readFileSync(path.join(root,'data/registrations.gz'))));
const registry = new Map(catalog.products.map(p=>[p.id,p]));
const products = catalog.products;
const base = process.env.FINDER_URL || 'http://127.0.0.1:8000/';
const number = async locator=>Number((await locator.textContent()).match(/[\d,]+/)[0].replaceAll(',',''));

async function checkCatalog(page) {
  const count = ()=>number(page.locator('#registry-count'));
  await page.waitForFunction(()=>document.querySelector('.product-open') && document.querySelector('#catalog-state').options.length>50);
  await page.click('#advanced summary');
  const categories = p=>p.kind==='DP' ? registry.get(p.id.split('-').slice(0,2).join('-'))?.cats || [] : p.cats;
  for (const id of ['category-query','tech-query','kind-query']) {
    const options=await page.locator('#'+id+' option').evaluateAll(nodes=>nodes.map(x=>x.value));
    for (const value of options.filter(Boolean)) {
      await page.selectOption('#'+id,value);
      const expected=products.filter(p=>{
        if (id==='tech-query') return value==='missing' ? !p.tech : p.tech===value;
        if (id==='kind-query') return p.kind===value;
        const cats=categories(p);
        if (value==='missing') return !cats.length;
        if (value.startsWith('family:')) return cats.some(c=>c.includes(value.slice(7).toUpperCase()));
        return cats.includes(value);
      });
      assert.equal(await count(),expected.length,id+' '+value);
    }
    await page.selectOption('#'+id,'');
  }
  await page.selectOption('#catalog-state','WI');
  const wi=products.filter(p=>p.kind==='SLN' && p.id.startsWith('WI'));
  assert.equal(await count(),wi.length);
  assert.ok((await page.locator('.product-open').evaluateAll(ns=>ns.map(n=>n.dataset.productId))).every(id=>id.startsWith('WI')));
  await page.check('#include-federal');
  assert.equal(await count(),wi.length+products.filter(p=>p.kind!=='SLN').length);
  await page.selectOption('#kind-query','SLN');assert.equal(await count(),wi.length);
  await page.click('#clear-all');assert.equal(await count(),products.length);
  await page.fill('#product-query','EPA Reg. No. 007969-00197');assert.equal(await count(),1);
  await page.fill('#product-query','boscalid endura');assert.ok(await count()>0);
  assert.ok(await page.locator('[data-product-id="7969-197"]').count());
  await page.fill('#product-query','7969-197');
  await page.fill('#site-query','soy beans');await page.fill('#pest-query','white mold');
  await page.selectOption('#category-query','family:fungicide');assert.equal(await count(),1);
  const download=page.waitForEvent('download');await page.click('#export-reg');
  assert.match(fs.readFileSync(await (await download).path(),'utf8'),/7969-197/);
  await page.fill('#pest-query','unmatchedpest');assert.equal(await count(),0);
  assert.ok(await page.locator('#export-reg').isDisabled());
  await page.click('#clear-all');await page.fill('#site-query','apple');
  const samples=await page.locator('.site-sample').allTextContents();
  assert.ok(samples.length);assert.ok(samples.every(text=>!(/pineapple|crabapple/i.test(text))));
  await page.fill('#site-query','SOYBEANS (SEED TREATMENT)');
  assert.ok((await page.locator('.site-sample').allTextContents()).every(text=>text==='SOYBEANS (SEED TREATMENT)'));
  await page.click('#clear-all');
}

async function checkFoliar(page) {
  await page.click('#tab-foliar');
  const crops=await page.locator('#foliar-data').evaluate(n=>JSON.parse(n.textContent).crops);
  const count=()=>number(page.locator('#count'));
  for (const [crop,table] of Object.entries(crops)) {
    await page.selectOption('#crop',crop);
    for (const id of Object.keys(table.diseases)) {
      await page.selectOption('#disease',id);await page.uncheck('#include-unrated');
      assert.equal(await count(),table.products.filter(p=>p.ratings[id] && !['U','NL'].includes(p.ratings[id])).length,crop+' '+table.diseases[id]);
      await page.check('#include-unrated');
      assert.equal(await count(),table.products.filter(p=>p.ratings[id]).length);
    }
    await page.selectOption('#disease','');
    for (const g of new Set(table.products.flatMap(p=>p.frac.split(', ')))) {
      await page.selectOption('#frac',g);
      assert.equal(await count(),table.products.filter(p=>p.frac.split(', ').includes(g)).length);
    }
    await page.selectOption('#frac','');
  }
  await page.click('#clear-foliar');await page.selectOption('#disease',{label:'White mold'});
  await page.fill('#query','boscalid Endura');await page.selectOption('#frac','7');assert.equal(await count(),1);
  await page.selectOption('#foliar-state','ND');assert.equal(await count(),1);
  await page.selectOption('#foliar-state','CA');assert.equal(await count(),0);assert.doesNotMatch(await page.locator('#regional-trials').innerText(),/Eight-state/);
  await page.check('#include-national');assert.equal(await count(),1);
  await page.selectOption('#crop','Corn');assert.equal(await page.inputValue('#query'),'boscalid Endura');assert.equal(await page.inputValue('#frac'),'7');
  await page.click('#clear-foliar');assert.equal(await count(),crops.Soybean.products.length);
}

async function checkResearch(page) {
  await page.click('#tab-research');
  const options=await page.locator('#research-type option').evaluateAll(ns=>ns.map(n=>n.value));
  for (const kind of options) {
    await page.selectOption('#research-type',kind);
    assert.ok(await number(page.locator('#research-count'))>0,kind);
    await page.fill('#research-query','unmatchedresearchterm');assert.equal(await number(page.locator('#research-count')),0);
    await page.fill('#research-query','');
  }
  await page.click('#clear-research');await page.selectOption('#research-state','CA');
  await page.fill('#research-query','lettuce');assert.ok(await number(page.locator('#research-count'))>0);
  await page.locator('#research-breakdown button').filter({hasText:'Regional Extension handbook'}).click();
  assert.match(await page.locator('#research-items').innerText(),/California/);
  await page.click('#clear-research');assert.equal(await page.inputValue('#research-state'),'');
  await page.click('#research-next');assert.match(await page.locator('#research-page').innerText(),/Page 2 /);
  await page.fill('#research-query','soybean');assert.match(await page.locator('#research-page').innerText(),/Page 1 /);
}

async function checkSeedEditions(page) {
  await page.click('#tab-seed');
  const v2=page.frameLocator('#v2-frame');
  await v2.locator('#count').waitFor();
  const v2Total=await number(v2.locator('#count'));
  for (const id of ['crop','ingredient-filter','purpose','frac','irac','manufacturer','technology','signal','rup']) {
    await v2.locator('#'+id).click();
    const options=v2.locator('[role=option]:visible');
    const labels=await options.allTextContents();
    const i=labels.findIndex(label=>{
      const match=label.match(/\(([\d,]+)\)\s*$/);
      return match && +match[1].replaceAll(',','')>0 && +match[1].replaceAll(',','')<v2Total && !label.startsWith('All ');
    });
    assert.ok(i>=0,'seed options for '+id+': '+labels.slice(0,4).join(', '));
    await options.nth(i).click();
    if (await options.count()) await page.keyboard.press('Escape');
    const expected=Number(labels[i].match(/\(([\d,]+)\)\s*$/)[1].replaceAll(',',''));
    assert.equal(await number(v2.locator('#count')),expected,'v2 '+id);
    await v2.locator('#reset').click();
    assert.equal(await number(v2.locator('#count')),v2Total,'v2 reset '+id);
  }
  await v2.locator('#hide-distributors').check();
  assert.ok(await number(v2.locator('#count'))<v2Total);
  await v2.locator('#query').fill('100-1508');
  assert.equal(await number(v2.locator('#count')),1);
  await v2.locator('#reset').click();
  await page.selectOption('#seed-edition','original');
  const old=page.frameLocator('#seed-frame');await old.locator('.product').first().waitFor();
  const total=await number(old.locator('#count'));
  if (!await old.locator('#filters').isVisible()) await old.locator('#mobile-filter').click();
  for (const summary of await old.locator('#filters details > summary').all()) {
    if (!await summary.evaluate(n=>n.parentElement.open)) await summary.click();
  }
  for (const id of ['purpose','technology','frac','irac','signal','rup','manufacturer','quality']) {
    await old.locator('#'+id).selectOption({index:1});
    const count=await number(old.locator('#count'));
    assert.ok(count>0 && count<total,'original '+id+' returned '+count);
    await old.locator('#reset').click();assert.equal(await number(old.locator('#count')),total);
  }
  await old.locator('.site-picker summary').click();
  await old.locator('#site-options input').first().check();
  assert.ok(await number(old.locator('#count'))<total);
  await old.locator('#purpose').selectOption({label:'Fungicide'});
  assert.ok(await number(old.locator('#count'))>0 && await number(old.locator('#count'))<total);
  await old.locator('#reset').click();
  await old.locator('#start').fill('2010-01-01');await old.locator('#end').fill('2019-12-31');
  const span=await number(old.locator('#count'));assert.ok(span>0 && span<total);
  await old.locator('#start').fill('2020-01-01');assert.match(await old.locator('#count').innerText(),/Check your dates/i);
  await old.locator('#reset').click();await old.locator('#query').fill('100-1508');assert.equal(await number(old.locator('#count')),1);
}

(async()=>{
  const browser=await chromium.launch();
  try {
    const page=await browser.newPage({viewport:{width:1280,height:900},acceptDownloads:true,offline:base.startsWith('file:')});
    // Test the seed editions packaged in this release even when upstream publishes a new catalog.
    await page.route(/^https?:/,route=>new URL(route.request().url()).origin===new URL(base).origin ?
      route.continue() : route.abort());
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base);
    await checkCatalog(page);await checkFoliar(page);await checkResearch(page);await checkSeedEditions(page);
    assert.deepEqual(errors,[]);console.log('All four tabs and both seed editions passed their filter checks.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
