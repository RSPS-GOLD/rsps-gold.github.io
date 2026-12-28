import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { globalHeaders } from './lib/site-headers.mjs';

const origin = 'https://rsps-gold.com';
const keyPages = ['/', '/es/'].flatMap(prefix =>
  ['', 'impact-gold.html', 'roat-pkz-gold.html', 'spawnpk-gold.html'].map(file => prefix + file));
const redirects = [
  ['https://www.rsps-gold.com/impact-gold.html', '/impact-gold.html'],
  [origin + '/es', '/es/'],
  [origin + '/index.html', '/'],
  [origin + '/es/index.html', '/es/'],
];
const blocked = /\b(?:noindex|none)\b/i;
const isCLI = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
// Edges can briefly serve the preceding version after the Worker switches.
// Keep the common case immediate and give late responses two minutes to converge.
const retryDelays = [10_000, 20_000, 30_000, 60_000];
const concurrency = 5;

// Read only canonical paths from our generated sitemap. Reject encoded, relative,
// cross-origin and non-page URLs before using any path as a local filename.
function pagePaths(sitemap) {
  const xml = sitemap.toString();
  const paths = new Set();
  for (const [, url] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const path = url.slice(origin.length);
    if (!url.startsWith(origin) || !/^\/(?:es\/)?(?:[a-z0-9-]+\.html)?$/.test(path) ||
        /\/(?:index|404)\.html$/.test(path) || paths.has(path)) {
      throw new Error('Invalid or duplicate local sitemap URL: ' + url);
    }
    paths.add(path);
  }
  if (paths.size !== (xml.match(/<loc\b/g) ?? []).length || keyPages.some(path => !paths.has(path))) {
    throw new Error('Malformed local sitemap or missing required home or calculator page');
  }
  return paths;
}

async function releaseTargets(read) {
  const sitemap = await read('dist/sitemap.xml');
  const pages = pagePaths(sitemap);
  const security = globalHeaders((await read('dist/_headers')).toString());
  const targets = [
    { url: origin + '/sitemap.xml', expected: sitemap, kind: 'sitemap' },
    { url: origin + '/robots.txt', expected: await read('dist/robots.txt'), kind: 'robots' },
  ];
  const bundles = new Map();
  for (const path of pages) {
    const expected = await read('dist' + path + (path.endsWith('/') ? 'index.html' : ''));
    targets.push({ url: origin + path, expected, kind: 'html', security });
    if (!keyPages.includes(path)) continue;
    const kinds = new Set();
    for (const [, asset, kind] of expected.toString().matchAll(
      /\b(?:src|href)=["'](\/assets\/build\/(css|js)\/site\.[a-f0-9]+\.\2)["']/g)) {
      bundles.set(asset, kind);
      kinds.add(kind);
    }
    if (kinds.size !== 2) throw new Error('Missing hashed CSS or JS bundle in ' + path);
  }
  for (const [asset, kind] of bundles) {
    targets.push({ url: origin + asset, expected: await read('dist' + asset), kind });
  }
  const missing = await read('dist/404.html');
  for (const path of ['/__deployment-check-missing.html', '/build-manifest.json', '/CNAME']) {
    targets.push({ url: origin + path, expected: missing, kind: '404', security });
  }
  for (const [from, to] of redirects) {
    const query = '?check=redirect&lang=' + (to.startsWith('/es/') ? 'es' : 'en');
    targets.push({ url: from + query, destination: origin + to + query });
  }
  return targets;
}

// Cloudflare can prepend comments and managed bot rules to the generated file.
function robotDirectives(bytes) {
  return bytes.toString()
    .replace(/^# BEGIN Cloudflare Managed content[\s\S]*?^# END Cloudflare Managed content/im, '')
    .replace(/#.*$/gm, '').split(/\r?\n/).map(line => line.trim()).filter(Boolean).join('\n');
}

function checkBundle(headers, kind) {
  const mime = headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  const allowed = kind === 'css' ? ['text/css'] : ['text/javascript', 'application/javascript'];
  if (!allowed.includes(mime)) throw new Error('unexpected ' + kind + ' MIME type: ' + mime);
  const cache = headers.get('cache-control')?.toLowerCase().split(',').map(value => value.trim()) ?? [];
  if (!['public', 'max-age=31536000', 'immutable'].every(value => cache.includes(value)) ||
      cache.some(value => ['private', 'no-store', 'no-cache'].includes(value))) {
    throw new Error('expected public one-year immutable caching');
  }
}

async function check(request, { url, destination, expected, kind, security }) {
  const response = await request(url, {
    redirect: 'manual', signal: AbortSignal.timeout(8_000), cache: 'no-store',
  });
  const { status, headers } = response;
  try {
    if (destination) {
      const location = headers.get('location');
      if (![301, 308].includes(status) || !location || new URL(location, url).href !== destination) {
        throw new Error('expected permanent redirect to ' + destination);
      }
      return;
    }
    const wanted = kind === '404' ? 404 : 200;
    if (status !== wanted) throw new Error('expected HTTP ' + wanted);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (kind === 'robots') {
      if (robotDirectives(bytes) !== robotDirectives(expected)) throw new Error('unexpected robots.txt directives');
      return;
    }
    if (!bytes.equals(expected)) throw new Error('response differs from the prepared build');
    if (kind === 'sitemap') return;
    if (kind === 'css' || kind === 'js') return checkBundle(headers, kind);
    if (!/^text\/html(?:;|$)/i.test(headers.get('content-type'))) throw new Error('expected HTML');
    for (const [name, value] of Object.entries(security)) {
      if (headers.get(name) !== value) throw new Error('missing or unexpected ' + name);
    }
    if (kind === '404') return;
    if (blocked.test(headers.get('x-robots-tag'))) throw new Error('indexing blocked by X-Robots-Tag');
    const tags = bytes.toString().match(/<meta\b[^>]*\bname\s*=\s*["'](?:robots|googlebot)["'][^>]*>/gi) ?? [];
    if (tags.some(tag => blocked.test(tag))) throw new Error('indexing blocked by meta tag');
  } catch (error) {
    const details = ['server', 'cf-ray', 'x-github-request-id', 'x-request-id']
      .filter(name => headers.has(name)).map(name => name + '=' + headers.get(name));
    throw new Error(error.message + ' (HTTP ' + [status, ...details].join(', ') + ')', { cause: error });
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

export async function verifyProduction({ request = fetch, read = readFile, wait = sleep } = {}) {
  let pending = await releaseTargets(read);
  for (let attempt = 0; ; attempt++) {
    const failures = [];
    const queue = pending.values();
    async function worker() {
      for (const target of queue) {
        try {
          await check(request, target);
        } catch (error) {
          failures.push({ target, message: target.url + ' - ' + error.message });
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(concurrency, pending.length) }, worker));
    if (!failures.length) return;
    const report = failures.map(failure => failure.message).join('\n');
    const delay = retryDelays[attempt];
    if (!delay) throw new Error(report);
    if (isCLI) console.warn(`${failures.length} checks pending. Retrying in ${delay / 1000} seconds.\n${failures[0].message}`);
    pending = failures.map(failure => failure.target);
    await wait(delay);
  }
}

if (isCLI) {
  await verifyProduction();
  console.log('Production sitemap pages, indexing, headers, bundles, caching, redirects and 404 checks passed.');
}
