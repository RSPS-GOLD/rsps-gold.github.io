import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { pageByOutput, pages } from "../../src/data/pages.mjs";
import { readStyleModules } from "../build.mjs";
import { authoringStyles, composeStyles, createPageCss, pageStylePlan } from "../lib/bundles.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const styles = await readStyleModules(root);
const bundle = name => createPageCss(styles, pageStylePlan(pageByOutput[name]), ".local-probe{color:red}");

test("the unbundled preview imports the full authoring cascade in order", async () => {
  const entry = await fs.readFile(new URL("../../styles.css", import.meta.url), "utf8");
  const imports = authoringStyles.map(name => '@import "src/styles/' + name + '.css";');
  assert.deepEqual(entry.trim().split(/\r?\n/), imports);
  assert.equal(new Set(authoringStyles).size, authoringStyles.length);
});

test("each page selects whole modules once and omits imports in its delivered CSS", () => {
  const used = new Set();
  for (const page of pages) {
    const plan = pageStylePlan(page);
    const modules = [...plan.before, ...plan.after];
    assert.equal(new Set(modules).size, modules.length, page.output);
    for (const name of modules) used.add(name);
    assert.ok(!/@import\b/.test(composeStyles(styles, modules)), page.output);
  }
  assert.deepEqual(used, new Set(styles.keys()));
  assert.throws(() => createPageCss(new Map(), pageStylePlan(pageByOutput["index.html"])), /Missing stylesheet module/);
});

test("page bundles keep shared mobile rules and scope component styles to their templates", () => {
  for (const page of pages) {
    const { family, output, server } = page;
    if (family === "error") {
      assert.deepEqual(pageStylePlan(page), { before: ["error-page"], after: [] });
      continue;
    }
    const css = bundle(output);
    const guide = family.startsWith("guide-");
    const article = family === "guide-article";
    const hub = family === "guide-hub";
    const impactHub = hub && server === "impact";
    const check = (selector, expected) =>
      assert.equal(css.includes(selector + "{"), expected, output + " " + selector);

    check(".site-header", true);
    check(".footer", true);
    assert.doesNotMatch(css, /background-attachment:fixed/, output);
    assert.match(css, /body\{[^}]*background-image:var\(--page-scene\)/, output);
    assert.match(css, /@media \(min-width:981px\)\{body\{background-image:none;\}body::before\{background:var\(--page-shading\),var\(--page-scene\)/, output);
    check(".language-option", Boolean(page.translationKey));
    check(".faq-list details", !guide);
    check(".server-hero-card,.rate-card", family.startsWith("commercial-"));
    check(".safe-grid article", family === "commercial-standard");
    check(".related-links a", family === "commercial-standard");
    check(".guide-faq__list", guide);
    check(".guide-context__hub-link", guide);
    check(".guide-library-directory", family === "guide-index" || impactHub);
    check(".guide-article-hero__inner", article || impactHub);
    check(".server-guide-grid--three", hub);
    check(".server-hub,.server-article-page", guide && ["roatPkz", "spawnPk"].includes(server));
    check(".related-guides__header", article);
  }
});

test("featured hero rules stay between common hero and shop rules in both languages", () => {
  for (const page of pages.filter(page => page.family === "commercial-featured")) {
    const plan = pageStylePlan(page);
    const pos = plan.before.indexOf("commercial-hero");
    assert.deepEqual(plan.before.slice(pos, pos + 3), ["commercial-hero", page.server, "gold-shop"]);
    const css = createPageCss(styles, plan);
    assert.equal(css.includes(".contact-order{"), page.server !== "spawnPk", page.output);
    const asset = {impact: "impact-fight-caves", roatPkz: "roatpkz-hero-bg-1600", spawnPk: "spawnpk-wilderness"}[page.server];
    assert.ok(css.includes("/assets/img/heroes/" + asset + ".webp"), page.output);
    const scenes = [...css.matchAll(/\/assets\/img\/heroes\/([\w-]+)\.webp/g)].map(match => match[1]);
    const mobile = {impact: "impact-fight-caves-960", roatPkz: "roatpkz-hero-bg-960"}[page.server];
    assert.deepEqual(scenes, mobile ? [asset, mobile] : [asset], page.output);
  }
  assert.doesNotMatch(bundle("alora-gold.html"), /\/assets\/img\/heroes\//);
  assert.doesNotMatch(bundle("guides.html"), /\.server-hero-card,\.rate-card\{/);
});

test("shared money styles retain different cascade positions on Impact and Roat", () => {
  const impact = bundle("impact-money-making-guide.html");
  const roat = bundle("roat-pkz-money-making-guide.html");
  for (const css of [impact, roat]) {
    assert.equal(css.match(/\.money-calculator__layout\{/g)?.length, 1);
    assert.match(css, /\.money-calculator__layout,\.money-progression/);
  }
  assert.ok(impact.indexOf(".money-calculator__layout{") < impact.indexOf(".local-probe{"));
  assert.ok(roat.indexOf(".local-probe{") < roat.indexOf(".money-calculator__layout{"));
  assert.match(impact, /\.money-measure\{/);
  assert.doesNotMatch(roat, /\.money-measure\{/);
  assert.doesNotMatch(bundle("impact-hunter-guide.html"), /\.money-calculator__layout\{/);
});

test("thieving shares Hunter tables without leaking its overrides into Hunter", () => {
  const hunter = bundle("impact-hunter-guide.html");
  const thieving = bundle("impact-thieving-guide.html");
  assert.match(hunter, /\.hunter-trap-table\{/);
  assert.doesNotMatch(hunter, /\.thieving-method-table\{/);
  assert.match(thieving, /\.hunter-trap-table\{.*\.thieving-method-table\{/s);
});
