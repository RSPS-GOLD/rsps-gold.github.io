import { renderStorefront } from './storefront.mjs';
import { sha256 } from './files.mjs';
import { scanHtmlTags, toPlainText } from '../../scripts/lib/html.mjs';
import { pages } from '../../src/data/pages.mjs';
import guideImages from '../../src/data/optimized-guide-images.json' with { type: 'json' };
import {
  site, formatCommercialPaymentFaqAnswer, formatCommercialPaymentFaqQuestion,
  formatReputationText, formatSupportedServersFaqAnswer, formatUsdAmount,
} from '../../src/data/site.mjs';
import {
  renderCanonicalHomeLinks, renderDiscordIdentity, renderPaymentPolicy,
  renderPublishedRates, renderReputation, renderSupportedServersFaq,
} from './html-render.mjs';

const commercialOutputs = Object.fromEntries(pages
  .filter(page => page.language === 'en' && page.family.startsWith('commercial-'))
  .map(page => [page.server, page.output]));

// Match the build's reader-facing substitutions before adding revision dates.
// Stamping must also work on a clean checkout without a dist directory.
function renderRevisionContent(html, page) {
  html = renderStorefront(html, page);
  html = renderReputation(html, page, site.reputation, {
    [page.language]: formatReputationText(page.language),
  });
  html = renderDiscordIdentity(html, site.discord);
  html = renderPublishedRates(html, page, site.servers, formatUsdAmount, commercialOutputs);
  html = renderPaymentPolicy(html, page, site.paymentPolicy, {
    formatCommercialPaymentFaqAnswer,
    formatCommercialPaymentFaqQuestion,
  });
  html = renderSupportedServersFaq(html, page, formatSupportedServersFaqAnswer(page.language));
  return renderCanonicalHomeLinks(html, new URL(page.pathname, site.origin));
}

// Ignore layout, classes, attribute order and whitespace. Retain reader-facing
// text, heading hierarchy, link destinations and image meaning in the main.
export function contentRevisionHash(html, page) {
  if (page) html = renderRevisionContent(html, page);
  const main = (html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] || '')
    .replace(/<p class="content-updated">[^<]*<time datetime="\d{4}-\d{2}-\d{2}">[^<]*<\/time><\/p>/, '')
    .replace(/<!--[^]*?-->|<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
  const semantic = scanHtmlTags(main).filter(t => !t.closing).flatMap(t => {
    if(/^h[1-6]$/.test(t.name)) return [t.name];
    if (t.name === 'a') {
      const href = t.attributes.href || '';
      return ['link:' + (guideImages[href]?.path ?? href)];
    }
    if(t.name === 'img' && t.attributes.alt) return ['image:' + t.attributes.alt];
    return [];
  });
  return sha256(JSON.stringify([toPlainText(main).replace(/\s+/g,' ').trim(),semantic]));
}

export function renderRevisionDate(html, page) {
  const date = page.lastModified;
  html = html.replace(/("dateModified"\s*:\s*)"[^"]*"/g, (_, prefix) => `${prefix}${date ? JSON.stringify(date) : 'null'}`);
  if (!date || page.family !== 'guide-article') return html;
  return html.replace(/(<h1\b[^>]*>[\s\S]*?<\/h1>)/i, `$1\n<p class="content-updated">${page.language === 'es' ? 'Última actualización' : 'Last updated'}: <time datetime="${date}">${date}</time></p>`);
}
