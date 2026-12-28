import test from "node:test";
import assert from "node:assert/strict";
import { pages } from "../../src/data/pages.mjs";
import { SERVERS, formatUsdAmount } from "../../src/data/site.mjs";
import { renderPublishedRates } from "../lib/html-render.mjs";

test("only explicit headline prices change in featured shop copy and metadata", () => {
  for (const page of pages.filter(p => p.family === "commercial-featured")) {
    const server = SERVERS[page.server];
    const connector = page.language === "es" ? "por" : "per";
    const unit = server.currency.units.short;
    const heading = `{{headlineRate}} ${connector} ${unit}`;
    const example = server.tiers[0].usd.toFixed(2);
    const literal = `<p>$${example} ${connector} ${unit} / <strong>$${example}</strong> ${connector} ${unit}</p>`;
    const html = `<title>${heading}</title><meta name="description" content="${heading}">` +
      `<script type="application/ld+json">{"description":"${heading}"}</script>` +
      `<p><strong>{{headlineRate}}</strong> ${connector} ${unit}</p>` + literal;
    const rate = { ...server.publishedRate, usd: 0.95, fractionDigits: 2 };
    const changed = { ...server, publishedRate: rate };
    const output = renderPublishedRates(html, page, { [page.server]: changed }, formatUsdAmount);
    const price = page.language === "es" ? "$0,95" : "$0.95";
    assert.equal(output, html.replaceAll("{{headlineRate}}", price), page.source);
    assert.throws(() => renderPublishedRates("<title>{{headlineRate}}</title>", page,
      { [page.server]: { ...server, publishedRate: null } }, formatUsdAmount), /no published rate/);
  }
});

test("SpawnPK keeps calculator tiers and the default quote separate from the headline", () => {
  const page = { family: "commercial-featured", server: "spawnPk", language: "en" };
  const html = '<strong data-rate-amount data-rate-usd="9">$9</strong> per 1T' +
    '<p>10T at $9 per 1T</p><p>50T at $7.50 per 1T</p>';
  const output = renderPublishedRates(html, page, SERVERS, formatUsdAmount);
  assert.ok(output.includes('data-rate-usd="7"'));
  assert.ok(output.includes('data-tiers="' + JSON.stringify(SERVERS.spawnPk.tiers).replaceAll('"', '&quot;') + '"'));
  assert.ok(output.endsWith('>$7</strong> per 1T<p>10T at $9 per 1T</p><p>50T at $7.50 per 1T</p>'));
});

test("directory cards and flat-rate stores still refresh literal rates", () => {
  const tile = '<a data-server-picker="impact">$8 per 1B</a>';
  const home = { family: "home", language: "es" };
  assert.equal(renderPublishedRates(tile, home, SERVERS, formatUsdAmount),
    '<a data-server-picker="impact">$1 por 1B</a>');
  assert.equal(renderPublishedRates(tile.replace('$8 per', '$1,35 por'), home, SERVERS, formatUsdAmount),
    '<a data-server-picker="impact">$1 por 1B</a>');
  const flat = { family: "commercial-standard", server: "alora", language: "en" };
  assert.equal(renderPublishedRates("<p>$99 per Bill</p>", flat, SERVERS, formatUsdAmount),
    "<p>$35 per 1B</p>");
});

test("SpawnPK's placeholder controls the static estimate without creating an order", () => {
  const page = { family: "commercial-featured", server: "spawnPk", language: "en" };
  const render = attrs => renderPublishedRates(
    `<input id="spawnpk-amount" ${attrs}><p id="spawnpk-estimate" hidden>` +
    '<strong id="spawnpk-estimate-value"></strong></p><pre>{{exampleT}}</pre>',
    page, SERVERS, formatUsdAmount);
  const changed = render('placeholder="50"');
  assert.match(changed, /50T · \$375\.00/);
  assert.match(changed, /<pre>50T<\/pre>/);
  for (const attrs of ['', 'value="10"', 'placeholder="10" value="10"', 'placeholder="4"', 'placeholder="2148"']) {
    assert.throws(() => render(attrs), /empty amount and a valid example placeholder/);
  }
});
