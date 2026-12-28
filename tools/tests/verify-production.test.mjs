import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyProduction } from '../verify-production.mjs';

const origin = 'https://rsps-gold.com';
const html = { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'", 'strict-transport-security': 'max-age=86400' };
const missing = ['/__deployment-check-missing.html', '/build-manifest.json', '/CNAME'];
const redirects = new Map([
  ['www', origin + '/impact-gold.html'], ['/es', '/es/'], ['/index.html', '/'], ['/es/index.html', '/es/'],
]);
const pages = ['/', '/impact-gold.html', '/roat-pkz-gold.html', '/spawnpk-gold.html',
  '/es/', '/es/impact-gold.html', '/es/roat-pkz-gold.html', '/es/spawnpk-gold.html', '/another-guide.html'];
const cache = 'public, max-age=31536000, immutable';
const css = '/assets/build/css/site.abcd.css';
const js = '/assets/build/js/site.0abc.js';
const spanish = '/assets/build/js/site.1234.js';

function fixture() {
  const files = new Map();
  files.set('/_headers', "/*\n  Content-Security-Policy: default-src 'none'\n  Strict-Transport-Security: max-age=86400\n/assets/*\n  Cache-Control: public");
  for (const path of pages) {
    const script = path === '/es/spawnpk-gold.html' ? spanish : js;
    const bundles = '<link href="' + css + '" rel="stylesheet"><script src="' + script + '"></script>';
    files.set(path, '<meta name="robots" content="index, follow">' + path + bundles);
  }
  for (const asset of [css, js, spanish]) files.set(asset, 'content for ' + asset);
  files.set('/robots.txt', 'User-agent: *\nAllow: /\n\nSitemap: ' + origin + '/sitemap.xml');
  files.set('/404.html', '<title>Page not found</title>');
  files.set('/sitemap.xml', '<urlset>' + pages.map(path =>
    '<url><loc>' + origin + path + '</loc></url>').join('\n') + '</urlset>');
  const calls = new Map();
  const overrides = new Map();
  const waits = [];
  let active = 0;
  let peak = 0;
  const run = () => verifyProduction({
    read: file => Buffer.from(files.get(file.slice(4).replace(/index\.html$/, ''))),
    wait: ms => waits.push(ms),
    request: async (url, options) => {
      assert.equal(options.redirect, 'manual');
      assert.equal(options.cache, 'no-store');
      assert.ok(options.signal instanceof AbortSignal);
      const { pathname, search, hostname, protocol } = new URL(url);
      assert.equal(protocol, 'https:');
      const key = hostname === 'www.rsps-gold.com' ? 'www' : pathname;
      calls.set(key, (calls.get(key) ?? 0) + 1);
      peak = Math.max(peak, ++active);
      await new Promise(resolve => setImmediate(resolve));
      active--;
      if (overrides.has(key)) return overrides.get(key)();
      if (redirects.has(key)) {
        assert.ok(search.includes('&'));
        if (key === 'www') assert.equal(pathname, '/impact-gold.html');
        return new Response(null, { status: key === 'www' ? 308 : 301, headers: { location: redirects.get(key) + search } });
      }
      assert.equal(hostname, 'rsps-gold.com');
      if (missing.includes(pathname)) return new Response(files.get('/404.html'), { status: 404, headers: html });
      assert.ok(files.has(pathname), pathname);
      if (pathname.startsWith('/assets/')) {
        const mime = pathname === css ? 'text/css' : 'text/javascript';
        return new Response(files.get(pathname), { headers: { 'content-type': mime + '; charset=utf-8', 'cache-control': cache } });
      }
      return new Response(files.get(pathname), { headers: html });
    },
  });
  return { files, overrides, calls, waits, run, peak: () => peak };
}

test('verify all local sitemap pages and unique key bundles, retry only stale or unavailable responses', async () => {
  const { files, overrides, calls, waits, run, peak } = fixture();
  overrides.set('/es/', () => {
    overrides.delete('/es/');
    return new Response('old release', { headers: html });
  });
  overrides.set(spanish, () => {
    overrides.delete(spanish);
    throw new Error('network failure');
  });
  const managed = '# Policy\n# BEGIN Cloudflare Managed content\nUser-agent: ExampleBot\nDisallow: /\n# END Cloudflare Managed content\n';
  overrides.set('/robots.txt', () => new Response(managed + files.get('/robots.txt')));
  await run();
  assert.deepEqual(waits, [10_000]);
  assert.deepEqual(new Set(calls.keys()), new Set([...pages, css, js, spanish, '/robots.txt', '/sitemap.xml', ...redirects.keys(), ...missing]));
  for (const [path, count] of calls) assert.equal(count, [spanish, '/es/'].includes(path) ? 2 : 1, path);
  assert.ok(peak() > 1 && peak() <= 5);
});

test('a late edge can converge after a minute without retrying valid responses', async () => {
  const { files, overrides, calls, waits, run } = fixture();
  overrides.set('/spawnpk-gold.html', () => new Response(
    waits.reduce((sum, ms) => sum + ms, 0) >= 60_000 ? files.get('/spawnpk-gold.html') : 'old',
    { headers: html },
  ));
  await run();
  assert.deepEqual(waits, [10_000, 20_000, 30_000]);
  assert.equal(calls.get('/spawnpk-gold.html'), 4);
  assert.equal(calls.get('/'), 1);
});

test('a missing policy on a real page or custom 404 fails the release check', async () => {
  const { files, overrides, run } = fixture();
  overrides.set('/impact-gold.html', () => new Response(files.get('/impact-gold.html'), {
    headers: { ...html, 'content-security-policy': "default-src *" },
  }));
  overrides.set('/CNAME', () => new Response(files.get('/404.html'), {
    status: 404, headers: { ...html, 'strict-transport-security': 'max-age=0' },
  }));
  await assert.rejects(run(), error => {
    assert.match(error.message, /impact-gold\.html .*content-security-policy/);
    assert.match(error.message, /CNAME .*strict-transport-security/);
    return true;
  });
});

test('persistent failures identify the response source and stop after five attempts', async () => {
  const { files, overrides, calls, waits, run } = fixture();
  files.set('/another-guide.html', '<meta content="noindex" name="robots">');
  overrides.set('/es/', () => new Response(files.get('/es/'), { headers: { ...html, 'X-Robots-Tag': 'googlebot: none' } }));
  overrides.set('/impact-gold.html', () => new Response('stale', { headers: { ...html, server: 'GitHub.com', 'x-github-request-id': 'GH123' } }));
  overrides.set('/robots.txt', () => new Response('User-agent: *\nDisallow: /'));
  overrides.set('/sitemap.xml', () => new Response('stale sitemap'));
  overrides.set('www', () => Response.redirect(origin + '/impact-gold.html', 301));
  overrides.set('/index.html', () => Response.redirect(origin + '/', 302));
  overrides.set('/es/index.html', () => Response.redirect(origin + '/', 301));
  overrides.set('/es', () => new Response('not redirected'));
  overrides.set(missing[0], () => new Response('soft 404'));
  overrides.set('/CNAME', () => new Response('generic 404', { status: 404, headers: html }));
  overrides.set('/build-manifest.json', () => new Response('{}', { headers: { server: 'cloudflare', 'cf-ray': 'CF123' } }));
  overrides.set(css, () => new Response(files.get(css), { headers: { ...html, 'cache-control': cache } }));
  overrides.set(js, () => new Response(files.get(js), { headers: { 'content-type': 'application/javascript', 'cache-control': 'public, max-age=31536000' } }));
  overrides.set(spanish, () => new Response('stale bundle'));
  await assert.rejects(run(), error => {
    for (const path of overrides.keys()) {
      assert.ok(error.message.includes(path), error.message);
      assert.equal(calls.get(path), 5, path);
    }
    assert.match(error.message, /meta tag/);
    assert.match(error.message, /X-Robots-Tag/);
    assert.match(error.message, /server=GitHub.com, x-github-request-id=GH123/);
    assert.match(error.message, /server=cloudflare, cf-ray=CF123/);
    assert.match(error.message, /css MIME/);
    assert.match(error.message, /immutable caching/);
    assert.match(error.message, /site\.1234\.js - response differs/);
    assert.match(error.message, /CNAME - response differs/);
    return true;
  });
  assert.deepEqual(waits, [10_000, 20_000, 30_000, 60_000]);
  assert.equal(calls.get('/roat-pkz-gold.html'), 1);
});

test('reject unsafe or incomplete local inputs before contacting production', async () => {
  for (const url of ['https://example.org/test.html', origin + '.example.org/test.html',
    origin + '/es/../test.html', origin + '/%2e%2e/test.html', origin + '/test.html?x',
    origin + '/index.html', origin + '/es/', origin + '/CNAME', '']) {
    const { files, calls, run } = fixture();
    files.set('/sitemap.xml', files.get('/sitemap.xml').replace(origin + '/another-guide.html', url));
    await assert.rejects(run(), /sitemap/, url);
    assert.equal(calls.size, 0);
  }
  const { files, calls, run } = fixture();
  files.set('/es/impact-gold.html', files.get('/es/impact-gold.html').replace(js, '/assets/build/js/../bad.js'));
  await assert.rejects(run(), /Missing hashed CSS or JS/);
  assert.equal(calls.size, 0);
});
