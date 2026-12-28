import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const origin = 'https://rsps-gold.com';
const paths = ['/', '/es/', '/impact-gold.html', '/roat-pkz-gold.html', '/spawnpk-gold.html',
  '/robots.txt', '/sitemap.xml'];
const redirectPath = '/impact-gold.html?check=www&lang=en';
const missingPath = '/__deployment-check-missing.html';
const blocked = /\b(?:noindex|none)\b/i;
const isCLI = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
const attempts = 5;

// Cloudflare can prepend comments and managed bot rules to the generated file.
function robotDirectives(bytes) {
  return bytes.toString()
    .replace(/^# BEGIN Cloudflare Managed content[\s\S]*?^# END Cloudflare Managed content/im, '')
    .replace(/#.*$/gm, '').split(/\r?\n/).map(line => line.trim()).filter(Boolean).join('\n');
}

async function check(request, url, expected) {
  const response = await request(url, {
    redirect: 'manual', signal: AbortSignal.timeout(10_000), cache: 'no-store',
  });
  const { status, headers } = response;
  try {
    if (url.startsWith('https://www.')) {
      if (![301, 308].includes(status) || headers.get('location') !== origin + redirectPath) {
        throw new Error('expected a permanent HTTPS redirect preserving path and query');
      }
      return;
    }
    const wanted = url === origin + missingPath ? 404 : 200;
    if (status !== wanted) throw new Error(`expected ${wanted}, received ${status}`);
    if (wanted === 404) return;

    const bytes = Buffer.from(await response.arrayBuffer());
    if (url.endsWith('/robots.txt')) {
      if (robotDirectives(bytes) !== robotDirectives(expected)) throw new Error('unexpected robots.txt directives');
      return;
    }
    if (!bytes.equals(expected)) throw new Error('response differs from the prepared build');
    if (url.endsWith('/sitemap.xml')) return;
    if (!/^text\/html\b/i.test(headers.get('content-type'))) throw new Error('expected HTML');
    if (blocked.test(headers.get('x-robots-tag'))) throw new Error('indexing blocked by X-Robots-Tag');
    const tags = bytes.toString().match(/<meta\b[^>]*\bname\s*=\s*["'](?:robots|googlebot)["'][^>]*>/gi) ?? [];
    if (tags.some(tag => blocked.test(tag))) throw new Error('indexing blocked by meta tag');
  } finally {
    if (!response.bodyUsed) await response.body?.cancel();
  }
}

export async function verifyProduction({ request = fetch, read = readFile, wait = sleep } = {}) {
  const targets = await Promise.all(paths.map(async path => {
    const file = 'dist' + path + (path.endsWith('/') ? 'index.html' : '');
    return [origin + path, await read(file)];
  }));
  targets.push([origin + missingPath], ['https://www.rsps-gold.com' + redirectPath]);

  for (let attempt = 1; attempt <= attempts; attempt++) {
    const results = await Promise.allSettled(targets.map(([url, expected]) => check(request, url, expected)));
    const failures = results.flatMap((result, index) => result.status === 'rejected'
      ? [targets[index][0] + ' — ' + result.reason.message] : []);
    if (!failures.length) return;
    if (attempt === attempts) throw new Error(failures.join('\n'));
    if (isCLI) console.warn(failures.join('\n') + '\nRetrying in 10 seconds.');
    await wait(10_000);
  }
}

if (isCLI) {
  await verifyProduction();
  console.log('Production pages, indexing, sitemap, redirect and 404 checks passed.');
}
