// Builds the hosted shop into dist/: node build.mjs
// index.html stays one self-contained file you can open from disk. The hosted copy loads images as files.
import {createHash} from 'node:crypto';
import {cpSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {checked, guides, makers, treatLimit, usa} from './guides.mjs';

// shortcut: Expo address until shop.rovah.dog has HTTPS, change this one line when the domain works.
const site = 'https://rovah-commerce.expo.app';
const here = path => new URL(path, import.meta.url);
const out = (path, body) => {
  const file = here('./dist/' + path);
  mkdirSync(new URL('./', file), {recursive:true});
  writeFileSync(file, body);
};
// Expo serves /x/ from x/index.html and /x from x.html, so write both. The canonical link names the slash form.
const outPage = (url, body) => { out(url.slice(1) + 'index.html', body); out(url.slice(1,-1) + '.html', body); };
const esc = t => t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
const today = new Date(checked + 'T12:00:00Z').toLocaleDateString('en-US',{dateStyle:'long',timeZone:'UTC'});
const path = g => g === usa ? '/made-in-usa/' : `/guides/${g.slug}/`;

rmSync(here('./dist'), {recursive:true, force:true});
const source = readFileSync(here('./index.html'),'utf8');
const images = new Map();
let home = source.replace(/data:image\/([a-z]+);base64,([A-Za-z0-9+/=]+)/g, (uri, type, data) => {
  if (!images.has(uri)) {
    const bytes = Buffer.from(data,'base64');
    const file = 'img/' + createHash('sha256').update(bytes).digest('hex').slice(0,12) + '.' + type;
    out(file, bytes);
    images.set(uri, '/' + file);
  }
  return images.get(uri);
});
home = home.replace('img-src data: https:', "img-src 'self' https:").replaceAll('https://shop.rovah.dog/', site + '/');
assert.ok(images.size && !home.includes('base64,'), 'Images were not split out');
assert.ok(home.includes("img-src 'self' https:") && home.includes(`rel="canonical" href="${site}/"`));

const logo = home.match(/<img alt="ROVAH" src="([^"]+)"/)[1];
const icon = home.match(/<link rel="icon" href="([^"]+)"/)[1];
const photos = [...home.match(/const products=(\[\[.*?\]\]);/)[1].matchAll(/"(\/img\/[^"]+)"/g)].map(m => m[1]);
assert.equal(photos.length, guides.length, 'Each guide needs its department picture');
out('index.html', home);
cpSync(here('./guides.css'), here('./dist/guides.css'));

const cite = g => g.body.replace(/\[(\d+)\]/g, (_, n) => {
  assert.ok(g.sources[n - 1], g.slug + ' cites missing source ' + n);
  return `<sup><a href="#source-${n}" aria-label="Source ${n}">[${n}]</a></sup>`;
});
const makerTable = rows => `<div class="scroll makers"><table class="stack"><thead><tr><th>Brand</th><th>What the brand says</th><th>What we would still ask</th></tr></thead><tbody>${rows.map(m =>
  `<tr><td><strong>${esc(m.name)}</strong><br>${esc(m.makes)}</td><td data-label="What the brand says">${esc(m.says)} <a href="${esc(m.url)}" rel="noopener" aria-label="Read the ${esc(m.name)} statement">Read it</a><br><small>${esc(m.type)}</small></td><td data-label="What we would still ask">${esc(m.gap)}</td></tr>`).join('')}</tbody></table></div>`;
const treatTable = `<div class="scroll"><table><thead><tr><th>Dog’s weight</th><th>Most treat calories a day</th></tr></thead><tbody>${[5,10,20,30,40,50,60,80,100].map(p =>
  `<tr><td>${p} lb</td><td>${treatLimit(p)}</td></tr>`).join('')}</tbody></table></div>`;

function page({url, title, desc, photo, crumbs=[], body, article}) {
  const trail = [['Shop','/'], ...crumbs, [title, url]];
  const data = [{'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:trail.map(([name,item],i) => ({'@type':'ListItem',position:i+1,name,item:site+item}))}];
  const org = {'@type':'Organization',name:'ROVAH',url:site+'/'};
  if (article) data.push({'@context':'https://schema.org','@type':'Article',headline:title,description:desc,image:site+photo,datePublished:checked,dateModified:checked,mainEntityOfPage:site+url,author:org,publisher:org});
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | ROVAH</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="description" content="${esc(desc)}">
${url ? `<link rel="canonical" href="${site}${url}"><meta property="og:url" content="${site}${url}">` : '<meta name="robots" content="noindex">'}
<meta property="og:type" content="${article ? 'article' : 'website'}"><meta property="og:site_name" content="ROVAH"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${site}${photo}">
<meta name="theme-color" content="#263a24"><link rel="icon" href="${icon}"><link rel="stylesheet" href="/guides.css">
${url ? `<script type="application/ld+json">${JSON.stringify(data).replace(/</g,'\\u003c')}</script>` : ''}</head>
<body><a class="skip" href="#main">Skip to main content</a><header><a href="/" aria-label="ROVAH shop home"><img alt="ROVAH" src="${logo}"></a><nav aria-label="Main"><a href="/#shop">Shop</a><a href="/guides/">Buying Guides</a><a href="/made-in-usa/">Made in USA</a><a href="https://rovah.dog">Private Dog Park</a></nav></header>
<main id="main" tabindex="-1"><div class="hero"><div><p class="crumb">${trail.slice(0,-1).map(([name,href]) => `<a href="${href}">${name}</a>`).join(' / ')}</p><div class="head"><img src="${photo}" alt="" width="150" height="150"><div><h1>${esc(title)}</h1><p>${esc(desc)}</p>${article ? `<small>By ROVAH · Sources checked ${today}</small>` : ''}</div></div></div></div>
<div class="body">${body}</div></main>
<footer><a href="/#shop">Everything Dog Products</a><a href="/guides/">Buying Guides</a><a href="/made-in-usa/">Made in USA</a><a href="/#about-rovah">About</a><a href="/#affiliate-disclosure">Affiliate disclosure</a><a href="/#privacy">Privacy</a><a href="/#terms">Terms</a><a href="/#contact">Contact</a><p>ROVAH, LLC · Freedom for dogs, connections for people.</p></footer></body></html>`;
}

function guideBody(g) {
  g.sources.forEach((_, i) => assert.ok(g.body.includes(`[${i+1}]`), g.slug + ' never cites source ' + (i+1)));
  const local = makers.filter(m => m.guides.includes(g.slug));
  return `<div class="quick"><h2>The short answer</h2><ul>${g.quick.map(q => `<li>${q}</li>`).join('')}</ul></div>
<div class="prose">${cite(g).replace('<!--treat-table-->',treatTable).replace('<!--makers-->',makerTable(makers))}
${local.length ? `<h2>US-made: what brands say</h2><p>We read each brand’s own page on ${today}. This is their claim, not our proof or a recommendation. No brand paid to be here. <a href="/made-in-usa/">Learn how to check a claim</a>.</p>${makerTable(local)}` : ''}
<h2>Common questions</h2>${g.faq.map(([q,a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}
<h2>Sources</h2><ol class="sources">${g.sources.map(([name,href],i) => `<li id="source-${i+1}"><a href="${esc(href)}" rel="noopener">${esc(name)}</a></li>`).join('')}</ol>
<p class="note">ROVAH wrote this guide from the sources above. We did not test products for it, and a vet has not reviewed it. It is general information, not veterinary advice. See something wrong? <a href="/#contact">Tell us</a>.</p>
${g === usa ? '' : `<p><a class="cta" href="/#category/${guides.indexOf(g)}">Browse ${esc(g.name)}</a></p>`}
<h2>More guides</h2><ul class="more">${[usa, ...guides].filter(x => x !== g).map(x => `<li><a href="${path(x)}">${esc(x.name)}</a></li>`).join('')}</ul></div>`;
}

const photoOf = g => g === usa ? photos[9] : photos[guides.indexOf(g)];
const urls = ['/', '/guides/'];
for (const g of [usa, ...guides]) {
  const url = path(g);
  urls.push(url);
  outPage(url, page({url, title:g.title, desc:g.desc, photo:photoOf(g), crumbs:g === usa ? [] : [['Buying Guides','/guides/']], body:guideBody(g), article:true}));
}
outPage('/guides/', page({url:'/guides/', title:'Dog product buying guides', photo:photos[3],
  desc:'Short, plain guides that help you measure, compare and choose. Every guide lists its sources, and none of them are paid for.',
  body:`<ul class="cards">${[usa, ...guides].map(g => `<li><a href="${path(g)}"><img src="${photoOf(g)}" alt="" width="76" height="76" loading="lazy"><span><strong>${esc(g.name)}</strong>${esc(g.desc)}</span></a></li>`).join('')}</ul>`}));
out('+not-found.html', page({title:'We can’t find that page', photo:photos[2], desc:'It may have moved.',
  body:'<p><a class="cta" href="/">Go to the shop</a></p><p><a href="/guides/">See all buying guides</a></p>'}));
out('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u => `<url><loc>${site}${u}</loc><lastmod>${checked}</lastmod></url>`).join('')}</urlset>\n`);
out('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${site}/sitemap.xml\n`);
console.log('Built', urls.length, 'pages and', images.size, 'images. Home page', Math.round(home.length/1024), 'KB, was', Math.round(source.length/1024), 'KB.');
