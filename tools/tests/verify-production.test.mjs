import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyProduction } from '../verify-production.mjs';

const origin = 'https://rsps-gold.com';
const pages = ['/', '/es/', '/impact-gold.html', '/roat-pkz-gold.html', '/spawnpk-gold.html'];
const html = { 'content-type': 'text/html; charset=utf-8' };

function fixture() {
  const files = new Map(pages.map(path => [path, '<meta name="robots" content="index, follow">' + path]));
  files.set('/robots.txt', 'User-agent: *\nAllow: /\n\nSitemap: ' + origin + '/sitemap.xml');
  files.set('/sitemap.xml', '<urlset/>');
  const seen = new Set();
  const overrides = new Map();
  const waits = [];
  const run = () => verifyProduction({
    read: file => Buffer.from(files.get(file.slice(4).replace(/index\.html$/, ''))),
    wait: ms => waits.push(ms),
    request: async (url, options) => {
      assert.equal(options.redirect, 'manual');
      assert.ok(options.signal instanceof AbortSignal);
      const { pathname, search, hostname, protocol } = new URL(url);
      assert.equal(protocol, 'https:');
      const key = hostname === 'www.rsps-gold.com' ? 'www' : pathname;
      seen.add(key);
      if (overrides.has(key)) return overrides.get(key)();
      if (key === 'www') {
        assert.ok(pathname !== '/' && search);
        return Response.redirect(origin + pathname + search, 301);
      }
      assert.equal(hostname, 'rsps-gold.com');
      if (!files.has(pathname)) return new Response('Missing', { status: 404 });
      return new Response(files.get(pathname), { headers: html });
    },
  });
  return { files, overrides, seen, waits, run };
}

test('all live routes must match after propagation, including the Spanish rewrite', async () => {
  const { files, overrides, seen, waits, run } = fixture();
  overrides.set('/es/', () => {
    overrides.delete('/es/');
    return new Response('old release', { headers: html });
  });
  const managed = '# Policy\n# BEGIN Cloudflare Managed content\nUser-agent: ExampleBot\nDisallow: /\n# END Cloudflare Managed content\n';
  overrides.set('/robots.txt', () => new Response(managed + files.get('/robots.txt')));
  await run();
  assert.deepEqual(waits, [10_000]);
  assert.deepEqual(seen, new Set([...pages, '/robots.txt', '/sitemap.xml', 'www', '/__deployment-check-missing.html']));
});

test('persistent production failures stop after bounded retries and identify each failing URL', async () => {
  const { files, overrides, waits, run } = fixture();
  files.set('/', '<meta content="noindex" name="robots">');
  overrides.set('/es/', () => new Response(files.get('/es/'), { headers: { ...html, 'X-Robots-Tag': 'googlebot: none' } }));
  overrides.set('/impact-gold.html', () => new Response('stale', { headers: html }));
  overrides.set('/robots.txt', () => new Response('User-agent: *\nDisallow: /'));
  overrides.set('/sitemap.xml', () => new Response('stale sitemap'));
  overrides.set('www', () => Response.redirect(origin + '/impact-gold.html', 301));
  overrides.set('/__deployment-check-missing.html', () => new Response('soft 404'));
  await assert.rejects(run(), error => {
    for (const path of overrides.keys()) assert.ok(error.message.includes(path), error.message);
    assert.match(error.message, /meta tag/);
    assert.match(error.message, /X-Robots-Tag/);
    return true;
  });
  assert.equal(waits.length, 4);
});
