# Pre-publish QA

Run from a clean checkout with Node.js 24:

```text
npm ci
npm run validate
npm run build
npx playwright install --only-shell chromium
npm run test:browser
node tools/prepare-cloudflare.mjs
```

Before authorizing a deployment, confirm:

- `npm run validate` reports a deterministic build and no validation failures.
- `npm run build` recreates `dist/` successfully.
- The full Git diff contains only intended source, pipeline, workflow, and optimized-asset changes.
- Homepage, one featured gold page, one English/Spanish pair, and representative interactive guides work at desktop and mobile widths.
- Language chooser, navigation, FAQ controls, Discord links, and guide calculators work without console errors.
- No page has horizontal overflow or broken local assets.
- `node tools/prepare-cloudflare.mjs` accepts the final file list and removes `dist/build-manifest.json`. Run it only on the deployment copy after testing. Rebuild to restore local diagnostics.
- The production environment allows only the main branch, and the Cloudflare route points to rsps-gold.
- The custom domain remains `rsps-gold.com`.

The workflow deploys only the generated `dist/` artifact after its quality job passes. Pull requests never deploy.

After an approved release, check the deployed commit in Actions and verify the domain, home page, translated pages, calculators, sitemap and a missing URL on the live site.
