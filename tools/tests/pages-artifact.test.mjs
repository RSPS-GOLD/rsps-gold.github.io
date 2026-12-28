import assert from 'node:assert/strict';
import test from 'node:test';
import { pages } from '../../src/data/pages.mjs';
import { checkPagesFiles } from '../prepare-pages.mjs';

const css = { path: 'assets/build/css/site.abc123.css', hash: 'abc123', sources: ['legacy.css'] };
const manifest = { pages: Object.fromEntries(pages.map(({ output }) => [output, { css }])) };
const files = [
  ...Object.keys(manifest.pages), 'build-manifest.json', '.nojekyll', 'CNAME',
  'robots.txt', 'sitemap.xml', 'site.webmanifest', 'styles.css', 'script.js',
  css.path, 'legacy.css', 'assets/icon.png',
];
const check = list => checkPagesFiles(list, manifest, ['icon.png']);

test('Pages allows its domain marker, compatibility files and declared bundles only', () => {
  check(files);
  for (const extra of ['.env', 'tmp/debug.html', 'local.js', 'assets/build/js/unlisted.js']) {
    assert.throws(() => check([...files, extra]), /Unexpected Pages file/);
  }
  for (const missing of ['legacy.css', '.nojekyll', css.path, 'assets/icon.png', 'index.html']) {
    assert.throws(() => check(files.filter(file => file !== missing)), /Missing Pages files/);
  }
  for (const file of ['.staging/file.svg', 'secret.json', 'draft.html']) {
    assert.throws(() => checkPagesFiles(files, manifest, [file]), /Unexpected asset/);
  }
});
