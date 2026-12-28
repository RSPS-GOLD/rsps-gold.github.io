import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { assertSafeOutputDirectory, recreateDirectory } from "../lib/files.mjs";
import { renderDiscordIdentity, renderPublishedRates, synchronizeJsonLd } from "../lib/html-render.mjs";
import { validationGroupStatus, buildFailureMessage } from "../lib/diagnostics.mjs";
import { SERVERS, DISCORD, formatUsdAmount, validatePublishedRates } from "../../src/data/site.mjs";
import { parseJsonLdScripts, scanHtmlTags } from "../../scripts/lib/html.mjs";
import { minifyCss, minifyJavaScript } from '../lib/bundles.mjs';
import { runInNewContext } from 'node:vm';

test('JavaScript bundling preserves public names, template whitespace, regexes and automatic semicolons', () => {
  const input = [
    'function publicQuote(quantity) {',
    '  const number = /^([0-9]+)T$/.exec(quantity)',
    '  if (number) return `Order:\\n  ${number[1]}T`',
    '  return', '  quantity', '}',
    'globalThis.result = publicQuote("5T") + "/" + publicQuote("bad")',
  ].join("\n");
  const compact = minifyJavaScript(input);
  const scope = {};
  runInNewContext(compact, scope);
  assert.equal(scope.result, "Order:\n  5T/undefined");
  assert.equal(scope.publicQuote("6T"), "Order:\n  6T");
  assert.equal(compact, minifyJavaScript(input));
});
import { contentRevisionHash } from '../lib/content-revisions.mjs';

test('CSS descendants before pseudo classes and pseudo elements survive minification', () => {
  for (const selector of ['.a :is(.b)', '.a :hover', '.a ::before', '.a :focus-visible']) {
    assert.equal(minifyCss(`${selector} { color: red; }`), `${selector}{color:red;}`);
  }
});

test('revision hashes ignore layout while detecting changes in meaning and destinations', () => {
  const a = '<main><h1>Guide</h1><p class="old">Buy <a href="/one">gold</a></p></main>';
  assert.equal(contentRevisionHash(a),contentRevisionHash(a.replace('class="old"','id="new" class="new"').replace('Buy ','Buy   ')));
  assert.notEqual(contentRevisionHash(a),contentRevisionHash(a.replace('/one','/two')));
  assert.notEqual(contentRevisionHash(a),contentRevisionHash(a.replace('Buy ','Sell ')));
});

test('JSON-LD renames seller descriptions without changing external identities', () => {
  const url = 'https://www.sythe.org/threads/a6d9-vouches/';
  const value = {'@context':'https://schema.org','@type':'WebPage',description:'Contact a6d9',sameAs:url};
  const result = synchronizeJsonLd('<script type="application/ld+json">'+JSON.stringify(value)+'</script>',{source:'fixture.html',faqPage:false},
    {canonical:'https://example.test/',previousCanonical:'https://example.test/',discord:{...DISCORD,username:'newseller'}}).html;
  const parsed = parseJsonLdScripts(result)[0].value;
  assert.equal(parsed.description,'Contact newseller');
  assert.equal(parsed.sameAs,url);
});

const oldName = DISCORD.templateUsernames[0];
const oldId = DISCORD.templateUserIds[0];
const changed = { ...DISCORD, username: "newseller", displayName: "NEWSELLER",
  userId: "123456789012345678", profileUrl: "https://discord.com/users/123456789012345678" };
const page = { source: "spawnpk-gold.html", language: "en", family: "commercial-featured", server: "spawnPk" };
const serverWith = rate => ({ ...SERVERS, spawnPk: { ...SERVERS.spawnPk, publishedRate: rate } });

test("a missing rate rejects stale numeric markers and prose in both languages", () => {
  for (const html of ['<strong data-rate-usd="9">$9</strong>', '<strong data-rate-amount>$9</strong>',
    '<title>From $9 per 1T</title>', '<meta content="Desde $9 por 1T">']) {
    assert.throws(() => renderPublishedRates(html, page, serverWith(null), formatUsdAmount),
      /spawnpk-gold\.html: spawnPk has no published rate/);
  }
});

test("a missing homepage-card rate is rejected without affecting contact-only servers", () => {
  assert.throws(() => renderPublishedRates('<article class="server-card"><a href="spawnpk-gold.html">SpawnPK</a><p>$9 per 1T</p></article>',
    { source: "index.html", family: "home", language: "en" }, serverWith(null), formatUsdAmount,
    { spawnPk: "spawnpk-gold.html" }), /index\.html: spawnPk has no published rate/);
  const contact = "<p>Contact us for a quote.</p>";
  assert.equal(renderPublishedRates(contact, { ...page, server: "runex" }, SERVERS, formatUsdAmount), contact);
});

test("flat published rates reject invalid values before rendering, while supported decimal rates work", () => {
  const flatPage = { ...page, source: "alora-gold.html", server: "alora" };
  const withRate = publishedRate => ({ alora: { ...SERVERS.alora, publishedRate } });
  const rate = { ...SERVERS.alora.publishedRate, usd: 9, fractionDigits: 0 };
  for (const usd of [0, -1, NaN, Infinity, "9", 9.999]) {
    assert.throws(() => validatePublishedRates(withRate({ ...rate, usd, fractionDigits: 2 })), /Invalid published rate for alora/);
  }
  for (const fractionDigits of [-1, 1.5, 7, "2"]) {
    assert.throws(() => validatePublishedRates(withRate({ ...rate, fractionDigits })), /Invalid published rate/);
  }
  for (const usd of [3.5, 11.5, 9.99]) {
    const servers = withRate({ ...rate, usd, fractionDigits: 2 });
    assert.doesNotThrow(() => validatePublishedRates(servers));
    const output = renderPublishedRates('<strong data-rate-amount data-rate-usd="9">$9</strong>', flatPage, servers, formatUsdAmount);
    assert(output.includes('data-rate-usd="' + usd + '"'));
    assert(output.includes(">$" + usd.toFixed(2) + "</strong>"));
  }
  assert.doesNotThrow(() => validatePublishedRates(withRate(null)));
});

for (const id of ['impact', 'roatPkz', 'spawnPk']) {
  test(id + " tiers require a consistent minimum, ordered breakpoints and decreasing cent prices", () => {
    const server = SERVERS[id];
    const { tiers, publishedRate } = server;
    const validate = overrides => validatePublishedRates({ [id]: { ...server, ...overrides } });
    const error = new RegExp(id, 'i');
    assert.doesNotThrow(() => validate({}));
    for (const overrides of [
      { minimumUnits: 4 }, { tiers: [] }, { tiers: undefined }, { publishedRate: null },
      { publishedRate: { ...publishedRate, usd: tiers[0].usd } },
    ]) {
      assert.throws(() => validate(overrides), error);
    }
    for (const invalid of [
      { from: 4 }, { from: 5 }, { from: tiers[1].from + 0.5 }, { from: '15' },
      ...(tiers.length > 2 ? [{ from: tiers[2].from }] : []),
      { usd: tiers[0].usd }, { usd: tiers[0].usd + 1 }, { usd: 1.351 }, { usd: '1.35' }, { usd: NaN },
    ]) {
      const changed = tiers.map((tier, i) => i === 1 ? { ...tier, ...invalid } : tier);
      assert.throws(() => validate({ tiers: changed }), error);
    }
  });
}

test("renaming Discord updates only intended attributes and contact text", () => {
  const html = '<div id="' + oldName + '" class="' + oldName + '" data-discord-username=' + oldName +
    ' data-discord-user-id="' + oldId + '"><img src="assets/' + oldName + '.png" alt="Contact ' + oldName +
    '"><a href="https://discord.com/users/' + oldId + '" aria-label="Contact ' + oldName + '">' +
    oldName.toUpperCase() + " " + oldId + "</a></div>";
  const output = renderDiscordIdentity(html, changed);
  const tags = scanHtmlTags(output).filter(t => !t.closing);
  assert.equal(tags[0].attributes.id, oldName);
  assert.equal(tags[0].attributes.class, oldName);
  assert.equal(tags[0].attributes["data-discord-username"], changed.username);
  assert.equal(tags[0].attributes["data-discord-user-id"], changed.userId);
  assert.equal(tags[1].attributes.src, "assets/" + oldName + ".png");
  assert.equal(tags[1].attributes.alt, "Contact newseller");
  assert.equal(tags[2].attributes.href, changed.profileUrl);
  assert(output.includes("NEWSELLER " + changed.userId));
  assert.equal(renderDiscordIdentity(output, changed), output);
});

test("renaming preserves external profile links, historical attribution and embedded code", () => {
  const profile = "https://www.sythe.org/threads/" + oldName + "-vouches/";
  const historical = '<a href="' + profile + '" title="' + oldName + '"><span>View ' + oldName.toUpperCase() + " vouches</span></a>";
  const marked = '<section data-identity="historical"><p>' + oldName + "</p></section>";
  const embedded = '<script>const user = "' + oldName + '";</script><!-- ' + oldName + ' -->';
  const html = historical + marked + embedded + '<p>' + oldName + ' ' + profile + '</p>';
  const output = renderDiscordIdentity(html, changed);
  assert(output.includes(historical));
  assert(output.includes(marked));
  assert(output.includes(embedded));
  assert(output.endsWith("<p>newseller " + profile + "</p>"));
  assert.equal(renderDiscordIdentity('<p>' + oldName + '</p><!-- ' + oldName + ' -->', changed),
    '<p>newseller</p><!-- ' + oldName + ' -->');
});

test("identity attribute replacement escapes inserted text and literal dollar sequences", () => {
  const html = '<img alt="' + oldName + '"><p>' + oldName + "</p>";
  const output = renderDiscordIdentity(html, { ...changed, username: '$&"<name>' });
  assert.equal(scanHtmlTags(output)[0].attributes.alt, '$&"<name>');
  assert(output.includes('<p>$&amp;"&lt;name&gt;</p>'));
  assert(!output.includes("<name>"));
});

test("JSON-LD serialization preserves data without terminating the HTML script element", () => {
  const value = { "@context": "https://schema.org", "@type": "WebPage", name: "</script><p>literal & text</p>" };
  const input = '<script type="application/ld+json">' + JSON.stringify(value).replace(/</g, "\\u003c") + "</script>";
  const result = synchronizeJsonLd(input, { source: "fixture.html", faqPage: false },
    { canonical: "https://example.test/", previousCanonical: "https://example.test/", discord: DISCORD }).html;
  assert.equal((result.match(/<\/script>/g) || []).length, 1);
  const parsed = parseJsonLdScripts(result);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].error, null);
  assert.deepEqual(parsed[0].value, value);
});

test("unexecuted check groups cannot report PASS; ENOSPC diagnostics explain temporary space", () => {
  assert.equal(validationGroupStatus({ issues: 0, checks: 0 }), "SKIPPED");
  assert.equal(validationGroupStatus({ issues: 0, checks: 1 }), "PASS");
  assert.equal(validationGroupStatus({ issues: 1, checks: 0 }), "FAIL");
  assert.match(buildFailureMessage({ code: "ENOSPC", message: "write failed" }), /Free disk space/);
  assert.match(buildFailureMessage({ code: "ENOSPC", message: "write failed" }), /releases its first temporary build/);
  assert.equal(buildFailureMessage(new Error("missing input")), "missing input");
});

test("output paths reject source descendants and ancestors, retaining default and sibling targets", () => {
  const root = path.join(os.tmpdir(), "guard-project", "source");
  for (const target of [root, path.dirname(root), path.join(root, "assets/x"), path.join(root, "dist/nested"), path.join(root, "tmp/probe")]) {
    assert.throws(() => assertSafeOutputDirectory(root, target), /unsafe output/);
  }
  for (const target of [path.join(root, "dist"), root + "-output"]) {
    assert.equal(assertSafeOutputDirectory(root, target), path.resolve(target));
  }
  if (process.platform === "win32") {
    assert.throws(() => assertSafeOutputDirectory(root, root.toUpperCase()), /unsafe output/);
    assert.throws(() => assertSafeOutputDirectory(root, path.join(root.toUpperCase(), "ASSETS", "x")), /unsafe output/);
    assert.doesNotThrow(() => assertSafeOutputDirectory(root, path.join(root.toUpperCase(), "DIST")));
  }
});

test("filesystem guards preserve sentinels through parent, junction and recognized-output cases", async () => {
  const fixture = await fs.mkdtemp(path.join(os.tmpdir(), "rsps-hardening-"));
  const root = path.join(fixture, "source");
  try {
    await fs.mkdir(path.join(root, "assets"), { recursive: true });
    await fs.writeFile(path.join(fixture, "sentinel"), "preserve");
    await fs.writeFile(path.join(fixture, "build-manifest.json"), '{"version":1,"pages":{}}');
    await assert.rejects(recreateDirectory(root, fixture), /unsafe output/);
    await assert.rejects(recreateDirectory(root, path.join(root, "assets", "output")), /unsafe output/);
    assert.equal(await fs.readFile(path.join(fixture, "sentinel"), "utf8"), "preserve");
    const alias = path.join(fixture, "alias");
    await fs.symlink(root, alias, process.platform === "win32" ? "junction" : "dir");
    await assert.rejects(recreateDirectory(root, path.join(alias, "assets", "output")), /unsafe output/);
    const outside = path.join(fixture, "outside");
    await fs.mkdir(outside);
    await fs.writeFile(path.join(outside, "sentinel"), "preserve");
    await fs.symlink(outside, path.join(root, "dist"), process.platform === "win32" ? "junction" : "dir");
    await assert.rejects(recreateDirectory(root, path.join(root, "dist")), /redirected default/);
    assert.equal(await fs.readFile(path.join(outside, "sentinel"), "utf8"), "preserve");
    const output = path.join(fixture, "output");
    await recreateDirectory(root, output);
    await fs.writeFile(path.join(output, "build-manifest.json"), '{"version":1,"pages":{}}');
    await fs.writeFile(path.join(output, "old-file"), "old");
    await recreateDirectory(root, output);
    assert.deepEqual(await fs.readdir(output), []);
  } finally {
    if (path.dirname(fixture) !== path.resolve(os.tmpdir()) || !path.basename(fixture).startsWith("rsps-hardening-")) {
      throw new Error("Unexpected fixture cleanup path");
    }
    // Junction entries are removed as links; their targets are never traversed.
    await fs.rm(fixture, { recursive: true, force: true });
  }
});
