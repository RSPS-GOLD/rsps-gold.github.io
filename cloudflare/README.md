# Hosting rsps-gold.com

The public site runs as static assets on the Cloudflare Worker `rsps-gold`.
The proxy route `rsps-gold.com/*` takes precedence over the existing DNS origin.
Keep `workers_dev` and preview URLs disabled. The header for the former workers.dev host is an extra safeguard.
The separate zone rule `Canonical HTTPS and www` sends HTTP and www requests to HTTPS on the apex, preserving paths and query strings.

## Release

Use a clean checkout with Node 24, Chromium for Playwright and a signed-in Wrangler CLI.
Check the selected account before deploying. The release was tested with Wrangler 4.177.0.

```sh
npm ci
npm run validate
npm run build
npm run test:browser
node tools/prepare-cloudflare.mjs
npx wrangler@4.177.0 deploy --dry-run
```

Review the file list, test results and route before running `npx wrangler@4.177.0 deploy`.
The prepare step must follow a fresh build. It removes the build manifest and installs the routing and header files.
Upload only `dist`. Keep explicit .html paths and the homepage and Spanish directory rewrites.
Smoke test the homepage, the calculators, /es/, /sitemap.xml, /robots.txt, an unknown URL, and the HTTPS and www redirects.
Confirm the main host has no X-Robots-Tag noindex header.

## Recovery

For a later release use Cloudflare Workers deployment history to roll back to a known working version.
For this initial migration the previous GitHub Pages site is preserved as an origin.
Verify its custom domain and HTTPS still work before any fallback. Restore DNS-only on the four existing A records and the www CNAME if the previous site must serve directly.
Leave mail, TXT, and nameservers alone. GitHub's existing Pages workflow does not update the Worker.
