import { sha256 } from './files.mjs';
import { scanHtmlTags, toPlainText } from '../../scripts/lib/html.mjs';

// Ignore layout, classes, attribute order and whitespace. Retain reader-facing
// text, heading hierarchy, link destinations and image meaning in the main.
export function contentRevisionHash(html) {
  const main = (html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] || '')
    .replace(/<!--[^]*?-->|<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
  const semantic = scanHtmlTags(main).filter(t => !t.closing).flatMap(t => {
    if(/^h[1-6]$/.test(t.name)) return [t.name];
    if(t.name === 'a') return ['link:' + (t.attributes.href || '')];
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
