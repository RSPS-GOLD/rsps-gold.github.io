# RSPS Gold Hub

Static source and deterministic build pipeline for [rsps-gold.com](https://rsps-gold.com/).

The website builds from the exported images in `assets/`. Client caches, design tools and editable artwork are local authoring files and are not required for deployment.

## Requirements

- Node.js 24
- npm (included with the standard Node.js distribution)

## Commands

```text
npm ci
npm run validate
npm run build
```

`npm run validate` checks the authoring source, creates two independent builds, compares every output hash for determinism, and checks the generated pages, links, assets, structured data, translations, rates, payment policy, feature bundles, and performance budgets. Browser tests and the [final Pages file check](PRE_PUBLISH_QA.md) also run before upload.

`npm run build` recreates `dist/` from the checked-in source. Never edit `dist/`; it is generated and intentionally ignored by Git.

Validation also runs all `tools/tests/*.test.mjs` files with Node's built-in test runner. These regression checks cover price removal, invalid rates, Discord identity changes, JSON-LD escaping, output-directory protection, and error reporting. Unexecuted validation groups report `SKIPPED`, never `PASS`.

Published rates must be positive finite numbers with precision matching `fractionDigits`. Setting a rate to `null` requires removing its numeric price and estimate markers from the authored sales page. The build rejects leftover price markers and generates the home cards directly from the server data. Discord identity updates preserve external review URLs and their historical labels. Other historical text can be marked with `data-identity="historical"`.

Update buyer prices in `src/data/site.mjs` using `impactTiers` (B of GP), `roatTiers` (M of PKP) or `spawnTiers` (T of gold). The amount limit is 2147 units with up to three decimal places. Each `from` value is inclusive. The highest threshold reached sets the USD rate for the whole order. The first row sets the minimum and the last row sets the advertised rate. After changing tiers, restamp the home and affected server pages in both languages, rebuild and run the calculator tests.

Custom output directories must be outside the source tree and cannot contain it. The only allowed output inside the source tree is `dist/`; junctions and symbolic links cannot bypass these protections. An existing custom output must be empty or carry a recognized build manifest before it can be cleared.

## Local review

Run `npm run build` and `npm run preview`. The [review page](http://127.0.0.1:4189/__review/) links to every generated page and includes a Norwegian checklist. Rebuild after editing. The public output does not include this review page. Run `npm run test:browser` separately. Its isolated server uses port 4173.

## Architecture

- Root HTML, page styles, JavaScript and `src/styles/` are the authoring source. The root `CNAME` file is the GitHub Pages domain marker and is validated against the configured origin; the remaining public metadata files are generated.
- `src/data/site.mjs` is the source of truth for site identity and canonical origin, Discord identity, supported servers, published rates and payment-policy wording.
- `src/data/pages.mjs` is the source of truth for public paths, sitemap membership, English/Spanish relationships, FAQ schema scope, and per-page CSS/JavaScript features.
- `src/templates/site.webmanifest.json` contains only the non-identity web-app manifest fields.
- `tools/build.mjs` renders shared facts, synchronizes visible FAQ content with existing `FAQPage` JSON-LD, folds page-local styles and runtimes into content-addressed bundles, rewrites optimized image references, generates the deployment CNAME/robots/sitemap/webmanifest, and writes `dist/`.
- `tools/lib/storefront.mjs` renders server lists, minimum amounts, quote forms and review links before page bundling. Use the built pages to review these features.
- `tools/lib/bundles.mjs` selects shared modules from `src/styles/` in cascade order. Keep the legacy `styles.css` import list synchronized with the common layers. Terser minifies JavaScript at build time. Each page script retains its source marker and is validated separately.
- `tools/validate.mjs` is the consolidated repository-wide validator.
- `.github/workflows/cloudflare.yml` validates and tests generated files on pull requests and packages the tested `dist/` for publication on `main`.

All established public page paths are preserved. Compatibility copies of historical CSS/JavaScript asset URLs remain in the artifact, while generated pages load smaller content-addressed bundles that are reused whenever their bytes match.

See `ARCHITECTURE.md` for the dependency map, recorded baseline, and measured before/after results.

## Publishing

GitHub Actions checks pull requests without publishing. A push to `main` publishes the same tested files to the existing Cloudflare Worker after the quality checks pass. See [Cloudflare deployment and recovery](cloudflare/README.md).

New pull request revisions cancel obsolete checks. Production jobs on `main` run one at a time. A newer push cannot cancel an active deployment.

Do not push or deploy without the site owner's explicit authorization.

## Content revisions and browser checks

`src/data/content-revisions.json` owns verified modification dates. Historical dates that cannot be established are `null`: the build omits them from sitemap and structured data. Known dates are shared by sitemap, WebPage/Article schema and the visible update line on guide articles.

After a substantive main-content or link change, run `npm run stamp -- page.html` (list both EN/ES outputs when both changed). For typo corrections, run `npm run stamp -- --minor page.html`; this updates the content fingerprint without claiming a new publication date. Review each output separately. The validator rejects stale fingerprints. Layout, class names, attribute order and whitespace do not change the fingerprint. Shared business-data changes still require an editorial decision about affected dates.

Run `npm run build`, then `npm run test:browser`. The first browser run requires `npx playwright install chromium`. Chromium checks parsed CSS selector parity, all page/resource responses and mobile overflow, delayed-script header stability, no-JavaScript navigation, calculator limits and clipboard behavior, and serious/critical accessibility issues on every generated page. Responsive captures are written to ignored `test-results/`. CI runs these checks before uploading the deployment artifact.

The page manifest explicitly defines routes and schema membership; there are no separate hard-coded page-count gates to update when adding a page.
