import { inventoryStack } from "./stack-quote.mjs";
import { ORDER_LIMITS, SITE_NAME } from "../../src/data/site.mjs";
import {
  extractVisibleFaqs,
  parseAttributes,
  parseJsonLdScripts,
  scanHtmlTags,
} from "../../scripts/lib/html.mjs";

function escapeAttribute(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");
}

function escapeHtmlText(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function typeIncludes(node, expected) {
  return (
    node?.["@type"] === expected ||
    (Array.isArray(node?.["@type"]) && node["@type"].includes(expected))
  );
}

function flattenNodes(value) {
  if (Array.isArray(value?.["@graph"])) return value["@graph"];
  if (Array.isArray(value)) return value;
  return value && typeof value === "object" ? [value] : [];
}

function replaceStrings(value, replacer) {
  if (typeof value === "string") return replacer(value);
  if (Array.isArray(value)) return value.map((item) => replaceStrings(item, replacer));
  if (!value || typeof value !== "object") return value;
  for (const [key, child] of Object.entries(value)) {
    value[key] = replaceStrings(child, replacer);
  }
  return value;
}

export function setTagAttribute(tag, name, value) {
  const escaped = escapeAttribute(value);
  const pattern = new RegExp(`(\\s${name}\\s*=\\s*)(?:"[^"]*"|'[^']*'|[^\\s"'=<>]+)`, "i");
  if (pattern.test(tag)) return tag.replace(pattern, (_, prefix) => `${prefix}"${escaped}"`);
  return tag.replace(/\s*\/?>$/, (ending) => ` ${name}="${escaped}"${ending}`);
}

export function extractInlineHeadStyles(html) {
  const headMatch = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
  if (!headMatch) return { html, css: "" };

  const styles = [];
  const rewrittenHead = headMatch[0].replace(
    /<noscript\b[^>]*>[\s\S]*?<\/noscript\s*>|\s*<style\b([^>]*)>([\s\S]*?)<\/style>\s*/gi,
    (match, attributes, css) => {
      // A no-JavaScript fallback must not become unconditional bundle CSS.
      if (css === undefined) return match;
      const attrs = parseAttributes(`<style${attributes}>`);
      if (attrs.media) {
        styles.push(`@media ${attrs.media} {\n${css.trim()}\n}`);
      } else {
        styles.push(css.trim());
      }
      return "\n";
    },
  );

  return {
    html: html.slice(0, headMatch.index) + rewrittenHead + html.slice(headMatch.index + headMatch[0].length),
    css: styles.filter(Boolean).join("\n\n"),
  };
}

export function extractInlineRuntimeScripts(html) {
  const scripts = [];
  const rewritten = html.replace(
    /\s*<script\b([^>]*)>([\s\S]*?)<\/script>\s*/gi,
    (match, attributes, source) => {
      const attrs = parseAttributes(`<script${attributes}>`);
      const type = String(attrs.type || "").trim().toLowerCase();
      if (
        attrs.src ||
        (type && !["text/javascript", "application/javascript", "module"].includes(type))
      ) {
        return match;
      }
      scripts.push(source.trim());
      return "\n";
    },
  );
  return { html: rewritten, js: scripts.filter(Boolean).join("\n\n") };
}

export function renderAnalytics(html, analytics) {
  if (!analytics?.scriptUrl || !analytics?.domain) return html;
  const withoutExisting = html.replace(
    /\s*<script\b(?=[^>]*\bdata-rsps-analytics\b)[^>]*><\/script>\s*/gi,
    "\n",
  );
  const tag = `<script defer data-rsps-analytics data-domain="${escapeAttribute(analytics.domain)}" src="${escapeAttribute(analytics.scriptUrl)}"></script>`;
  if (!/<\/head>/i.test(withoutExisting)) throw new Error("Page is missing a closing head element");
  return withoutExisting.replace(/<\/head>/i, `  ${tag}\n  </head>`);
}

export function renderSkipLink(html, page, uiCopy) {
  const text = uiCopy?.[page.language]?.skipToContent;
  if (!text) throw new Error(`${page.source}: missing localized skip-link copy`);

  let rendered = html.replace(
    /\s*<a\b(?=[^>]*\bclass=["'][^"']*\bskip-link\b[^"']*["'])[^>]*>[\s\S]*?<\/a>\s*/gi,
    "\n",
  );
  const mainTag = rendered.match(/<main\b[^>]*>/i)?.[0];
  if (!mainTag) throw new Error(`${page.source}: missing main element for skip-link target`);
  const mainId = parseAttributes(mainTag).id || "main";
  if (!parseAttributes(mainTag).id) {
    rendered = rendered.replace(mainTag, setTagAttribute(mainTag, "id", mainId));
  }

  const link = `<a class="skip-link" href="#${escapeAttribute(mainId)}">${escapeHtmlText(text)}</a>`;
  if (!/<body\b[^>]*>/i.test(rendered)) throw new Error(`${page.source}: missing body element`);
  return rendered.replace(/<body\b[^>]*>/i, (tag) => `${tag}\n    ${link}`);
}

function replaceReputationText(html, key, value) {
  const escapedKey = escapeRegExp(key);
  const pattern = new RegExp(
    `(<([a-z][\\w:-]*)\\b(?=[^>]*\\bdata-reputation-text=["']${escapedKey}["'])[^>]*>)[\\s\\S]*?(<\\/\\2>)`,
    "gi",
  );
  return html.replace(pattern, (match, opening, tagName, closing) =>
    opening + escapeHtmlText(value) + closing
  );
}

export function renderReputation(html, page, reputation, textByLanguage) {
  const text = textByLanguage?.[page.language];
  if (!text) return html;
  let rendered = html;

  for (const [key, value] of Object.entries(text)) {
    rendered = replaceReputationText(rendered, key, value);
  }
  rendered = rendered.replace(/<a\b[^>]*\bdata-reputation-link=["'][^"']+["'][^>]*>/gi, (tag) => {
    const key = parseAttributes(tag)["data-reputation-link"];
    const profileUrl = reputation?.[key]?.profileUrl;
    return profileUrl
      ? setTagAttribute(setTagAttribute(tag, "href", profileUrl), "target", "_blank")
      : tag;
  });
  return rendered;
}

export function createDiscordIdentityReplacer(discord) {
  const displayName = discord.displayName || discord.username.toUpperCase();
  const aliases = new Set([
    discord.username,
    displayName,
    ...(discord.aliases || []),
    ...(discord.templateUsernames || []),
  ].filter(Boolean));
  const aliasPattern = new RegExp(`\\b(?:${[...aliases].sort((a, b) => b.length - a.length).map(escapeRegExp).join("|")})\\b`, "gi");
  const ownedIds = new Set([discord.userId, ...(discord.previousUserIds || []), ...(discord.templateUserIds || [])]);
  const profilePattern = /^https:\/\/discord\.com\/users\/\d{15,22}$/;
  function replaceIdentity(value, escape = String) {
    // URL tokens are independent identities, even when displayed as plain text.
    return value.split(/(https?:\/\/[^\s<>"']+)/g).map(part => {
      if (/^https?:\/\//.test(part)) return profilePattern.test(part) ? discord.profileUrl : part;
      return part.replace(aliasPattern, match => escape(match === match.toUpperCase() ? displayName : discord.username))
        .replace(/\b\d{17,20}\b/g, match => ownedIds.has(match) ? discord.userId : match);
    }).join("");
  }
  return replaceIdentity;
}

export function renderDiscordIdentity(html, discord) {
  const replaceIdentity = createDiscordIdentityReplacer(discord);
  const profilePattern = /^https:\/\/discord\.com\/users\/\d{15,22}$/;
  const voidTags = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
  const rawTags = new Set(["script", "style", "template"]);
  const textAttributes = new Set(["alt", "title", "aria-label", "data-discord-username", "data-discord-user-id"]);
  const replaceText = value => value.split(/(<!--[\s\S]*?-->)/g)
    .map(part => part.startsWith("<!--") ? part : replaceIdentity(part, escapeHtmlText)).join("");
  const stack = [];
  let rendered = "";
  let cursor = 0;
  for (const tag of scanHtmlTags(html)) {
    const blocked = stack.at(-1)?.blocked || false;
    const gap = html.slice(cursor, tag.startOffset);
    rendered += blocked ? gap : replaceText(gap);
    let outputTag = tag.raw;
    if (tag.closing) {
      const index = stack.findLastIndex(entry => entry.name === tag.name);
      if (index >= 0) stack.length = index;
    } else {
      const href = tag.attributes.href || "";
      const historical = tag.attributes["data-identity"] === "historical" ||
        (tag.name === "a" && /^https?:\/\//.test(href) && !profilePattern.test(href));
      const protectedContent = blocked || historical || rawTags.has(tag.name);
      if (!blocked && !historical) {
        for (const [name, value] of Object.entries(tag.attributes)) {
          let replacement = value;
          if (name === "href" && profilePattern.test(value)) replacement = discord.profileUrl;
          else if (textAttributes.has(name) || (tag.name === "meta" && name === "content")) {
            replacement = replaceIdentity(value);
          }
          if (replacement !== value) outputTag = setTagAttribute(outputTag, name, replacement);
        }
      }
      if (!tag.selfClosing && !voidTags.has(tag.name)) stack.push({ name: tag.name, blocked: protectedContent });
    }
    rendered += outputTag;
    cursor = tag.endOffset;
  }
  const tail = html.slice(cursor);
  return rendered + (stack.at(-1)?.blocked ? tail : replaceText(tail));
}

// Home aliases remain accessible, but navigation must support the canonical
// directory routes. Never rewrite strings inside scripts, styles or comments.
export function renderCanonicalHomeLinks(html, canonical) {
  const base = new URL(canonical);
  let rendered = html;
  for (const token of scanHtmlTags(html).reverse()) {
    if (token.closing || token.name !== "a") continue;
    const href = token.attributes.href;
    if (!href || /^[#?]/.test(href) || "download" in token.attributes) continue;
    let target;
    try { target = new URL(href, base); } catch { continue; }
    if (target.origin !== base.origin || target.username || target.password) continue;
    const pathname = target.pathname === "/index.html" ? "/"
      : target.pathname === "/es/index.html" ? "/es/" : null;
    if (!pathname) continue;
    const suffix = href.match(/[?#][\s\S]*$/)?.[0] || "";
    const tag = token.raw.replace(
      /(\shref\s*=\s*)(?:"[^"]*"|'[^']*'|[^\s>]+)/i,
      () => ` href="${escapeAttribute(pathname + suffix)}"`,
    );
    rendered = rendered.slice(0, token.startOffset) + tag + rendered.slice(token.endOffset);
  }
  return rendered;
}

export function renderCanonicalAndLanguages(html, page, context) {
  const canonical = context.canonicalUrl(page);
  const sourceCanonical = html.match(
    /<link\b(?=[^>]*\brel\s*=\s*["']canonical["'])[^>]*>/i,
  )?.[0];
  const previousCanonical = sourceCanonical
    ? parseAttributes(sourceCanonical).href || canonical
    : canonical;

  let rendered = html.replace(
    /<link\b(?=[^>]*\brel\s*=\s*["']alternate["'])(?=[^>]*\bhreflang\s*=)[^>]*>\s*/gi,
    "",
  );

  const canonicalPattern = /<link\b(?=[^>]*\brel\s*=\s*["']canonical["'])[^>]*>/i;
  if (!canonicalPattern.test(rendered) && page.indexable) {
    throw new Error(`${page.source}: missing canonical link in source template`);
  }

  if (page.indexable) {
    rendered = rendered.replace(/<meta\b[^>]*>/gi, tag => {
      const attrs = parseAttributes(tag);
      if (attrs.name !== "robots" || attrs.content !== "index, follow") return tag;
      return setTagAttribute(tag, "content", "index, follow, max-image-preview:large");
    });
    const alternates = context.translationsFor(page);
    const alternateLinks = alternates.length > 1
      ? [
          ...alternates.map(
            (alternate) =>
              `    <link rel="alternate" hreflang="${alternate.language}" href="${context.canonicalUrl(alternate)}" />`,
          ),
          `    <link rel="alternate" hreflang="x-default" href="${context.canonicalUrl(context.defaultTranslationFor(page))}" />`,
        ].join("\n")
      : "";
    rendered = rendered.replace(canonicalPattern, (tag) => {
      const updated = setTagAttribute(tag, "href", canonical);
      return alternateLinks ? `${updated}\n${alternateLinks}` : updated;
    });
  }

  rendered = rendered.replace(
    /<meta\b(?=[^>]*(?:property|name)\s*=\s*["']og:url["'])[^>]*>/gi,
    (tag) => setTagAttribute(tag, "content", canonical),
  );

  const translations = page.translationKey
    ? new Map(context.translationsFor(page).map((record) => [record.language, record]))
    : new Map();
  rendered = rendered.replace(/<a\b[^>]*>/gi, (tag) => {
    const attrs = parseAttributes(tag);
    // Only authored language controls opt into route rewriting. `hreflang` is
    // valid on ordinary links and must not make them translation controls.
    const language = attrs["data-language-code"];
    if (!language || !translations.has(language)) return tag;
    return setTagAttribute(tag, "href", context.publicPath(translations.get(language)));
  });

  const previousOrigin = new URL(previousCanonical).origin;
  const canonicalOrigin = new URL(canonical).origin;
  if (previousOrigin !== canonicalOrigin) {
    rendered = rendered.split(previousOrigin).join(canonicalOrigin);
  }

  rendered = renderCanonicalHomeLinks(rendered, canonical);
  return { html: rendered, canonical, previousCanonical };
}

function replaceFaqItem(html, question, answer, matcher) {
  // A disclosure may have no answer paragraph. Never consume the next item.
  return html.replace(
    /<details\b([^>]*)>\s*<summary\b([^>]*)>((?:(?!<\/summary>)[\s\S])*?)<\/summary>\s*<p\b([^>]*)>((?:(?!<\/details>)[\s\S])*?)<\/p>\s*<\/details>/gi,
    (match, detailsAttributes, summaryAttributes, currentQuestion, paragraphAttributes) => {
      if (!matcher(currentQuestion)) return match;
      const renderedQuestion = question ?? currentQuestion;
      return `<details${detailsAttributes}><summary${summaryAttributes}>${renderedQuestion}</summary><p${paragraphAttributes}>${answer}</p></details>`;
    },
  );
}

export function renderPaymentPolicy(html, page, paymentPolicy, helpers = {}) {
  const localized = paymentPolicy.fragments[page.language];
  if (!localized) return html;
  let rendered = html;

  // Use explicit copy keys so reorganizing payment rows or changing classes
  // cannot silently attach the wrong terms to a payment method.
  rendered = rendered.replace(
    /(<(p|h2|h3)\b[^>]*data-payment-copy="(homepage|faq)\.([a-zA-Z]+)"[^>]*>)[\s\S]*?(<\/\2>)/g,
    (_, opening, tag, group, key, closing) => {
      const value = localized[group]?.[key];
      if (typeof value !== "string") throw new Error(`Unknown payment copy: ${group}.${key}`);
      return opening + escapeHtmlText(value) + closing;
    },
  );

  if (page.family === "home") {
    if (localized.faq) {
      const faq = localized.faq;
      const entries = [
        [faq.marketplaceQuestion, faq.marketplaceAnswer, /Apple Pay|Visa|Mastercard/i],
        [faq.directQuestion, faq.directAnswer, /cryptocurrency|RuneScape gold/i],
        [faq.processorQuestion, faq.processorAnswer, /process payments/i],
        [faq.confirmationQuestion, faq.confirmationAnswer, /confirm before payment/i],
        [faq.websitePurchaseQuestion, faq.websitePurchaseAnswer, /comprar directamente/i],
        [faq.deliveryQuestion, faq.deliveryAnswer, /c[oó]mo se entrega/i],
        [faq.availabilityQuestion, faq.availabilityAnswer, /disponibilidad en todo momento/i],
      ];
      for (const [question, answer, matcher] of entries) {
        if (!question || !answer) continue;
        rendered = replaceFaqItem(rendered, question, answer, (current) => matcher.test(current));
      }
    }
  }

  if (
    page.language === "en" &&
    page.family.startsWith("commercial-") &&
    page.server &&
    localized.commercialFaq
  ) {
    const question = helpers.formatCommercialPaymentFaqQuestion?.(page.server);
    const answer = helpers.formatCommercialPaymentFaqAnswer?.(page.server);
    if (question && answer) {
      rendered = replaceFaqItem(
        rendered,
        question,
        answer,
        (current) => current === question || /payment methods/i.test(current),
      );
    }
  }
  return rendered;
}

export function renderSupportedServersFaq(html, page, answer) {
  if (page.family !== "home" || !answer) return html;
  const matcher = page.language === "es"
    ? /servidores RSPS son compatibles/i
    : /RSPS servers are supported/i;
  return replaceFaqItem(html, null, answer, (current) => matcher.test(current));
}

const HEADLINE_RATE = "{{headlineRate}}";

function applyRateToText(value, server, formatUsdAmount, { family, language = "en", source = "HTML" }) {
  if (!server.publishedRate) {
    if (value.includes(HEADLINE_RATE) || /\bdata-rate-(?:amount|usd)\b|\$\d+(?:[.,]\d+)?(?:<\/strong>)?\s+(?:per|por)\s+/i.test(value)) {
      throw new Error(`${source}: ${server.id} has no published rate, but its HTML still advertises a price. Remove the authored price and estimate markers before hiding the rate.`);
    }
    return value;
  }
  if (!server.currency.units) throw new Error(`${source}: ${server.id} has a published rate without currency units.`);
  const price = "$" + formatUsdAmount(server.publishedRate.usd, { fractionDigits: server.publishedRate.fractionDigits, locale: language });
  value = value.replace(/(<strong\b[^>]*\bdata-rate-amount(?:="[^"]*")?[^>]*>)[\s\S]*?(<\/strong>)/g,
    (_, opening, closing) => {
      let tag = setTagAttribute(opening, "data-rate-usd", String(server.publishedRate.usd));
      if (server.tiers) tag = setTagAttribute(tag, "data-tiers", JSON.stringify(server.tiers));
      return tag + HEADLINE_RATE + closing;
    });
  const currentUnits = server.currency.units;
  const templateUnits = server.currency.templateUnits || currentUnits;
  const unitValues = [...new Set(
    ["short", "long"].flatMap((style) => [currentUnits[style], templateUnits[style]]).filter(Boolean),
  )].sort((left, right) => right.length - left.length);
  const unitPattern = unitValues.map(escapeRegExp).join("|");
  // Featured shops also show other tiers and sales examples. Only marked
  // prices advertise the best rate. Legacy directory cards and flat-rate
  // stores still use a literal price followed by a unit.
  const headline = escapeRegExp(HEADLINE_RATE);
  const amount = family === "commercial-featured" ? headline : `(?:${headline}|\\$\\d+(?:[.,]\\d+)?)`;
  const pattern = new RegExp(
    `${amount}(</strong>)?(\\s+)(?:per|por)(\\s+)(?:${unitPattern})\\b`,
    "gi",
  );
  const connector = language === "es" ? "por" : "per";
  return value.replace(pattern, (_, closing = "", before, after) =>
    `${price}${closing}${before}${connector}${after}${currentUnits.short}`
  ).replaceAll(HEADLINE_RATE, price);
}

// The first paint reserves exactly the same space as the interactive quote.
function renderSpawnEstimate(html, server, locale) {
  if (!server.publishedRate || !html.includes('id="spawnpk-estimate"')) return html;
  const input = parseAttributes(html.match(/<input\b[^>]*id="spawnpk-amount"[^>]*>/)?.[0] || "");
  const qty = Number(input.placeholder);
  if (input.value || !Number.isInteger(qty) || String(qty) !== input.placeholder ||
      qty < server.minimumUnits || qty > ORDER_LIMITS.maximum) {
    throw new Error("SpawnPK requires an empty amount and a valid example placeholder");
  }
  const rate = server.tiers.findLast(tier => qty >= tier.from).usd;
  const usd = new Intl.NumberFormat(locale === "es" ? "es-ES" : "en-US", {
    minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always",
  });
  const money = value => "$" + usd.format(value);
  const formatted = money(qty * Math.round(rate * 100) / 100);
  const bagsPerT = 1e12 / server.currency.cashBagValueCoins;
  const bags = qty * bagsPerT;
  html = html.replaceAll("{{bagsPerT}}", bagsPerT.toLocaleString(locale, { useGrouping: "always" }));
  const { size, label: stack } = inventoryStack(bags);
  return html.replaceAll("{{exampleT}}", qty + "T").replace(/(<p id="spawnpk-estimate"[^>]*?) hidden>([\s\S]*?)<\/p>/, (_, start, body) => {
    return setTagAttribute(start + ">", "data-bag-value", String(server.currency.cashBagValueCoins)) + body
      .replace(/(<span id="spawnpk-bag-stack"[^>]*)>/, (_, tag) => tag + ' data-stack-size="' + size + '">' + stack)
      .replace(/<span id="spawnpk-rate"[^>]*>/, tag => tag + "<span>" + money(rate) + "</span>" + (locale === "es" ? " por 1T" : " per 1T"))
      .replace(/<strong id="spawnpk-estimate-value"[^>]*>/, tag => tag + qty + "T · " + formatted)
      .replace(/<span id="spawnpk-bag-total"[^>]*>/, tag =>
        tag + bags.toLocaleString(locale, { useGrouping: "always" }) + " × " + parseAttributes(tag)["data-bag-label"])
      + "</p>";
  });
}

export function renderPublishedRates(html, page, servers, formatUsdAmount, serverPages = {}) {
  if (page.family === "home") {
    html = html.replace(/<a\b[^>]*data-server-picker=["']([^"']+)["'][^>]*>[\s\S]*?<\/a>/gi,
      (tile, id) => servers[id] ? applyRateToText(tile, servers[id], formatUsdAmount, page) : tile);
    return html.replace(
      /<article\b[^>]*class=["'][^"']*\bserver-card\b[^"']*["'][^>]*>[\s\S]*?<\/article>/gi,
      (card) => {
        const server = Object.values(servers).find(({ id }) => {
          const serverPage = serverPages[id];
          return serverPage && new RegExp(
            `href=["'][^"']*${serverPage.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:[#?][^"']*)?["']`,
            "i",
          ).test(card);
        });
        return server ? applyRateToText(card, server, formatUsdAmount, page) : card;
      },
    );
  }
  if (!page.family.startsWith("commercial-") || !page.server || !servers[page.server]) {
    return html;
  }
  const server = servers[page.server];
  const rendered = applyRateToText(html, server, formatUsdAmount, page);
  return page.server === "spawnPk" ? renderSpawnEstimate(rendered, server, page.language) : rendered;
}

function updateHasPart(webPage, faqId) {
  const faqReference = { "@id": faqId };
  if (!webPage.hasPart) {
    webPage.hasPart = faqReference;
    return;
  }
  const parts = Array.isArray(webPage.hasPart) ? webPage.hasPart : [webPage.hasPart];
  const retained = parts.filter((part) => part?.["@id"] !== faqId && !String(part?.["@id"] || "").endsWith("#faq"));
  webPage.hasPart = [...retained, faqReference];
}

function connectPageGraph(scripts, canonical) {
  const url = new URL("/", canonical).href;
  const siteId = url + "#website";
  const nodes = scripts.flatMap(script => script.nodes);
  const webPage = nodes.find(node => typeIncludes(node, "WebPage") && node.isPartOf?.["@id"] === siteId);
  if (!webPage) return;
  const graph = scripts.find(script => script.nodes.includes(webPage)).value["@graph"];
  if (!Array.isArray(graph)) return;

  // Reuse authored entities, including localized descriptions and existing breadcrumb IDs.
  function siteEntity(type, id) {
    const existing = nodes.find(node => node["@id"] === id);
    if (existing) return existing;
    const entity = { "@type": type, "@id": id, name: SITE_NAME, url };
    graph.push(entity);
    return entity;
  }
  const website = siteEntity("WebSite", siteId);
  const organization = siteEntity("Organization", url + "#organization");
  website.publisher ??= { "@id": organization["@id"] };
  const breadcrumbs = nodes.find(node => typeIncludes(node, "BreadcrumbList"));
  if (breadcrumbs) {
    breadcrumbs["@id"] ??= canonical + "#breadcrumb";
    webPage.breadcrumb ??= { "@id": breadcrumbs["@id"] };
  }
}

export function synchronizeJsonLd(html, page, { canonical, previousCanonical, discord, reputation }) {
  const replaceIdentity = createDiscordIdentityReplacer(discord);
  const description = parseAttributes(html.match(/<meta\b(?=[^>]*\bname=["']description["'])[^>]*>/i)?.[0]).content;
  const scripts = parseJsonLdScripts(html, page.source);
  if (scripts.some((script) => script.error)) {
    const problem = scripts.find((script) => script.error);
    throw new Error(`${page.source}: invalid JSON-LD (${problem.error.message})`);
  }

  connectPageGraph(scripts, canonical);
  const visibleFaqs = page.faqPage ? extractVisibleFaqs(html, page.source) : [];
  const replacements = [];

  for (const script of scripts) {
    const value = structuredClone(script.value);
    replaceStrings(value, (text) => {
      if (text === previousCanonical) return canonical;
      if (text.startsWith(`${previousCanonical}#`)) return `${canonical}${text.slice(previousCanonical.length)}`;
      if (/^https:\/\/discord\.com\/users\/\d{15,22}$/.test(text)) return discord.profileUrl;
      return replaceIdentity(text);
    });

    const nodes = flattenNodes(value);
    for (const node of nodes) if (node.dateModified === null) delete node.dateModified;
    for (const node of nodes) {
      if (!["WebPage", "CollectionPage", "Article"].some((type) => typeIncludes(node, type))) continue;
      if (description && (typeIncludes(node, "WebPage") || typeIncludes(node, "CollectionPage"))) {
        node.description = description;
      }
      if (page.language) node.inLanguage = page.language;
      if (page.lastModified) node.dateModified = page.lastModified;
      else delete node.dateModified;
    }
    if (reputation) {
      const organization = nodes.find((node) => typeIncludes(node, "Organization"));
      if (organization) {
        organization.sameAs = [...new Set([discord.profileUrl, ...Object.values(reputation).map(item => item.profileUrl)])];
      }
      for (const node of nodes.filter((item) => typeIncludes(item, "Service"))) {
        node.provider = { "@id": organization?.["@id"] || `${new URL(canonical).origin}/#organization` };
      }
    }
    const faqNodes = nodes.filter((node) => typeIncludes(node, "FAQPage"));
    if (page.faqPage) {
      if (faqNodes.length !== 1) {
        throw new Error(`${page.source}: expected one existing FAQPage node, found ${faqNodes.length}`);
      }
      const faqId = `${canonical}#faq`;
      faqNodes[0]["@id"] = faqId;
      faqNodes[0].mainEntity = visibleFaqs.map(({ question, answer }) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      }));
      const webPage = nodes.find((node) => typeIncludes(node, "WebPage"));
      if (!webPage) throw new Error(`${page.source}: FAQPage has no WebPage companion`);
      updateHasPart(webPage, faqId);
    } else if (faqNodes.length) {
      throw new Error(`${page.source}: unexpected FAQPage outside the preserved 19-page scope`);
    }

    replacements.push({
      start: script.contentLocation.start.offset,
      end: script.contentLocation.end.offset,
      value: `\n${JSON.stringify(value, null, 2).replace(/</g, "\\u003c")}\n    `,
    });
  }

  let rendered = html;
  for (const replacement of replacements.sort((a, b) => b.start - a.start)) {
    rendered = rendered.slice(0, replacement.start) + replacement.value + rendered.slice(replacement.end);
  }
  return { html: rendered, faqCount: visibleFaqs.length };
}

export function rewriteGlobalStylesheet(html, href) {
  let replaced = false;
  const rendered = html.replace(/<link\b[^>]*>/gi, (tag) => {
    const attrs = parseAttributes(tag);
    if (!/(?:^|\/)styles\.css(?:\?|$)/i.test(attrs.href || "")) return tag;
    replaced = true;
    return setTagAttribute(tag, "href", href);
  });
  if (!replaced) throw new Error("Page is missing the global styles.css link");
  return rendered;
}

export function rewriteGlobalScript(html, src) {
  let replaced = false;
  const rendered = html.replace(/<script\b[^>]*\bsrc\s*=\s*["'][^"']+["'][^>]*><\/script>/gi, (tag) => {
    const attrs = parseAttributes(tag.slice(0, tag.indexOf(">") + 1));
    if (!/(?:^|\/)script\.js(?:\?|$)/i.test(attrs.src || "")) return tag;
    replaced = true;
    return setTagAttribute(tag, "src", src);
  });
  return { html: rendered, replaced };
}

export function rewriteOptimizedImageSources(html, replacements) {
  let rendered = html;
  for (const [original, definition] of Object.entries(replacements)) {
    const optimized = typeof definition === "string" ? definition : definition.path;
    const escaped = original.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    rendered = rendered.replace(new RegExp(escaped, "g"), optimized);
  }
  // An optimized social preview must carry the final image dimensions in both formats.
  const previews = Object.values(replacements).filter(image => image?.width && image?.height);
  const social = parseAttributes(rendered.match(/<meta\b[^>]*property="og:image"[^>]*>/i)?.[0] || "").content;
  const image = previews.find(entry => social?.endsWith(entry.path));
  if (image) {
    rendered = rendered.replace(/<meta\b[^>]*property="og:image:(width|height)"[^>]*>/gi,
      (tag, axis) => setTagAttribute(tag, "content", image[axis]));
  }
  rendered = rendered.replace(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi, (tag, source) => {
    let changed = false;
    const data = JSON.parse(source, (key, value) => {
      if (value?.["@type"] !== "ImageObject") return value;
      const match = previews.find(entry => value.url?.endsWith(entry.path));
      if (match) {
        changed = true;
        return { ...value, width: match.width, height: match.height };
      }
      return value;
    });
    return changed ? tag.replace(source, () => JSON.stringify(data, null, 2).replaceAll("<", "\\u003c")) : tag;
  });
  return rendered.replace(/<img\b[^>]*>/gi, (tag) => {
    const attrs = parseAttributes(tag);
    const definition = Object.values(replacements).find((candidate) => {
      const optimized = typeof candidate === "string" ? candidate : candidate.path;
      return attrs.src?.endsWith(optimized);
    });
    if (!definition || typeof definition === "string") return tag;
    let rewritten = setTagAttribute(
      setTagAttribute(tag, "width", definition.width),
      "height",
      definition.height,
    );
    if (definition.variants?.length) {
      const prefix = String(attrs.src).slice(0, -definition.path.length);
      const candidates = [
        ...definition.variants,
        { path: definition.path, width: definition.width },
      ].sort((left, right) => left.width - right.width);
      const srcset = candidates
        .map(({ path: imagePath, width }) => `${prefix}${imagePath} ${width}w`)
        .join(", ");
      rewritten = setTagAttribute(rewritten, "srcset", srcset);
      rewritten = setTagAttribute(rewritten, "sizes", definition.sizes || "100vw");
    }
    return rewritten;
  });
}

// Materialize navigation before first paint; runtime only binds behavior.
export function renderStaticNavigation(html, page) {
  if (page.family === "error") return html;
  const spanish = page.language === "es";
  const label = spanish ? "Menú" : "Menu";
  let rendered = html.replace(/<header\b[^>]*class=["'][^"']*\bsite-header\b[^"']*["'][^>]*>[\s\S]*?<\/header>/i, header => {
    const nav = header.match(/<nav\b[^>]*class=["'][^"']*\bnav\b[^"']*["'][^>]*>/i)?.[0];
    if (!nav) return header;
    const id = parseAttributes(nav).id || "site-navigation-1";
    header = header.replace(nav, setTagAttribute(nav, "id", id));
    header = header.replace(/^<header\b[^>]*>/i, tag => setTagAttribute(tag, "class", `${parseAttributes(tag).class} has-mobile-menu`));
    const toggle = `<details class="nav-disclosure"><summary class="site-menu-toggle" aria-controls="${escapeAttribute(id)}" aria-label="${label}"><span class="site-menu-toggle__label">${label}</span><span class="site-menu-toggle__icon" aria-hidden="true"><span></span><span></span><span></span></span></summary></details>`;
    return header.replace(/(<\/div>\s*<\/header>)$/i, `${toggle}$1`);
  });
  rendered = rendered.replace(/<div\b[^>]*class=["']announcement["'][^>]*>/i, tag => setTagAttribute(setTagAttribute(tag, "role", "region"), "aria-label", spanish ? "Información de contacto" : "Contact information"));
  rendered = rendered.replace(/<button\b[^>]*class=["'][^"']*\blanguage-trigger\b[^"']*["'][^>]*>/gi, tag => setTagAttribute(tag, "aria-label", spanish ? "Español: elegir idioma" : "English: choose language"));
  rendered = rendered.replace(/<(?:a|button)\b[^>]*class=["'][^"']*\bfooter-discord-chip\b[^"']*["'][^>]*>/gi,
    tag => tag.replace(/\saria-label=(?:"[^"]*"|'[^']*')/i,''));
  const fallback = '<noscript><style>.site-menu-toggle{display:none!important}.site-header.has-mobile-menu .header__inner{display:flex!important;flex-wrap:wrap}.site-header.has-mobile-menu .nav{position:static;display:flex;flex:1 0 100%;order:3;flex-wrap:wrap;max-height:none;overflow:visible}</style></noscript>';
  return rendered.replace(/<\/head>/i, `${fallback}</head>`);
}

export function rewriteBrandImages(html) {
  return html.replace(/<a\b[^>]*class=["'][^"']*\blogo--(?:image|footer-image)\b[^"']*["'][^>]*>[\s\S]*?<\/a>/gi, anchor => anchor.replace(/<img\b[^>]*>/gi, tag => {
    tag = setTagAttribute(tag, "src", "/assets/brand/rsps-gold-hub-logo-320.webp");
    // Both small logos should reuse the same asset, even on high-density phones.
    tag = setTagAttribute(tag, "srcset", "/assets/brand/rsps-gold-hub-logo-160.webp 160w, /assets/brand/rsps-gold-hub-logo-288.webp 288w, /assets/brand/rsps-gold-hub-logo-320.webp 320w");
    tag = setTagAttribute(tag, "sizes", "(max-width: 980px) 122px, 136px");
    return setTagAttribute(setTagAttribute(tag, "width", "776"), "height", "305");
  }));
}
