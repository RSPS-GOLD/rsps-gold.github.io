# Hosting rsps-gold.com

Cloudflare serves static files from the Worker `rsps-gold`. The route
`rsps-gold.com/*` takes precedence over the original GitHub Pages site.
The zone rule `Canonical HTTPS and www` redirects to the HTTPS apex
and preserves paths and query strings. Keep workers.dev and preview URLs off.

## Release

Open a pull request to test changes without production access. New revisions
cancel superseded pull request runs. Only main builds upload an archive. Merging into
`main` starts the production workflow. Manual runs can publish only the
current main commit. GitHub Pages no longer receives these releases.

The quality job tests the generated files in Chromium, checks the public file
list, removes the private build manifest and adds the Cloudflare control files.
On main, it passes a tar archive and its SHA-256 checksum to a separate production job.
The deploy job checks the checksum and current main commit, then uploads and
deploys one tagged version. It never updates DNS or Worker routes.

The GitHub environment `production` permits only the branch `main`. Set
`CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` there. The current
token has Workers Scripts Write for the account. It can update other Workers
on that account. Replace it with a token limited to this Worker when possible.
Do not put credentials in this repository or its build artifact.

For a local release check, use Node 24 from a clean checkout.

```sh
npm ci --ignore-scripts
npm run validate
npm run build
npx playwright install --only-shell chromium
npm run test:browser
node tools/prepare-cloudflare.mjs
npm ci --prefix cloudflare --ignore-scripts
cloudflare/node_modules/.bin/wrangler versions upload --dry-run
```

Rebuild before repeating preparation. Keep explicit .html paths for individual
pages. The two index.html URLs redirect to their directories, which serve the
corresponding HTML internally. Preserve the 404 page. The release archive includes hidden
control files so that Wrangler excludes CNAME and .nojekyll from the upload.

Browsers revalidate HTML on every visit. Hashed bundles can be reused for one
year and shared media for one day. Give a replacement image or font a new
filename if it needs to change immediately.

## Security headers

The first block in `cloudflare/_headers` applies to all pages. The local test
server loads the same policy. Only site scripts can run. The two hashes in
`style-src` allow the navigation and language fallback styles inside
`noscript`. When changing either fallback, update its SHA-256 hash using the
exact CSS text in the generated HTML and retest with JavaScript disabled.
HSTS covers the apex for one day. It does not apply to mail or other subdomains.

## Verification and recovery

Check the workflow result and the deployed commit in Cloudflare. The final
step runs `node tools/verify-production.mjs` against the exact prepared files.
It checks every page in the local sitemap, indexing directives, security headers, both homepages'
and the three bilingual calculators' bundles, redirects with query strings,
and the custom 404 response for unknown and private files. Only failed checks
are retried, after waits of 10, 20, 30 and 60 seconds. Server and request
identifiers help diagnose cached DNS results.
A failed verification flags the release for investigation. It does not roll
back automatically. Check for stale DNS and edge caches before restoring
a previous version.

To restore a known good version, open Workers & Pages, select rsps-gold
and use its deployment history. Check the live pages again and revert the
faulty source change before the next release. The original GitHub Pages
site is a separate, older fallback. Verify its content, custom domain and
HTTPS before relying on it. Leave mail, TXT and nameserver settings alone.
