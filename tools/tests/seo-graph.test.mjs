import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseJsonLdScripts } from "../../scripts/lib/html.mjs";
import { pages } from "../../src/data/pages.mjs";
import { site } from "../../src/data/site.mjs";
import { synchronizeJsonLd } from "../lib/html-render.mjs";

test("each indexable template resolves its site, publisher, provider and breadcrumb references locally", async () => {
  for (const page of pages.filter(page => page.indexable)) {
    const source = await readFile(new URL("../../" + page.source, import.meta.url), "utf8");
    const canonical = site.origin + page.pathname;
    const options = { canonical, previousCanonical: canonical, discord: site.discord, reputation: site.reputation };
    const { html } = synchronizeJsonLd(source, page, options);
    const scripts = parseJsonLdScripts(html, page.source);
    assert.equal(scripts.length, parseJsonLdScripts(source).length, page.source);
    const nodes = scripts.flatMap(script => script.nodes);
    const byType = type => nodes.filter(node => [node["@type"]].flat().includes(type));
    const [webPage] = byType("WebPage");
    const [website] = byType("WebSite");
    const [publisher] = byType("Organization");
    for (const type of ["WebPage", "WebSite", "Organization"]) {
      assert.equal(byType(type).length, 1, page.source + " " + type);
    }
    assert.deepEqual(webPage.isPartOf, { "@id": website["@id"] }, page.source);
    assert.deepEqual(website.publisher, { "@id": publisher["@id"] }, page.source);
    assert.equal(publisher.name, site.name, page.source);
    assert.equal(publisher.url, site.origin + "/", page.source);
    assert.ok(publisher.sameAs.includes(site.discord.profileUrl), page.source);
    for (const service of byType("Service")) {
      assert.deepEqual(service.provider, website.publisher, page.source);
    }
    for (const trail of byType("BreadcrumbList")) {
      assert.ok(trail["@id"].startsWith(canonical + "#"), page.source);
      assert.deepEqual(webPage.breadcrumb, { "@id": trail["@id"] }, page.source);
      assert.equal(trail.itemListElement.at(-1).item, canonical, page.source);
    }
    assert.equal(synchronizeJsonLd(html, page, options).html, html, page.source);
  }
});
