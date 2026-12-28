import { renderStorefront } from './lib/storefront.mjs';
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ANALYTICS,
  PAYMENT_POLICY,
  REPUTATION,
  SERVERS,
  DISCORD,
  UI_COPY,
  formatCommercialPaymentFaqAnswer,
  formatCommercialPaymentFaqQuestion,
  formatReputationText,
  formatSupportedServersFaqAnswer,
  formatUsdAmount,
  site,
} from "../src/data/site.mjs";
import { pages, translationClusters } from "../src/data/pages.mjs";
import guideImages from "../src/data/optimized-guide-images.json" with { type: "json" };
import { renderRevisionDate } from './lib/content-revisions.mjs';
import { parseAttributes, resolveLocalUrl } from "../scripts/lib/html.mjs";
import {
  authoringStyles,
  composeStyles,
  createPageCss,
  createPageJs,
  memoizeMinifier,
  minifyCss,
  minifyJavaScript,
  pageStylePlan,
} from "./lib/bundles.mjs";
import {
  extractInlineHeadStyles,
  extractInlineRuntimeScripts,
  renderAnalytics,
  renderCanonicalAndLanguages,
  renderDiscordIdentity,
  renderPaymentPolicy,
  renderPublishedRates,
  renderReputation,
  renderSkipLink,
  renderStaticNavigation,
  rewriteBrandImages,
  renderSupportedServersFaq,
  rewriteGlobalScript,
  rewriteGlobalStylesheet,
  rewriteOptimizedImageSources,
  synchronizeJsonLd,
} from "./lib/html-render.mjs";
import {
  contentHash,
  copyTree,
  discoverFiles,
  normalizeGeneratedText,
  recreateDirectory,
  sha256,
  writeText,
} from "./lib/files.mjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const OPTIMIZED_IMAGES = Object.freeze({
  ...guideImages,
  "assets/eldorado-logo.png": {
    path: "assets/eldorado-logo-168.webp", width: 168, height: 168,
  },
  "assets/sythe-logo.png": {
    path: "assets/sythe-logo-288.webp", width: 288, height: 108,
  },
  "assets/spawnpk-logo.png": {
    path: "assets/spawnpk-sales/spk-5cc3c74a1cf3.webp", width: 240, height: 135,
  },
  "assets/spawnpk-sales/spk-a6cdeb9f88b8.webp": {
    path: "assets/spawnpk-sales/cash-bag-396.webp", width: 396, height: 404,
  },
  "assets/spawnpk-sales/spk-ea3e6a08cea4.webp": {
    path: "assets/spawnpk-sales/unholy-behemoth-720.webp", width: 720, height: 469,
    variants: [
      { path: "assets/spawnpk-sales/unholy-behemoth-320.webp", width: 320 },
      { path: "assets/spawnpk-sales/unholy-behemoth-480.webp", width: 480 },
    ],
    sizes: "(max-width: 600px) 23vw, 176px",
  },

  "assets/rsps-adventure-background.png": {
    path: "assets/rsps-adventure-background.webp",
    width: 1672,
    height: 941,
  },
  "assets/images/wide_bright_medieval_fantasy_runescape_style_vill.png": {
    path: "assets/images/wide_bright_medieval_fantasy_runescape_style_vill.webp",
    width: 1914,
    height: 822,
  },
  "assets/rsps-gold-hub-logo.png": {
    path: "assets/rsps-gold-hub-logo.webp",
    width: 776,
    height: 305,
  },
  "assets/a6d9-avatar.png": {
    path: "assets/discord-profile-avatar.webp",
    width: 150,
    height: 150,
  },
  "assets/alora-logo.png": {
    path: "assets/alora-logo-640.webp",
    width: 640,
    height: 166,
    variants: [
      { path: "assets/alora-logo-320.webp", width: 320 },
    ],
    sizes: "(max-width: 600px) 44vw, 280px",
  },
  "assets/orion-logo.png": {
    path: "assets/orion-logo-640.webp",
    width: 640,
    height: 300,
    variants: [
      { path: "assets/orion-logo-320.webp", width: 320 },
    ],
    sizes: "(max-width: 600px) 44vw, 280px",
  },
  "assets/other-rsps-logo.png": {
    path: "assets/other-rsps-logo.webp",
    width: 850,
    height: 185,
    variants: [
      { path: "assets/other-rsps-logo-320.webp", width: 320 },
      { path: "assets/other-rsps-logo-640.webp", width: 640 },
    ],
    sizes: "(max-width: 600px) 44vw, 280px",
  },
  "assets/roat-pkz-logo.png": {
    path: "assets/roat-pkz-logo.webp",
    width: 497,
    height: 300,
    variants: [{ path: "assets/roat-pkz-logo-240.webp", width: 240 }],
    sizes: "(max-width: 600px) 44vw, 280px",
  },
  "assets/runex-logo.png": {
    path: "assets/runex-logo.webp",
    width: 576,
    height: 278,
    variants: [
      { path: "assets/runex-logo-240.webp", width: 240 },
    ],
    sizes: "190px",
  },
  "assets/ferox-logo.png": {
    path: "assets/ferox-logo.webp",
    width: 448,
    height: 284,
    variants: [{ path: "assets/ferox-logo-240.webp", width: 240 }],
    sizes: "190px",
  },
  "assets/near-reality-logo.png": {
    path: "assets/near-reality-logo.webp",
    width: 695,
    height: 259,
    variants: [
      { path: "assets/near-reality-logo-240.webp", width: 240 },
      { path: "assets/near-reality-logo-480.webp", width: 480 },
    ],
    sizes: "190px",
  },
  "assets/payment-icons/rs3-logo.png": {
    path: "assets/spawnpk-sales/payment-rs3.webp",
    width: 288,
    height: 102,
  },
});

const commercialOutputByServer = Object.freeze(
  Object.fromEntries(
    pages
      .filter(
        (page) =>
          page.language === "en" &&
          page.family.startsWith("commercial-") &&
          page.server,
      )
      .map((page) => [page.server, page.output]),
  ),
);

const reputationTextByLanguage = Object.freeze(
  Object.fromEntries(["en", "es"].map((language) => [language, formatReputationText(language)])),
);

export function renderCompatibilityScript(source, discord) {
  return String(source).replace(
    /var discordUsername = ["'][^"']+["'];/,
    `var discordUsername = ${JSON.stringify(discord.username)};`,
  );
}

export function assertAuthoredJavaScriptIsEnabled(page, pageScripts, inlineScripts) {
  if (page.features.js.length || (!pageScripts.js.trim() && !inlineScripts.js.trim())) return;
  throw new Error(
    `${page.source}: manifest disables JavaScript but the source contains page-local or inline JavaScript`,
  );
}

function canonicalUrl(page) {
  return `${site.origin}${page.pathname}`;
}

function translationsFor(page) {
  if (!page.translationKey) return [page];
  const cluster = translationClusters[page.translationKey];
  return [cluster.en, cluster.es];
}

function defaultTranslationFor(page) {
  return page.translationKey ? translationClusters[page.translationKey].en : page;
}

function publicPath(page) {
  return page.pathname;
}

function xmlEscape(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function createSitemap() {
  const records = pages.filter((page) => page.sitemap);
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
  ];
  for (const page of records) {
    lines.push("  <url>", `    <loc>${xmlEscape(canonicalUrl(page))}</loc>`);
    const translations = translationsFor(page);
    if (translations.length > 1) {
      for (const alternate of translations) {
        lines.push(
          `    <xhtml:link rel="alternate" hreflang="${alternate.language}" href="${xmlEscape(canonicalUrl(alternate))}" />`,
        );
      }
      lines.push(
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${xmlEscape(canonicalUrl(defaultTranslationFor(page)))}" />`,
      );
    }
    if (page.lastModified) lines.push(`    <lastmod>${page.lastModified}</lastmod>`);
    lines.push("  </url>");
  }
  lines.push("</urlset>");
  return lines.join("\n");
}

function addHeroPreload(html, page) {
  const home = page.family === "home";
  if (page.family === "commercial-featured") {
    // Desktop paints the scene as its largest image. Let CSS choose the player art by density.
    const scene = {
      impact: "impact-fight-caves",
      roatPkz: "roatpkz-hero-bg-1600",
      spawnPk: "spawnpk-wilderness",
    }[page.server];
    if (!scene) throw new Error(`Missing hero image for ${page.server}`);
    return html.replace(/<\/head>/i, `    <link rel="preload" as="image" media="(min-width: 981px)" href="/assets/img/heroes/${scene}.webp" type="image/webp" fetchpriority="high" />\n  </head>`);
  }
  if (!home) return html;
  // Match the hero media rules so the browser only prioritizes the visible scene.
  const links = [
    '    <link rel="preload" as="image" media="(max-width: 980px)" href="/assets/rsps-adventure-background.webp" type="image/webp" fetchpriority="high" />',
    '    <link rel="preload" as="image" media="(min-width: 981px)" href="/assets/images/rsps-market.webp" type="image/webp" fetchpriority="high" />',
  ];
  return html.replace(/<\/head>/i, links.join("\n") + "\n  </head>");
}

async function extractPageStylesheets(html, page, rootDir, readSource) {
  const files = [];
  const rendered = html.replace(/\s*<link\b[^>]*>\s*/gi, (tag) => {
    const attributes = parseAttributes(tag);
    const relations = String(attributes.rel || "").toLowerCase().split(/\s+/);
    if (!relations.includes("stylesheet")) return tag;
    const resolved = resolveLocalUrl(attributes.href, page.source, rootDir);
    if (!resolved || resolved.file === "styles.css" || !resolved.file.endsWith(".css")) {
      return tag;
    }
    files.push(resolved.file);
    return "\n";
  });
  const unique = [...new Set(files)];
  const chunks = await Promise.all(unique.map(async file =>
    `/* Page stylesheet: ${file} */\n${(await readSource(file)).replace(/\r\n?/g, "\n").trim()}`
  ));
  return { html: rendered, css: chunks.join("\n\n"), files: unique };
}

async function extractPageScripts(html, page, rootDir, readSource, minify) {
  const files = [];
  const rendered = html.replace(
    /\s*<script\b[^>]*\bsrc\s*=\s*["'][^"']+["'][^>]*><\/script>\s*/gi,
    (tag) => {
      const openingTag = tag.slice(tag.indexOf("<script"), tag.indexOf(">") + 1);
      const attributes = parseAttributes(openingTag);
      const resolved = resolveLocalUrl(attributes.src, page.source, rootDir);
      if (!resolved || resolved.file === "script.js" || !resolved.file.endsWith(".js")) {
        return tag;
      }
      files.push(resolved.file);
      return "\n";
    },
  );
  const unique = [...new Set(files)];
  const chunks = await Promise.all(unique.map(async file =>
    `/* Page runtime: ${file} */\n${minify(await readSource(file))}`
  ));
  return { html: rendered, js: chunks.join("\n\n"), files: unique };
}

export async function readStyleModules(rootDir) {
  const directory = path.join(rootDir, "src", "styles");
  const files = (await fs.readdir(directory)).filter(file => file.endsWith(".css")).sort();
  return new Map(await Promise.all(files.map(async file => [
    path.basename(file, ".css"),
    await fs.readFile(path.join(directory, file), "utf8"),
  ])));
}

async function copyStaticFiles(rootDir, outputDir, discord, styles, globalJs) {
  await copyTree(path.join(rootDir, "assets"), path.join(outputDir, "assets"));
  await writeText(path.join(outputDir, "styles.css"), composeStyles(styles, authoringStyles));
  const compatibilityScript = renderCompatibilityScript(globalJs, discord);
  await writeText(path.join(outputDir, "script.js"), compatibilityScript);
  await fs.writeFile(path.join(outputDir, ".nojekyll"), "", "utf8");
}

async function writeSiteMetadata(rootDir, outputDir) {
  const origin = new URL(site.origin);
  const sourceManifest = JSON.parse(
    await fs.readFile(
      path.join(rootDir, "src", "templates", "site.webmanifest.json"),
      "utf8",
    ),
  );
  const webManifest = {
    ...sourceManifest,
    name: site.name,
    short_name: site.name,
    start_url: "/",
    scope: "/",
  };
  await writeText(path.join(outputDir, "CNAME"), origin.hostname);
  await writeText(
    path.join(outputDir, "robots.txt"),
    `User-agent: *\nAllow: /\n\nSitemap: ${site.origin}/sitemap.xml`,
  );
  await writeText(
    path.join(outputDir, "site.webmanifest"),
    JSON.stringify(webManifest, null, 2),
  );
}

async function sourceMetadata(rootDir, styles, sources, runtimeFiles) {
  const assetInputs = (await discoverFiles(path.join(rootDir, "assets"))).map(
    (relative) => `assets/${relative}`,
  );
  const inputs = [...new Set([
    "styles.css",
    ...Array.from(styles.keys(), name => "src/styles/" + name + ".css"),
    "script.js",
    "src/templates/site.webmanifest.json",
    "tools/lib/storefront.mjs",
    "tools/lib/stack-quote.mjs",
    "src/data/site.mjs",
    "src/data/server-directory.mjs",
    "src/data/pages.mjs",
    "src/data/optimized-guide-images.json",
    "src/data/content-revisions.json",
    "tools/lib/content-revisions.mjs",
    "scripts/lib/html.mjs",
    "tools/build.mjs",
    "tools/lib/bundles.mjs",
    "tools/lib/files.mjs",
    "tools/lib/html-render.mjs",
    ...pages.map(({ source }) => source),
    ...runtimeFiles,
    ...assetInputs,
  ])].sort();
  const textExtensions = new Set([
    ".css",
    ".html",
    ".js",
    ".json",
    ".mjs",
    ".svg",
    ".txt",
    ".webmanifest",
    ".xml",
  ]);
  const sizes = new Map();
  async function digestPart(input) {
    const bytes = await (sources.get(input) ?? fs.readFile(path.join(rootDir, input)));
    if (input.startsWith("assets/")) sizes.set(input, Buffer.byteLength(bytes));
    const digestInput = textExtensions.has(path.extname(input).toLowerCase())
      ? bytes.toString("utf8").replace(/\r\n?/g, "\n")
      : bytes;
    return `${input}\0${sha256(digestInput)}\n`;
  }
  // Bound simultaneous asset reads and preserve the sorted digest order.
  const parts = [];
  const batchSize = 8;
  for (let i = 0; i < inputs.length; i += batchSize) {
    parts.push(...await Promise.all(inputs.slice(i, i + batchSize).map(digestPart)));
  }
  return { sourceDigest: sha256(parts.join("")), optimizedAssets: optimizedAssetStats(sizes) };
}

function optimizedAssetStats(sizes) {
  const stats = {};
  for (const [original, optimized] of Object.entries(OPTIMIZED_IMAGES)) {
    const originalBytes = sizes.get(original);
    const optimizedBytes = sizes.get(optimized.path);
    if (originalBytes === undefined || optimizedBytes === undefined) {
      throw new Error(`Missing asset in image pair: ${original} / ${optimized.path}`);
    }
    stats[original] = {
      output: optimized.path,
      originalBytes,
      optimizedBytes,
      savedBytes: originalBytes - optimizedBytes,
    };
  }
  return stats;
}

export async function buildSite({
  rootDir = projectRoot,
  outputDir = path.join(rootDir, "dist"),
  quiet = false,
} = {}) {
  const root = path.resolve(rootDir);
  const output = await recreateDirectory(root, outputDir);
  const styles = await readStyleModules(root);
  // Reuse the same text for both languages, the compatibility files and the manifest.
  // Each build starts fresh. Binary assets are only held for one digest batch.
  const sources = new Map([...styles].map(([name, css]) => [`src/styles/${name}.css`, css]));
  function readSource(file) {
    if (!sources.has(file)) sources.set(file, fs.readFile(path.join(root, file), "utf8"));
    return sources.get(file);
  }
  const globalJs = await readSource("script.js");
  await copyStaticFiles(root, output, DISCORD, styles, globalJs);
  await writeSiteMetadata(root, output);
  const manifestPages = {};
  const minifyStyles = memoizeMinifier(minifyCss);
  const minifyScript = memoizeMinifier(minifyJavaScript);
  const emitted = new Map();

  async function emitBundle(type, source) {
    const content = normalizeGeneratedText(source);
    const hash = contentHash(content);
    const relative = `assets/build/${type}/site.${hash}.${type}`;
    if (!emitted.has(relative)) {
      await writeText(path.join(output, relative), content);
      emitted.set(relative, content);
    } else if (emitted.get(relative) !== content) {
      throw new Error(`Bundle hash collision at ${relative}`);
    }
    return { path: relative, bytes: Buffer.byteLength(content), hash };
  }

  for (const page of pages) {
    let html = (await readSource(page.source)).replace(/\r\n?/g, "\n");
    html = renderStorefront(html, page);
    html = renderReputation(html, page, REPUTATION, reputationTextByLanguage);
    html = renderAnalytics(html, ANALYTICS);
    html = renderSkipLink(html, page, UI_COPY);
    html = renderStaticNavigation(html, page);
    const pageStyles = await extractPageStylesheets(html, page, root, readSource);
    html = pageStyles.html;
    const inlineStyles = extractInlineHeadStyles(html);
    html = inlineStyles.html;
    const pageScripts = await extractPageScripts(html, page, root, readSource, minifyScript);
    html = pageScripts.html;
    const inlineScripts = extractInlineRuntimeScripts(html);
    html = inlineScripts.html;

    assertAuthoredJavaScriptIsEnabled(page, pageScripts, inlineScripts);

    html = renderDiscordIdentity(html, DISCORD);
    html = renderPublishedRates(
      html,
      page,
      SERVERS,
      formatUsdAmount,
      commercialOutputByServer,
    );
    html = renderPaymentPolicy(html, page, PAYMENT_POLICY, {
      formatCommercialPaymentFaqAnswer,
      formatCommercialPaymentFaqQuestion,
    });
    html = renderSupportedServersFaq(
      html,
      page,
      formatSupportedServersFaqAnswer(page.language),
    );

    const canonicalResult = renderCanonicalAndLanguages(html, page, {
      canonicalUrl,
      translationsFor,
      defaultTranslationFor,
      publicPath,
    });
    html = canonicalResult.html;
    html = renderRevisionDate(html, page);
    const jsonLdResult = synchronizeJsonLd(html, page, {
      canonical: canonicalResult.canonical,
      previousCanonical: canonicalResult.previousCanonical,
      discord: DISCORD,
      reputation: REPUTATION,
    });
    html = rewriteOptimizedImageSources(jsonLdResult.html, OPTIMIZED_IMAGES);
    html = rewriteBrandImages(html);

    const plan = pageStylePlan(page);
    const localCss = [pageStyles.css, inlineStyles.css].filter(Boolean).join("\n\n");
    const css = await emitBundle("css", createPageCss(styles, plan, localCss, minifyStyles));
    html = rewriteGlobalStylesheet(html, `/${css.path}`);

    let jsRecord = null;
    if (page.features.js.length) {
      const js = await emitBundle("js",
        createPageJs(globalJs, page, DISCORD, pageScripts.js, inlineScripts.js, minifyScript));
      const rewrittenScript = rewriteGlobalScript(html, `/${js.path}`);
      if (!rewrittenScript.replaced) {
        throw new Error(`${page.source}: manifest expects JavaScript but source has no script.js`);
      }
      html = rewrittenScript.html;
      jsRecord = {
        ...js,
        features: page.features.js,
        sources: pageScripts.files,
      };
    } else {
      const scriptResult = rewriteGlobalScript(html, "");
      if (scriptResult.replaced) {
        throw new Error(`${page.source}: manifest disables JavaScript but source loads script.js`);
      }
    }

    html = addHeroPreload(html, page);
    await writeText(path.join(output, page.output), html);
    manifestPages[page.output] = {
      pathname: page.pathname,
      canonical: canonicalResult.canonical,
      language: page.language,
      family: page.family,
      server: page.server,
      faqCount: jsonLdResult.faqCount,
      css: {
        ...css,
        features: page.features.css,
        sources: pageStyles.files,
        modules: plan,
      },
      js: jsRecord,
    };
  }

  await writeText(path.join(output, "sitemap.xml"), createSitemap());
  // Keep compatibility URLs for the page runtimes, never unrelated local scripts.
  const runtimeFiles = new Set(Object.values(manifestPages).flatMap(
    page => [...page.css.sources, ...(page.js?.sources ?? [])],
  ));
  for (const file of runtimeFiles) {
    if (path.basename(file) === file) {
      await fs.copyFile(path.join(root, file), path.join(output, file));
    }
  }
  const { sourceDigest, optimizedAssets } = await sourceMetadata(root, styles, sources, runtimeFiles);
  const manifest = {
    version: 1,
    sourceDigest,
    publicPageCount: pages.filter(({ indexable }) => indexable).length,
    pages: manifestPages,
    optimizedAssets,
  };
  await writeText(path.join(output, "build-manifest.json"), JSON.stringify(manifest, null, 2));

  if (!quiet) {
    const cssBytes = Object.values(manifestPages).reduce((sum, record) => sum + record.css.bytes, 0);
    const jsBytes = Object.values(manifestPages).reduce((sum, record) => sum + (record.js?.bytes || 0), 0);
    console.log(
      `Built ${pages.length} pages in ${output} (${cssBytes.toLocaleString("en-US")} CSS bytes, ${jsBytes.toLocaleString("en-US")} JavaScript bytes across page bundles).`,
    );
  }
  return { outputDir: output, manifest };
}

function parseCliOutput(args) {
  const inline = args.find((argument) => argument.startsWith("--out="));
  if (inline) return path.resolve(inline.slice("--out=".length));
  const index = args.indexOf("--out");
  return index >= 0 && args[index + 1] ? path.resolve(args[index + 1]) : null;
}

const invokedAsScript = process.argv[1]
  ? path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
  : false;
if (invokedAsScript) {
  const requestedOutput = parseCliOutput(process.argv.slice(2));
  await buildSite({
    rootDir: projectRoot,
    outputDir: requestedOutput || path.join(projectRoot, "dist"),
  });
}
