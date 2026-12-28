import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pages } from '../src/data/pages.mjs';
import { discoverFiles } from './lib/files.mjs';

const diagnostics = 'build-manifest.json';

// CI uploads hidden files for .nojekyll. Check the actual directory after browser
// tests so a forgotten debug file or a missing legacy URL stops the upload.
export function checkPagesFiles(files, manifest, assets) {
  const expected = new Set([
    diagnostics, '.nojekyll', 'CNAME', 'robots.txt', 'sitemap.xml',
    'site.webmanifest', 'styles.css', 'script.js',
  ]);
  for (const { output } of pages) {
    expected.add(output);
    const page = manifest.pages[output];
    if (!page?.css) throw new Error('Missing page in manifest: ' + output);
    for (const type of ['css', 'js']) {
      const bundle = page[type];
      if (!bundle) continue;
      if (!/^[a-f0-9]+$/.test(bundle.hash) || bundle.path !== 'assets/build/' + type + '/site.' + bundle.hash + '.' + type) {
        throw new Error('Unexpected bundle: ' + bundle.path);
      }
      expected.add(bundle.path);
      for (const file of bundle.sources) {
        if (/^[\w-][\w.-]*\.(css|js)$/.test(file)) expected.add(file);
      }
    }
  }
  for (const asset of assets) {
    if (asset.split('/').some(part => part.startsWith('.')) ||
        !/\.(avif|gif|ico|jpe?g|png|svg|webp|woff2?|ttf)$/i.test(asset)) {
      throw new Error('Unexpected asset: ' + asset);
    }
    expected.add('assets/' + asset);
  }
  for (const file of files) {
    if (!expected.delete(file)) throw new Error('Unexpected Pages file: ' + file);
  }
  if (expected.size) throw new Error('Missing Pages files: ' + [...expected].join(', '));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const dist = path.join(root, 'dist');
  const diagnosticPath = path.join(dist, diagnostics);
  const manifest = JSON.parse(await fs.readFile(diagnosticPath, 'utf8'));
  const files = await discoverFiles(dist);
  checkPagesFiles(files, manifest, await discoverFiles(path.join(root, 'assets')));
  await fs.unlink(diagnosticPath);
  console.log('Checked ' + (files.length - 1) + ' public files for GitHub Pages.');
}
