import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { globalHeaders } from './lib/site-headers.mjs';

const root = path.resolve('dist');
const siteHeaders = globalHeaders(await fs.readFile(new URL('../cloudflare/_headers', import.meta.url), 'utf8'));
const types = {'.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.json':'application/json', '.svg':'image/svg+xml', '.webp':'image/webp', '.png':'image/png', '.woff2':'font/woff2', '.woff':'font/woff', '.ttf':'font/ttf', '.ico':'image/x-icon', '.xml':'application/xml', '.webmanifest':'application/manifest+json', '.txt':'text/plain'};

export function createHandler({preview = false, readFile = fs.readFile} = {}) {
  return async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      // Only expose the optional local report and its numbered screenshots.
      if (preview && pathname.startsWith('/__review/site/')) {
        if (request.method !== 'GET') return response.writeHead(405, {Allow:'GET'}).end();
        const name = pathname.slice('/__review/site/'.length) || 'index.html';
        if (name !== 'index.html' && !/^(before|after)\/[1-9]\d?-(390|1440)\.jpg$/.test(name)) {
          return response.writeHead(404).end('Not found');
        }
        const report = await readFile(new URL('../handover/site-review/' + name, import.meta.url));
        const type = name === 'index.html' ? 'text/html; charset=utf-8' : 'image/jpeg';
        return response.writeHead(200, {'Content-Type':type, 'Cache-Control':'no-store'}).end(report);
      }
      if (preview && pathname === '/__review/') {
        if (request.method !== 'GET') return response.writeHead(405, {Allow:'GET'}).end();
        const html = await readFile(new URL('./preview.html', import.meta.url));
        return response.writeHead(200, {'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store'}).end(html);
      }
      const file = path.resolve(root, '.' + pathname + (pathname.endsWith('/') ? 'index.html' : ''));
      if (!file.startsWith(root + path.sep)) return response.writeHead(403).end();
      let data;
      try {
        data = await readFile(file);
      } catch (error) {
        if (error.code === 'ENOENT' && request.headers.accept?.includes('text/html')) {
          const missing = await readFile(path.join(root, '404.html'));
          return response.writeHead(404, {...siteHeaders, 'Content-Type':'text/html; charset=utf-8'}).end(missing);
        }
        throw error;
      }
      response.writeHead(pathname === '/404.html' ? 404 : 200, {...siteHeaders, 'Content-Type': types[path.extname(file)] || 'application/octet-stream'}).end(data);
    } catch {
      response.writeHead(404).end('Not found');
    }
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const preview = process.argv.includes('--preview');
  http.createServer(createHandler({preview})).listen(preview ? 4189 : 4173, '127.0.0.1', () => {
    if (preview) console.log('Preview at http://127.0.0.1:4189/__review/');
  });
}
