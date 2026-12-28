import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../test-server.mjs';
import {readFile as read} from 'node:fs/promises';
import {globalHeaders} from '../lib/site-headers.mjs';

test('public pages have a restrictive same-origin policy and HTTPS protection', async () => {
  const headers = globalHeaders(await read(new URL('../../cloudflare/_headers', import.meta.url), 'utf8'));
  const csp = headers['content-security-policy'].split(';').map(rule => rule.trim());
  for (const rule of ["default-src 'none'", "script-src 'self'", "frame-ancestors 'self'", "form-action 'self'",
    "base-uri 'none'", "object-src 'none'", "manifest-src 'self'"]) assert.ok(csp.includes(rule), rule);
  assert.doesNotMatch(headers['content-security-policy'], /unsafe-|\*|https?:/i);
  assert.match(headers['strict-transport-security'], /^max-age=[1-9]\d*$/);
  assert.equal(headers['x-content-type-options'], 'nosniff');
  assert.equal(headers['x-frame-options'], 'SAMEORIGIN');
  assert.equal(headers['referrer-policy'], 'strict-origin-when-cross-origin');
  const handler = createHandler({readFile: async () => 'page'});
  const page = await request(handler, '/');
  for (const [name, value] of Object.entries(headers)) assert.equal(page.headers[name], value);
});

// Exercise the real request handler without binding a port.
async function request(handler, url, method = 'GET') {
  const response = {
    writeHead(code, fields) { this.code = code; this.headers = fields; return this; },
    end(body) { this.body = body; },
  };
  await handler({url, method, headers:{}}, response);
  return response;
}

test('preview review pages stay isolated from the static site', async () => {
  const readFile = async file => file instanceof URL && file.pathname.endsWith('/tools/preview.html') ? 'review' : 'static';
  const standard = createHandler({readFile});
  assert.equal((await request(standard, '/__review/')).body, 'static');
  const preview = createHandler({preview:true, readFile});
  assert.equal((await request(preview, '/__review/')).body, 'review');
  assert.equal((await request(preview, '/__review/', 'POST')).code, 405);
  assert.equal((await request(preview, '/__review/site/')).headers['Content-Type'], 'text/html; charset=utf-8');
  assert.equal((await request(preview, '/__review/site/after/34-390.jpg')).headers['Content-Type'], 'image/jpeg');
  assert.equal((await request(preview, '/__review/site/before/pages.txt')).code, 404);
  assert.equal((await request(preview, '/__review/site/index.html', 'POST')).code, 405);
  assert.equal((await request(preview, '/index.html')).body, 'static');
});

test('preview exposes no live listing status endpoint', async () => {
  const preview = createHandler({
    preview:true,
    readFile:async () => { throw Object.assign(new Error('File not found'), {code:'ENOENT'}); },
  });
  assert.equal((await request(preview, '/assets/marketplace-status.json')).code, 404);
});
