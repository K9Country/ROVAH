import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { lookup, resolveCname, resolveNs } from 'node:dns/promises';
await import('../storefront/build.mjs');
const {guides, treatLimit} = await import('../storefront/guides.mjs');
const dist = new URL('../storefront/dist/', import.meta.url);
const types = {html:'text/html; charset=utf-8',css:'text/css',webp:'image/webp',png:'image/png',xml:'application/xml',txt:'text/plain'};
const endpoint = 'https://xdlhhqinkirmvhgmxeku.supabase.co/functions/v1/storefront-catalog';
const server = createServer(async (req,res) => {
  const file = req.url.replace(/[?#].*/,'').replace(/^\//,'').replace(/(^|\/)$/,'$1index.html');
  try { res.writeHead(200,{'Content-Type':types[file.split('.').pop()] ?? 'application/octet-stream'}).end(await readFile(new URL(file,dist))); }
  catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({channel:'chrome'});
const errors = [];
const observe = page => page.on('pageerror', e => errors.push(e.message)).on('console', m => { if (/Content Security Policy/.test(m.text())) errors.push(m.text()); });
const sample = (name,department_slug='toys-enrichment') => ({name,manufacturer:'Test brand',department_slug});
try {
  // WSAVA's printed treat limits: 2, 4, 6 and 45 kg.
  assert.deepEqual([2,4,6,45].map(kg => treatLimit(kg * 2.20462)),[14,24,32,146]);
  const map = await (await fetch(origin+'/sitemap.xml')).text();
  const urls = [...map.matchAll(/<loc>https:\/\/[^/]+([^<]*)<\/loc>/g)].map(m=>m[1]);
  assert.equal(urls.length,guides.length+3);
  const targets = new Map(), titles = new Set();
  const linked = html => [...html.matchAll(/(?:href|src)="(\/[^"]*)"/g)].map(m=>m[1]);
  for (const url of [...urls,'/+not-found.html']) {
    const res = await fetch(origin+url);
    assert.equal(res.status,200,url);
    const html = await res.text();
    linked(html).forEach(l=>targets.set(l,url));
    if (url === '/' || url.startsWith('/+')) continue;
    assert.ok(html.includes('rel="canonical" href="https://rovah-commerce.expo.app'+url+'"'),url);
    JSON.parse(html.match(/ld\+json">(.*?)<\/script>/)[1]);
    titles.add(html.match(/<title>(.*?)<\/title>/)[1]);
  }
  assert.equal(titles.size,urls.length-1,'Page titles must be unique');
  const homeHtml = await (await fetch(origin+'/')).text();
  for (const [link,from] of targets) {
    const [path,hash] = link.split('#');
    assert.equal((await fetch(origin+path)).status,200,'Broken link '+link+' on '+from);
    if (hash && !hash.startsWith('category/')) assert.ok(homeHtml.includes('id="'+hash+'"'),'Missing section '+link);
  }
  assert.ok(homeHtml.length < 120_000,'The home page grew past 120 KB');
  await Promise.all([390,1440].map(async width => {
    const page = await browser.newPage({viewport:{width,height:900}});
    observe(page);
    for (const url of urls.slice(1)) {
      await page.goto(origin+url);
      assert.equal(await page.locator('h1').count(),1);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow at '+width+' '+url);
      assert.ok(await page.evaluate(()=>getComputedStyle(document.querySelector('.hero')).backgroundColor==='rgb(38, 58, 36)' && document.querySelector('header img').naturalWidth>0),'Styles or images missing '+url);
      for (const source of await page.locator('sup a').evaluateAll(a=>a.map(x=>x.hash))) assert.equal(await page.locator(source).count(),1);
    }
    await page.goto(origin+'/guides/collars-harnesses/');
    await page.locator('a.cta').click();
    await page.waitForFunction(()=>document.title.startsWith('Collars & Harnesses'));
    await page.locator('#department a[href="/guides/collars-harnesses/"]').click();
    await page.waitForURL(origin+'/guides/collars-harnesses/');
    console.log(width,urls.length-1,'guide pages, sources and department links passed');
    await page.close();
  }));
  console.log(targets.size,'internal links resolve. Home page',Math.round(homeHtml.length/1024),'KB');
  await Promise.all([390,1440].map(async width => {
    const page = await browser.newPage({viewport:{width,height:900}});
    observe(page);
    page.setDefaultTimeout(6000);
    await page.route(endpoint,route=>route.fulfill({json:{products:[],checkout_enabled:false}}));
    await page.goto(origin);
    assert.equal(await page.locator('#filters button').count(),11);
    assert.equal(await page.locator('.home-shelf').count(),3);
    const noOverflow = async () => assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow at '+width+' '+page.url());
    await noOverflow();
    const search = page.locator('#shopQuery');
    await search.fill('puzzle toys');
    await page.locator('#matchList a').filter({hasText:'Puzzle Toys'}).click();
    await page.waitForFunction(()=>document.querySelector('#type')?.selectedOptions[0]?.text==='Puzzle Toys');
    assert.equal(await page.locator('#deptGrid article').count(),1);
    await page.locator('.crumb a').click();
    await search.waitFor();
    await search.fill('no_such_product_9862');
    await page.getByText('No matches.',{exact:false}).waitFor();
    await page.locator('#clearShop').click();
    assert.equal(await page.locator('#shopMatches').isVisible(),false);
    await search.fill('Travel');
    await noOverflow();
    await search.press('Escape');
    const next = page.locator('#homeShelves .rovah-arrow.next').first();
    if (await next.isEnabled()) {
      await next.click();
      await page.waitForFunction(()=>document.querySelector('.home-shelf').scrollLeft>0);
    }
    await page.locator('.home-card',{has:page.locator('strong',{hasText:/^Harnesses$/})}).click();
    await page.waitForFunction(()=>document.querySelector('#type')?.selectedOptions[0]?.text==='Harnesses');
    assert.ok(page.url().endsWith('#category/3/2'));
    for (let i=0;i<11;i++) {
      await page.goto(origin+'/#category/'+i);
      await page.waitForFunction(i=>document.title.endsWith(' | ROVAH') && document.title.startsWith(document.querySelectorAll('#filters button')[i].dataset.cat),i);
      await page.getByText('Products are under review.',{exact:false}).waitFor();
      assert.equal(await page.locator('#liveGrid article').count(),0);
      assert.equal(await page.locator('#reviewResources').isVisible(),false);
      assert.equal(await page.locator('#department select:disabled').count(),0);
      await noOverflow();
      await page.locator('.subnav button').first().click();
      assert.equal(await page.locator('#deptGrid article').count(),1);
      await page.locator('#resetFilters').click();
      assert.ok(await page.locator('#deptGrid article').count()>1);
    }
    await page.locator('[data-save]').first().click();
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.save),'0','Saving lost keyboard focus');
    await page.goto(origin+'/#category/0');
    await page.waitForFunction(()=>document.title.startsWith('Food'));
    await page.locator('#savedButton').click();
    await page.locator('#shoppingPanel a').click();
    await page.waitForFunction(()=>document.title.startsWith('Health &') && document.querySelector('#type').value==='0');
    await page.locator('a[href="#privacy"]').click();
    await page.waitForFunction(()=>Math.abs(document.querySelector('#privacy').getBoundingClientRect().top)<innerHeight);
    assert.ok(await page.locator('#cart button[disabled]').isDisabled());
    console.log(width,'11 routes, empty states, type filters, saved jump, privacy, cart passed');
    await page.close();
  }));
  const page=await browser.newPage();
  observe(page);
  let attempt=0;
  await page.route(endpoint,route=>{
    attempt++;
    if(attempt===1) return route.fulfill({status:503,json:{error:'offline'}});
    if(attempt===2) return route.fulfill({json:{products:[null],checkout_enabled:false}});
    // Never render a feed that enables checkout, even if the product looks valid.
    if(attempt===3) return route.fulfill({json:{products:[sample('Unexpected')],checkout_enabled:true}});
    if(attempt===4) return route.fulfill({json:{products:[sample('Missing flag')]}});
    return route.fulfill({json:{products:[sample('Zebra'),{...sample('Alpha'),price_cents:1234,description:'<b>Plain text</b>',image_url:'http://invalid.example/image',channel:'affiliate'},sample('Other','beds-comfort')],checkout_enabled:false}});
  });
  await page.goto(origin+'/#category/2');
  for(let i=0;i<4;i++) {
    const retry=page.getByRole('button',{name:'Try again'});
    await retry.waitFor();
    assert.equal(await page.locator('#liveGrid article').count(),0);
    await retry.click();
  }
  console.log('Rejected errors, malformed products and true or missing checkout flags');
  await page.getByText('2 approved products').waitFor();
  await page.selectOption('#sort','az');
  assert.deepEqual(await page.locator('#liveGrid h3').allTextContents(),['Alpha','Zebra']);
  await page.selectOption('#sort','za');
  assert.deepEqual(await page.locator('#liveGrid h3').allTextContents(),['Zebra','Alpha']);
  await page.fill('#globalQuery','alpha');
  await page.press('#globalQuery','Enter');
  await page.getByText('1 approved product').waitFor();
  assert.equal(await page.locator('#liveGrid button:enabled').count(),0);
  await page.locator('.crumb a').click();
  await page.fill('#shopQuery','test brand alpha');
  await page.press('#shopQuery','Enter');
  await page.keyboard.press('Enter');
  await page.getByText('1 approved product').waitFor();
  assert.equal(await page.locator('#globalQuery').inputValue(),'Alpha');
  assert.equal(await page.locator('#liveGrid strong').textContent(),'$12.34');
  await page.locator('#liveGrid summary').click();
  assert.equal(await page.locator('#liveGrid details p').textContent(),'<b>Plain text</b>');
  assert.equal(await page.locator('#liveGrid img,#liveGrid b,#liveGrid a,#liveGrid button:enabled').count(),0);
  console.log('Shop search, guide and approved item jumps, price, plain text details and inactive referral checks passed');
  const partner=await browser.newPage();
  observe(partner);
  let links=true;
  const deal=(name,manufacturer,price_cents,destination_url,channel='affiliate')=>({...sample(name),manufacturer,price_cents,destination_url,channel});
  await partner.route(endpoint,route=>route.fulfill({json:{checkout_enabled:false,affiliate_links_enabled:links,products:[
    deal('Rope','Brand B',2000,'https://partner.example/rope'),
    deal('Ball','Brand A',500,'javascript:alert(1)'),
    deal('Kong','Brand A',null,'https://user:pass@partner.example/'),
    deal('Tug','Brand A',900,'https://supplier.example/',  'dropship')]}}));
  await partner.goto(origin+'/#category/2');
  await partner.getByText('4 approved products').waitFor();
  const buy=partner.locator('#liveGrid a');
  assert.equal(await buy.count(),1,'Only a safe affiliate URL may become a link');
  assert.equal(await buy.getAttribute('href'),'https://partner.example/rope');
  assert.equal(await buy.getAttribute('rel'),'sponsored noopener');
  // Rakuten's rule for paid links: starts with "Disclosure:", colored, not lighter or smaller than the main text, no scrolling needed.
  const luminance=c=>c.match(/\d+/g).slice(0,3).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
  const notice=partner.locator('#paidNotice');
  for(const viewport of [{width:390,height:664},{width:1440,height:900}]) {
    await partner.setViewportSize(viewport);
    await partner.evaluate(()=>scrollTo(0,0));
    const box=await notice.boundingBox();
    assert.ok(box.y>=0 && box.y+box.height<=viewport.height,'Disclosure needs scrolling at '+viewport.width);
    for(const node of [notice,buy.locator('xpath=ancestor::article').locator('.disclosure')]) {
      assert.match(await node.textContent(),/^Disclosure:.*may earn a commission/);
      const [style,main]=await node.evaluate(n=>[n,document.body].map(e=>({color:getComputedStyle(e).color,size:parseFloat(getComputedStyle(e).fontSize)})));
      const rgb=style.color.match(/\d+/g).map(Number);
      assert.ok(Math.max(...rgb)-Math.min(...rgb)>60,'Disclosure must be colored');
      assert.ok(style.size>=main.size && luminance(style.color)<=luminance(main.color),'Disclosure is smaller or lighter than the main text');
    }
  }
  await partner.goto(origin+'/#category/5');
  await partner.getByText('Products are under review.',{exact:false}).waitFor();
  assert.equal(await notice.isVisible(),false,'No paid links here, so no notice');
  await partner.goto(origin+'/#category/2');
  await partner.getByText('4 approved products').waitFor();
  const names=()=>partner.locator('#liveGrid h3').allTextContents();
  await partner.selectOption('#sort','low');
  assert.deepEqual(await names(),['Ball','Tug','Rope','Kong']);
  await partner.selectOption('#sort','high');
  assert.deepEqual(await names(),['Rope','Tug','Ball','Kong']);
  await partner.selectOption('#brand','Brand B');
  assert.deepEqual(await names(),['Rope']);
  await partner.locator('#resetFilters').click();
  assert.equal((await names()).length,4);
  links=false;
  await partner.reload();
  await partner.getByText('4 approved products').waitFor();
  assert.equal(await partner.locator('#liveGrid a').count(),0,'Links must stay off without the server flag');
  assert.equal(await notice.isVisible(),false);
  console.log('Partner links, disclosure, unsafe URLs, brand filter and price sort passed');
  assert.deepEqual(errors,[]);
  console.log('Error recovery, malformed data, department isolation, search, sorting, disabled purchases passed');
  try {
    console.log('DNS nameservers',await resolveNs('rovah.dog').catch(e=>e.code));
    console.log('Shop CNAME',await resolveCname('shop.rovah.dog').catch(e=>e.code));
    await lookup('shop.rovah.dog');
    const r=await fetch('https://shop.rovah.dog/',{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(8000)});
    console.log('Shop HTTPS status',r.status);
  } catch (e) { console.log('Shop hostname check:',e.cause?.code??e.code??e.message); }
  const preflight=await fetch(endpoint,{method:'OPTIONS',headers:{Origin:'https://shop.rovah.dog','Access-Control-Request-Method':'GET'}});
  assert.ok(preflight.ok);
  assert.ok(['*','https://shop.rovah.dog'].includes(preflight.headers.get('access-control-allow-origin')));
  assert.match(preflight.headers.get('access-control-allow-methods'),/GET/);
  console.log('GET preflight passed for the proposed shop origin');
  const live=await browser.newPage();
  observe(live);
  const response=live.waitForResponse(endpoint,{timeout:18000});
  await live.goto(origin+'/#category/0');
  const res=await response;
  assert.equal(res.status(),200);
  const json=await res.json();
  assert.equal(json.checkout_enabled,false);
  assert.ok(Array.isArray(json.products));
  await live.waitForFunction(()=>/approved product|under review/.test(document.querySelector('#liveStatus').textContent));
  assert.equal(await live.locator('#liveGrid article').count(),json.products.filter(p=>p.department_slug==='food-nutrition').length);
  const slugs=['food-nutrition','healthy-treats-chews','toys-enrichment','collars-harnesses','flea-tick','beds-comfort','crates-kennels','vitamins-supplements','travel-safety','outdoor-adventure','health-wellness'];
  for (const [i,slug] of slugs.entries()) {
    await live.goto(origin+'/#category/'+i);
    await live.waitForFunction(i=>document.title.startsWith(document.querySelectorAll('#filters button')[i].dataset.cat),i);
    assert.equal(await live.locator('#liveGrid article').count(),json.products.filter(p=>p.department_slug===slug).length);
    assert.equal(await live.locator('#liveGrid button:enabled').count(),0);
  }
  assert.deepEqual(errors,[]);
  console.log('All 11 departments checked against the live response');
  const review=await browser.newPage({viewport:{width:390,height:844}});
  observe(review);
  const fromDisk=review.waitForResponse(endpoint,{timeout:18000});
  await review.goto(new URL('../storefront/index.html',import.meta.url).href);
  assert.equal((await fromDisk).status(),200);
  await review.fill('#shopQuery','Travel Bowls');
  await review.locator('#matchList a').filter({hasText:'Travel Bowls'}).first().click();
  await review.waitForFunction(()=>document.querySelector('#type')?.selectedOptions[0]?.text==='Travel Bowls');
  await review.waitForFunction(()=>/approved product|under review/.test(document.querySelector('#liveStatus').textContent));
  assert.deepEqual(errors,[]);
  console.log('Local HTML review, live catalog and Travel Bowls navigation passed');
  console.log('Live HTTP',res.status(),'browser CORS passed. Offers:',json.products.length,'Checkout:',json.checkout_enabled);
} finally {
  await browser.close();
  server.close();
}
