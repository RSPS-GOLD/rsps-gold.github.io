import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { test } from "node:test";
import { scanHtmlTags } from "../../scripts/lib/html.mjs";
import { pages } from "../../src/data/pages.mjs";
import { DISCORD } from "../../src/data/site.mjs";
import { createPageJs, memoizeMinifier, minifyCss, minifyJavaScript, pageStylePlan } from "../lib/bundles.mjs";
import { renderStorefront } from "../lib/storefront.mjs";

const root = new URL("../../", import.meta.url);
const script = await fs.readFile(new URL("script.js", root), "utf8");

test("a changed or duplicate initializer cannot leave a dangling call after pruning", () => {
  const guide = pages.find(page => page.family === 'guide-index');
  for (const replacement of ['initCopyButtons(false);', 'initCopyButtons();\n  initCopyButtons();']) {
    assert.throws(() => createPageJs(script.replace('initCopyButtons();', replacement), guide, DISCORD),
      /one standalone initializer for initCopyButtons/);
  }
});

test("minifier caches are local to one build and use complete source text", () => {
  const calls = [];
  const minify = source => {
    calls.push(source);
    return minifyJavaScript(source);
  };
  const first = memoizeMinifier(minify);
  const home = pages.find(page => page.family === "home");
  const render = (name, inline = "") =>
    createPageJs(script, home, { username: name }, "", inline, first);
  const original = render("first");
  assert.equal(render("first"), original);
  assert.equal(calls.length, 1);
  assert.match(render("second"), /"second"/);
  assert.equal(calls.length, 2);
  assert.match(render("first", "window.local = 1;"), /window.local=1;/);
  assert.equal(calls.length, 3);
  assert.equal(memoizeMinifier(minify)(calls[0]), original);
  assert.equal(calls.length, 4);
});

test("CSS whitespace survives quoted strings, comments and adjacent tokens", () => {
  const css = '.a { content: "A  B" "C" attr(title); } /*! keep */ .b /* drop */ :hover { color: red; }';
  assert.equal(minifyCss(css), '.a{content:"A  B" "C" attr(title);}\n/*! keep */\n.b :hover{color:red;}');
});

test("shared bundles follow the controls actually rendered on each page", async () => {
  for (const page of pages) {
    if (!page.features.js.length) continue;
    const source = await fs.readFile(new URL(page.source, root), "utf8");
    const tags = scanHtmlTags(renderStorefront(source, page));
    const classes = new Set(tags.flatMap(tag => (tag.attributes.class || "").split(/\s+/)));
    const ids = new Set(tags.map(tag => tag.attributes.id));
    const amountInput = tags.some(({ name, attributes }) => {
      if (name !== "input" || (attributes.type || "text") !== "text") return false;
      const amountIds = ["spawnpk-amount", "price-per-impax", "current-spent-impax", "current-total-donated"];
      return amountIds.includes(attributes.id) ||
        ["data-calc", "data-roat-calc", "data-quote-amount"].some(key => Object.hasOwn(attributes, key));
    });
    const js = createPageJs(script, page, DISCORD);
    const css = pageStylePlan(page).before;
    const check = (probe, expected) =>
      assert.equal(js.includes(probe), expected, page.output + " " + probe);

    check("navigator.clipboard", classes.has("copy-btn"));
    check(".faq-list details", false);
    assert.equal(tags.some(tag => tag.name === "details" && tag.attributes.name === "shop-faq"),
      classes.has("faq-list"), page.output);
    check(".setRangeText(", amountInput || ids.has("impact-profit-calculator") || ids.has("pet-calculator") || ids.has("roat-ticket-price"));
    check(".site-menu-toggle", true);
    check("rspshub:interaction", true);
    assert.equal(css.includes("commercial-hero"),
      ["server-hero-card", "server-hero-logo", "rate-card"].some(name => classes.has(name)), page.output);
    assert.equal(css.includes("commercial-links"),
      classes.has("safe-grid") || classes.has("related-links"), page.output);
  }
});
