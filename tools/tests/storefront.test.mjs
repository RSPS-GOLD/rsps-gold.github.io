import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {decodeHtmlEntities} from '../../scripts/lib/html.mjs';
import {pages} from '../../src/data/pages.mjs';
import {directory} from '../../src/data/server-directory.mjs';
import {SERVER_ORDER,SERVERS,DISCORD,ORDER_LIMITS,formatPublishedRate,formatUsdAmount} from '../../src/data/site.mjs';
import {minimumText,renderStorefront} from '../lib/storefront.mjs';
import {impactGearComparison,inventoryStack,renderOrderComparison} from '../lib/stack-quote.mjs';
import {renderPublishedRates,rewriteOptimizedImageSources} from '../lib/html-render.mjs';

test('inventory labels truncate only the display at the two client thresholds', () => {
  for (const [items, label, size] of [
    [99_999, '99999', 'small'], [100_000, '100K', 'thousands'],
    [5_000_000, '5000K', 'thousands'], [9_999_999, '9999K', 'thousands'],
    [10_000_000, '10M', 'millions'], [10_999_999, '10M', 'millions'],
  ]) assert.deepEqual(inventoryStack(items), { size, label });
  for (const invalid of [NaN, Infinity, -1, 1.5]) assert.throws(() => inventoryStack(invalid), RangeError);
});

test('Impact FAQ compares the actual order totals only while the larger amount costs less', () => {
  const en = renderOrderComparison({server: 'impact', language: 'en'});
  const es = renderOrderComparison({server: 'impact', language: 'es'});
  assert.match(en, /45B.*\$1\.35.*\$60\.75.*50B.*\$1\.20.*\$60\.00/);
  assert.match(es, /45B.*\$1,35.*\$60,75.*50B.*\$1,20.*\$60,00/);
  const changed = [{from: 5, usd: 1.50}, {from: 50, usd: 1.30}];
  assert.match(renderOrderComparison({server: 'impact', language: 'en'}, changed), /\$67\.50.*\$65\.00/);
  assert.equal(renderOrderComparison({server: 'impact', language: 'en'}, [{from: 5, usd: 1.35}]), '');
  assert.equal(renderOrderComparison({server: 'impact', language: 'en'}, [{from: 5, usd: 2}, {from: 50, usd: 1.80}]), '');
  assert.equal(renderOrderComparison({server: 'impact', language: 'es'}, [{from: 50, usd: 1.20}]), '');
});

test('Impact raid example uses the current whole-order prices and only shows a real saving', () => {
  assert.match(impactGearComparison('en'), /Before fees.*12B.*\$24.*15B.*\$1\.35.*\$20\.25/);
  assert.match(impactGearComparison('es'), /Antes de comisiones.*12B.*\$24.*15B.*\$1,35.*\$20,25/);
  assert.match(impactGearComparison('en', [{from: 5, usd: 3}, {from: 16, usd: 2}]), /12B.*\$36.*16B.*\$2.*\$32/);
  for (const tiers of [
    [{from: 5, usd: 2}],
    [{from: 15, usd: 1.35}],
    [{from: 5, usd: 2}, {from: 15, usd: 1.60}],
    [{from: 5, usd: 2}, {from: 20, usd: 1.35}],
  ]) assert.equal(impactGearComparison('en', tiers), '');
});

test('Roat comparison follows the rate break and disappears without a saving', () => {
  const page = {server: 'roatPkz', language: 'en'};
  assert.match(renderOrderComparison(page), /49M.*\$171\.50.*50M.*\$150\.00/);
  assert.match(renderOrderComparison(page, [{from: 5, usd: 4}, {from: 30, usd: 3}]), /29M.*\$116\.00.*30M.*\$90\.00/);
  assert.equal(renderOrderComparison(page, [{from: 5, usd: 3}]), '');
});

test('the minimum total changes with the price, quantity and currency', () => {
  const example = {currency:{units:{short:'1T'}},minimumUnits:5, publishedRate:{usd:9.25,fractionDigits:2}};
  assert.equal(minimumText(example,false),'Min. 5T · from $46.25 before fees');
  assert.equal(minimumText({...example,minimumUnits:10},true),'Mín. 10T · desde $92,50 antes de comisiones');
  assert.equal(minimumText({...example,publishedRate:null},false),'');
  assert.equal(minimumText(SERVERS.runex,false),'');
  assert.equal(minimumText(SERVERS.impact,false),'Min. 5B · from $10 before fees');
  assert.equal(minimumText(SERVERS.impact,true),'Mín. 5B · desde $10 antes de comisiones');
  assert.equal(minimumText(SERVERS.roatPkz,false),'Min. 5M · from $17.50 before fees');
  assert.equal(minimumText(SERVERS.roatPkz,true),'Mín. 5M · desde $17,50 antes de comisiones');
  assert.equal(minimumText(SERVERS.spawnPk,false),'Min. 5T · from $45 before fees');
  assert.equal(minimumText(SERVERS.spawnPk,true),'Mín. 5T · desde $45 antes de comisiones');
});

test('homepage minimum orders link to the local price tables and use entry rates, not volume discounts', async () => {
  for (const page of pages.filter(p => p.family === 'home')) {
    const source = await readFile(new URL('../../' + page.source, import.meta.url), 'utf8');
    const output = renderStorefront(source, page);
    const table = output.match(/<table class="minimum-orders" id="minimum-orders" tabindex="-1">([^]*?)<\/table>/)[1];
    const rows = [...table.matchAll(/<tr><th scope="row"><a href="([^"]+)">[^<]+<\/a><\/th><td>([^<]+)<\/td><td>([^<]+)<\/td><\/tr>/g)];
    assert.deepEqual(rows.map(row => row.slice(1)), [
      [page.pathname + 'impact-gold.html#rates', '5B', '$10'],
      [page.pathname + 'roat-pkz-gold.html#rates', '5M', page.language === 'es' ? '$17,50' : '$17.50'],
      [page.pathname + 'spawnpk-gold.html#spk-price-list', '5T', '$45'],
    ]);
    assert.throws(() => renderStorefront(source.replace('<!-- minimum-orders -->', ''), page), /must contain one/);
  }
});

test('all public sales routes have a single, valid path to a request', async () => {
  for (const page of pages) {
    const source = await readFile(new URL('../../' + page.source,import.meta.url),'utf8');
    const output = renderStorefront(source,page);
    assert.doesNotMatch(output,/<!-- (marketplace|minimum-orders|server-picker|rate-list|seller-routes|server-quote) -->/);
    assert.doesNotMatch(output, /data-marketplace-|eldorado-offer|eldorado\.gg\/osrs-items\/oi\/|marketplace\.js/i, page.output);
    if (page.family === 'home') {
      assert.deepEqual([...output.matchAll(/data-server-picker="([^"]+)"/g)].map(m=>m[1]),SERVER_ORDER);
      assert.equal((output.match(/class="server-card rate-row"/g)||[]).length,SERVER_ORDER.length);
      const picker = output.match(/<aside id="gold-rates"[^]*?<\/aside>/)[0];
      assert.match(picker, page.language === 'es' ? /USD antes de comisiones/ : /USD before fees/);
      for (const [, id, body] of picker.matchAll(/data-server-picker="([^"]+)"([^]*?)<\/a>/g)) {
        const server = SERVERS[id];
        assert.ok(body.includes(server.publishedRate ? 'class="choice-price"' : 'class="choice-quote"'), id);
        if (id === 'other') {
          const logo = page.language === 'es' ? 'other-es.svg' : 'other.svg';
          assert.ok(body.includes('src="/assets/server-picker/' + logo + '" alt=""'));
        }
      }
      const rates = output.match(/<div class="rate-list">([^]*?)<\/div>/)[1];
      const entries = [...rates.matchAll(/data-directory-server="([^"]+)"([^]*?)<\/a>/g)];
      assert.deepEqual(entries.map(([,id]) => id), SERVER_ORDER);
      assert.equal(new Set(entries.map(([,id]) => directory[id][page.language])).size, entries.length);
      for (const [,id,body] of entries) {
        const amount = formatPublishedRate(id,{locale:page.language});
        assert.ok(body.includes(directory[id][page.language]), id);
        assert.ok(body.includes(amount || (page.language === 'es' ? 'Consultar precio' : 'Ask for a quote')), id);
        assert.match(body, /<h3>[^]+?<\/h3>\s*<p>[^]+?<\/p>/, id);
      }
      const roatPrice = formatPublishedRate('roatPkz', { locale: page.language });
      assert.ok(picker.includes('Roat PKZ (PKP)') && rates.includes('Roat PKZ (PKP)'), page.output);
      assert.ok(picker.includes(roatPrice) && rates.includes(roatPrice), page.output);
      assert.doesNotMatch(picker + rates, /(?:Min|Mín)\. \d+T|cash-bag-396|choice-minimum/);
      assert.throws(()=>renderStorefront(source+'<!-- rate-list -->',page),/must contain one/);
    } else if (page.family.startsWith('commercial-')) {
      const field = page.server === 'spawnPk' ? 'spawnpk-amount' : 'server-quote-amount';
      assert.deepEqual(ORDER_LIMITS, { maximum: 2147, decimals: 3 });
      assert.ok(output.includes('2147') && output.includes('3 decim'), page.output);
      assert.ok(output.indexOf('order-amount.js') < output.indexOf(
        page.server === 'spawnPk' ? 'spawnpk-gold.js' : SERVERS[page.server].tiers ? 'stack-quote.js' : 'server-quote.js'
      ) && output.includes('order-amount.js'), page.output);
      assert.equal(output.split('id="'+field+'"').length,2,page.output);
      if (SERVERS[page.server].tiers) {
        const intro = output.match(/<p class="gold-minimum">([^]*?)<\/p>/)[1];
        assert.equal(intro, minimumText(SERVERS[page.server], page.language === 'es'), page.output);
        const priced = renderPublishedRates(output, page, SERVERS, formatUsdAmount);
        const faq = priced.match(/<div class="faq-list">\s*<details name="shop-faq">.*?<p>(.*?)<\/p>/s)[1];
        const entry = SERVERS[page.server].tiers[0].usd;
        const firstRate = entry.toLocaleString(page.language, { minimumFractionDigits: Number.isInteger(entry) ? 0 : 2 });
        assert.ok(faq.includes('$' + firstRate + ' '), page.output);
        assert.ok(faq.includes(formatPublishedRate(page.server, { locale: page.language, includeQualifier: false })), page.output);
      }
      if (page.server === 'spawnPk') {
        const priced = renderPublishedRates(output, page, SERVERS, formatUsdAmount);
        assert.deepEqual(JSON.parse(priced.match(/data-order-limits="([^"]+)"/)[1].replaceAll('&quot;', '"')), ORDER_LIMITS);
        assert.ok(priced.includes(`data-bag-value="${SERVERS.spawnPk.currency.cashBagValueCoins}"`));
        const tiers = JSON.parse(priced.match(/data-tiers="([^"]+)"/)[1].replaceAll('&quot;', '"'));
        assert.deepEqual(tiers, [
          { from: 5, usd: 9 },
          { from: 20, usd: 8 },
          { from: 50, usd: 7.50 },
          { from: 100, usd: 7 },
        ], page.output);
        continue;
      }
      assert.throws(()=>renderStorefront(source.replace('<!-- server-quote -->',''),page),/must contain one/);
      const conf = JSON.parse(output.match(/data-quote-config="([^"]+)"/)[1].replaceAll('&quot;','"'));
      assert.deepEqual(conf.limits, ORDER_LIMITS, page.output);
      assert.equal(conf.price,SERVERS[page.server].publishedRate?.usd ?? null);
      assert.equal(conf.unit,SERVERS[page.server].currency.units?.short.slice(1) ?? null);
      if (page.server === 'impact') {
        assert.equal(conf.unit, 'B');
        assert.deepEqual(conf.tiers, [
          { from: 5, usd: 2 },
          { from: 15, usd: 1.35 },
          { from: 50, usd: 1.20 },
          { from: 100, usd: 1 },
        ], page.output);
      } else if (page.server === 'roatPkz') {
        assert.equal(conf.unit, 'M');
        assert.deepEqual(conf.tiers, [
          { from: 5, usd: 3.50 },
          { from: 50, usd: 3 },
        ], page.output);
      } else {
        assert.equal(conf.tiers, undefined, page.output);
      }
    }
  }
});

test('social and structured previews match the optimized file without overwriting unrelated images', () => {
  const input = '<meta property="og:image" content="https://example.org/a.png">' +
    '<meta property="og:image:width" content="2500"><meta property="og:image:height" content="2000">' +
    '<script type="application/ld+json">[{"@type":"ImageObject","url":"https://example.org/a.png","width":2500},' +
    '{"@type":"ImageObject","url":"https://example.org/b.png","width":120}]</script>';
  const output = rewriteOptimizedImageSources(input,{'a.png':{path:'a.webp',width:900,height:720}});
  assert.match(output,/og:image:width" content="900"/);
  assert.match(output,/og:image:height" content="720"/);
  const images = JSON.parse(output.match(/<script[^>]*>([\s\S]+?)<\/script>/)[1]);
  assert.deepEqual([images[0].url,images[0].width,images[0].height],['https://example.org/a.webp',900,720]);
  assert.equal(images[1].width,120);
});

test('Featured gold shop search previews agree on price, language and the sell option', async () => {
  for (const page of pages.filter(p => p.family === 'commercial-featured')) {
    const source = await readFile(new URL('../../' + page.source, import.meta.url), 'utf8');
    const html = renderPublishedRates(renderStorefront(source, page), page, SERVERS, formatUsdAmount);
    const titleHtml = html.match(/<title>([^<]+)<\/title>/)[1];
    const title = decodeHtmlEntities(titleHtml);
    const description = html.match(/<meta name="description" content="([^"]+)"/)[1];
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([^]+?)<\/script>/)[1])['@graph'];
    const webpage = graph.find(item => item['@type'] === 'WebPage');
    assert.equal(webpage.name, title);
    assert.equal(webpage.description, description);
    assert.equal(webpage.inLanguage, page.language);
    assert.ok(webpage.url.endsWith(page.pathname));
    assert.ok(html.includes('<link rel="canonical" href="' + webpage.url + '"'));
    for (const property of ['property="og:description"', 'name="twitter:description"']) {
      assert.ok(html.includes(property + ' content="' + description + '"'));
    }
    for (const property of ['property="og:title"', 'name="twitter:title"']) {
      assert.ok(html.includes(property + ' content="' + titleHtml + '"'));
    }
    if (page.server === 'spawnPk') {
      assert.equal(title, page.language === 'es'
        ? 'Comprar oro de SpawnPK (SPK) | 5T por $45 antes de comisiones'
        : 'Buy SpawnPK Gold (SPK) | 5T for $45 Before Fees');
      assert.match(description, /SpawnPK.*5T.*\$45.*1T.*(sell|vender).*SPK.*(crypto|cripto)/i);
      assert.match(graph.find(item => item['@type'] === 'Service').name, /SpawnPK.*SPK/);
      assert.ok(html.includes('id="spk-sell"'));
      assert.equal(html.match(/class="spk-bag-count"/g)?.length, SERVERS.spawnPk.tiers.length);
      continue;
    }
    if (page.server === 'roatPkz') {
      assert.equal(title, page.language === 'es'
        ? 'Comprar y vender oro de Roat PKZ (PKP) | Precios por 1M'
        : 'Buy & Sell Roat PKZ Gold (PKP) | Prices per 1M');
      assert.match(description, page.language === 'es'
        ? /Roat PKZ.*5M.*\$17,50.*\$3 por 1M.*50M.*\$150 antes de comisiones.*vender PKP/
        : /Roat PKZ.*5M.*\$17\.50 before fees.*50M.*\$3 per 1M.*Selling PKP/);
      assert.doesNotMatch(html, /sin comisiones/i);
      assert.equal(html.match(/<h1>([^<]+)<\/h1>/)?.[1], page.language === 'es'
        ? 'Comprar oro de Roat PKZ (PKP)'
        : 'Buy Roat PKZ Gold (PKP)');
      assert.match(html, /<summary>[^<]*RoatPKZ[^<]*<\/summary>/);
      assert.match(html, /<section id="sell"[^]*?href="#safety"/);
      assert.match(graph.find(item => item['@type'] === 'Service').name, /Roat PKZ.*PKP/);
      assert.ok(html.includes('id="sell"'));
      continue;
    }
    assert.match(description, page.language === 'es' ? /compr.*Impact RSPS.*vendes GP.*cripto/i : /buy Impact RSPS gold.*sell.*crypto/i);
    assert.match(description, /5B.*\$10.*100B.*\$1 (per|por) 1B/);
    assert.ok(html.includes(impactGearComparison(page.language)));
    assert.equal(title, page.language === 'es'
      ? 'Comprar oro de Impact RSPS | Desde $1 por 1B'
      : 'Buy Impact RSPS Gold | Starting at $1 per 1B');
    assert.ok(html.includes('id="impact-order-message"'));
    assert.match(html, /<div id="source"[^>]*>[\s\S]*?<a href="#sell">[^<]*Impact[^<]*<\/a>/);
  }
});

test('guide headers and closing actions lead to the right server and contact', async () => {
  for (const page of pages.filter(p=>p.family.startsWith('guide-'))) {
    const source = await readFile(new URL('../../' + page.source,import.meta.url),'utf8');
    const html = renderStorefront(source,page);
    const rates = page.server
      ? pages.find(p=>p.family.startsWith('commercial-') && p.server===page.server && p.language==='en').pathname
      : '/#gold-rates';
    const header = html.match(/<header\b[^]*?<\/header>/)?.[0];
    const contact = html.match(/<aside class="guide-contact shell"[^]*?<\/aside>/)?.[0];
    assert.ok(header.includes('href="' + rates + '"'),page.output);
    assert.ok(contact.includes('href="' + rates + '"'),page.output);
    assert.ok(contact.includes('href="' + DISCORD.profileUrl + '"'),page.output);
    assert.ok(contact.includes(DISCORD.username),page.output);
    const sells = page.source.endsWith('-money-making-guide.html') || ['impact-guide.html', 'roat-pkz-guide.html', 'spawnpk-guide.html'].includes(page.output);
    assert.equal(contact.includes('data-action="guide-sell"'), sells, page.output);
    if (page.server === 'roatPkz') {
      assert.ok(header.includes('>PKP prices</a>'), page.output);
      assert.ok(contact.includes('Need Roat PKZ gold?') && contact.includes('PK Points (PKP)'), page.output);
      assert.ok(contact.includes('>Check PKP prices</a>'), page.output);
    }
    if (sells) {
      const label = page.server === 'roatPkz' ? 'Get an offer for your PKP' : `Sell ${SERVERS[page.server].canonicalName} gold for crypto`;
      assert.ok(contact.includes(`href="${rates}#${SERVERS[page.server].sellAnchor}">${label}</a>`), page.output);
    }
    assert.equal(html.split('id="guide-contact-title"').length,2);
  }
});
