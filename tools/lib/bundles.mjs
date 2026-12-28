import { minify_sync } from "terser";

// The source preview imports this entire cascade in order. A page gets each
// layer with no feature names, or with at least one matching feature.
const layers = [
  ["tokens"],
  ["roat-pkz-money-making", "roat-pkz-money-making"],
  ["base"],
  ["language-switcher", "language-switcher"],
  ["components"],
  ["commercial-hero", "commerce"],
  ["commercial-links", "commercial-standard"],
  // The Impact hub combines directory cards with the article hero logo.
  ["guide-cards", "guide-index", "impact-guide-hub"],
  ["guide-layout", "guide-article", "impact-guide-hub"],
  ["commercial-contact", "commercial-standard"],
  ["shared-layout"],
  ["server-guides", "roat-pkz-guides", "spawnpk-guides", "roat-pkz-guide-hub", "spawnpk-guide-hub"],
  ["guide-faq", "guide-faq"],
  ["discord-cta"],
  ["impact-donator-ranks", "impact-donator-ranks"],
  ["impact-money-making", "impact-money-making"],
  ["money-calculator", "impact-money-making"],
  ["impact-money-methods", "impact-money-making"],
  ["money-responsive", "impact-money-making"],
  ["navigation"],
  ["guide-directory", "server-guide-hub"],
  ["impact-slayer", "impact-slayer"],
  ["impact-hunter", "impact-hunter"],
  ["impact-thieving", "impact-thieving"],
  ["roat-pkz-starter", "roat-pkz-starter"],
  ["roat-pkz-donator-ranks", "roat-pkz-donator-ranks"],
  ["guide-context", "guide-header"],
  ["related-guides", "guide-article"],
  ["payment-options", "payment-options"],
  ["reputation", "reputation"],
];

export const authoringStyles = Object.freeze(layers.map(([name]) => name));

export function pageStylePlan(page) {
  const enabled = new Set(page.features.css);
  const before = [];
  const after = [];
  if (page.family === "error") return { before: ["error-page"], after };

  const stackShop = page.family === "commercial-featured";
  for (const [name, ...features] of layers) {
    if (features.length && !features.some(feature => enabled.has(feature))) continue;
    before.push(name);
    if (stackShop && name === "commercial-hero") before.push(page.server, "gold-shop");
  }

  if (enabled.has("commerce") || page.family === "home") after.push("discord-identity", "storefront-common");
  if (enabled.has("commerce")) after.push("storefront");
  if (page.family === "commercial-standard") after.push("standard-shop");
  if (stackShop || page.family === "home") after.push("discord-art");
  if (stackShop) after.push("stack-calculator");
  if (stackShop && page.server !== "spawnPk") after.push("stack-order");
  if (page.family === "home") after.push("home-server-picker", "home-buttons", "server-directory", "home-trading");
  if (page.family === "guide-article") after.push("guide-reading");
  // Roat uses the calculator after local overrides. Impact includes both
  // modules at their original positions among the money-making styles.
  if (enabled.has("shared-money-calculator") && !enabled.has("impact-money-making")) {
    after.push("money-calculator", "money-responsive");
  }
  if (page.family.startsWith("guide-")) after.push("guide-actions");
  return { before, after };
}

export function composeStyles(modules, names) {
  return names.map(name => {
    const source = modules.get(name);
    if (!source?.trim()) throw new Error("Missing stylesheet module: " + name);
    return source.trim().replace(/\r\n?/g, "\n");
  }).join("\n\n");
}

function isPreservedBundleComment(comment) {
  return /^\/\*!/.test(comment) ||
    /^\/\* Page (?:stylesheet|runtime): /.test(comment);
}

export function minifyCss(source) {
  const input = String(source).replace(/\r\n?/g, "\n");
  let output = "";
  // Testing the growing output on every whitespace run repeatedly flattens it.
  let last = "";
  let quote = "";
  let escaped = false;
  let pendingSpace = false;

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    const next = input[index + 1];
    if (quote) {
      output += character;
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === quote) {
        quote = "";
        last = character;
      }
      continue;
    }
    if (character === '"' || character === "'") {
      if (pendingSpace && last && !/[{}:;,>~(]/.test(last)) output += " ";
      pendingSpace = false;
      quote = character;
      output += character;
      continue;
    }
    if (character === "/" && next === "*") {
      const end = input.indexOf("*/", index + 2);
      if (end < 0) throw new Error("Unterminated CSS comment");
      const comment = input.slice(index, end + 2);
      if (isPreservedBundleComment(comment)) {
        output = output.replace(/[ \t]+$/g, "");
        if (last && last !== "\n") output += "\n";
        output += `${comment}\n`;
        last = "\n";
        pendingSpace = false;
      } else {
        pendingSpace = true;
      }
      index = end + 1;
      continue;
    }
    if (/\s/.test(character)) {
      pendingSpace = true;
      continue;
    }
    if (pendingSpace && last &&
        !/[{}:;,>~(\n]/.test(last) && !/[{};,>~)]/.test(character)) {
      output += " ";
    }
    pendingSpace = false;
    output += character;
    last = character;
  }
  if (quote) throw new Error("Unterminated CSS string");
  return output.trim();
}

// Instantiate per build. The exact input includes all local overrides and
// generated values, even when two pages share a feature list or file name.
export function memoizeMinifier(minify) {
  const results = new Map();
  return source => {
    if (!results.has(source)) results.set(source, minify(source));
    return results.get(source);
  };
}

// Only shorten local names and compact statements within each script. Page
// runtimes share globals, so avoid cross-script inlining and dead-code removal.
export function minifyJavaScript(source) {
  return minify_sync(String(source), {
    compress: {
      defaults: false,
      booleans: true,
      conditionals: true,
      if_return: true,
      join_vars: true,
      sequences: true,
    },
    mangle: { toplevel: false },
    format: { comments: /^!|@license|@preserve/i },
  }).code;
}

const JS_FEATURES = {
  "copy-buttons": ["initCopyButtons"],
  "commercial-faq": ["initCommercialFaq"],
  "order-amount": ["initAmountPaste"],
  "impact-rank-calculator": ["initAmountPaste", "normalizeDecimal", "initImpactRankCalculator"],
  "impact-profit-calculator": ["initAmountPaste", "normalizeDecimal", "initImpactProfitCalculator"],
  "impact-slayer-tier-helper": ["initImpactSlayerTierHelper"],
  "impact-slayer-directory": ["initImpactSlayerDirectory"],
  "impact-hunter-planner": ["initImpactHunterPlanner"],
  "impact-thieving-planner": ["initImpactThievingPlanner"],
  "roat-pkz-command-directory": ["initRoatCommandDirectory"],
  // Both features use the same function, which calls normalizeDecimal.
  "roat-pkz-method-finder": ["normalizeDecimal", "initRoatMoneyMakingGuide"],
  "roat-pkz-profit-calculator": ["initAmountPaste", "normalizeDecimal", "initRoatMoneyMakingGuide"],
  "roat-pkz-rank-finder": ["initRoatDonatorRankFinder"],
  "spawnpk-rank-calculator": ["initAmountPaste"],
  "spawnpk-profit-calculator": ["initAmountPaste"],
};

const FEATURE_FUNCTIONS = new Set(Object.values(JS_FEATURES).flat());

function rewriteCssAssetUrls(source) {
  return source
    .replace(/assets\/img\/heroes\/impact-hero-bg\.webp/g, "assets/img/heroes/impact-hero-bg-1600.webp")
    .replace(/url\((['"]?)assets\//g, "url($1/assets/")
    .replace(
      /assets\/rsps-adventure-background\.png/g,
      "assets/rsps-adventure-background.webp",
    )
    .replace(
      /assets\/images\/wide_bright_medieval_fantasy_runescape_style_vill\.png/g,
      "assets/images/wide_bright_medieval_fantasy_runescape_style_vill.webp",
    );
}

export function createPageCss(modules, plan, inlineCss = "", minify = minifyCss) {
  const bundled = [
    composeStyles(modules, plan.before),
    inlineCss.trim(),
    composeStyles(modules, plan.after),
  ].filter(Boolean).join("\n\n");
  return minify(rewriteCssAssetUrls(bundled));
}

function removeFunction(source, name) {
  const marker = `  function ${name}(`;
  const start = source.indexOf(marker);
  if (start < 0) throw new Error(`Missing JavaScript function: ${name}`);
  const next = source.indexOf("\n  function ", start + marker.length);
  if (next < 0) throw new Error(`Could not find the boundary after JavaScript function ${name}`);
  return source.slice(0, start) + source.slice(next + 1);
}

function removeInitializerCall(source, name) {
  const call = new RegExp(`^[ \\t]*${name}\\(\\);\\r?\\n`, "gm");
  if (source.match(call)?.length !== 1) {
    throw new Error(`Expected one standalone initializer for ${name}`);
  }
  return source.replace(call, "");
}

function removeDataRange(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start + startMarker.length);
  if (start < 0 || end < 0) {
    throw new Error(`Missing JavaScript data markers: ${startMarker} -> ${endMarker}`);
  }
  return source.slice(0, start) + source.slice(end);
}

function selectedFunctionNames(page) {
  const selected = new Set();
  for (const feature of page.features.js) {
    for (const name of JS_FEATURES[feature] || []) selected.add(name);
  }
  return selected;
}

export function createPageJs(globalJs, page, discord, pageJs = "", inlineJs = "", minify = minifyJavaScript) {
  let bundled = String(globalJs).replace(/\r\n?/g, "\n");
  const selected = selectedFunctionNames(page);
  const includesLanguage = page.features.js.includes("language-switcher");

  bundled = bundled.replace(
    /var discordUsername = ["'][^"']+["'];/,
    `var discordUsername = ${JSON.stringify(discord.username)};`,
  );

  if (!includesLanguage) {
    bundled = removeDataRange(
      bundled,
      "  function languageStorage(",
      "  var impactSlayerTaskTiers = [",
    );
    bundled = removeInitializerCall(bundled, "initLanguageSwitcher");
  }

  if (!selected.has("initImpactSlayerTierHelper") && !selected.has("initImpactSlayerDirectory")) {
    bundled = removeDataRange(
      bundled,
      "  var impactSlayerTaskTiers = [",
      "  var impactHunterData = {",
    );
  }
  if (!selected.has("initImpactHunterPlanner")) {
    bundled = removeDataRange(
      bundled,
      "  var impactHunterData = {",
      "  var impactThievingData = {",
    );
  }
  if (!selected.has("initImpactThievingPlanner")) {
    bundled = removeDataRange(
      bundled,
      "  var impactThievingData = {",
      "  function reportInteraction(action, element) {",
    );
  }

  for (const name of FEATURE_FUNCTIONS) {
    if (!selected.has(name)) {
      bundled = removeFunction(bundled, name);
      if (name.startsWith("init")) bundled = removeInitializerCall(bundled, name);
    }
  }

  bundled = bundled.replace(/(["'])assets\//g, "$1/assets/");
  // Keep each page script independently verifiable against its source.
  return [minify(bundled), pageJs, inlineJs && minify(inlineJs)].filter(Boolean).join("\n");
}
