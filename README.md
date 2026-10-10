# RSPS Gold Hub

Static source and deterministic build pipeline for [rsps-gold.com](https://rsps-gold.com/).

## Requirements

- Node.js 24
- npm (included with the standard Node.js distribution)

## Commands

```text
npm ci
npm run validate
npm run build
```

`npm run validate` is the single release gate. It validates the authoring source, creates two independent builds, compares every output hash for determinism, and checks the generated pages, links, assets, structured data, translations, rates, payment policy, feature bundles, and performance budgets.

`npm run build` recreates `dist/` from the checked-in source. Never edit `dist/`; it is generated and intentionally ignored by Git.

Validation also runs `tools/tests/hardening.test.mjs` with Node's built-in test runner. These regression checks cover price removal, invalid rates, Discord identity changes, JSON-LD escaping, output-directory protection, and error reporting. Unexecuted validation groups report `SKIPPED`, never `PASS`.

Published rates must be positive finite numbers with precision matching `fractionDigits`. Setting a rate to `null` requires removing its numeric price and estimate markers from the authored page and homepage cards; otherwise the build stops rather than publishing an old price. Discord identity updates preserve external review URLs and their historical labels. Other historical text can be marked with `data-identity="historical"`.

Custom output directories must be outside the source tree and cannot contain it. The only allowed output inside the source tree is `dist/`; junctions and symbolic links cannot bypass these protections. An existing custom output must be empty or carry a recognized build manifest before it can be cleared.

## Architecture

- Root HTML, CSS, and JavaScript files are the authoring source. The root `CNAME` file is the GitHub Pages domain marker and is validated against the configured origin; the remaining public metadata files are generated.
- `src/data/site.mjs` is the source of truth for site identity and canonical origin, Discord identity, supported servers, published rates and payment-policy wording.
- `src/data/pages.mjs` is the source of truth for public paths, sitemap membership, English/Spanish relationships, FAQ schema scope, and per-page CSS/JavaScript features.
- `src/templates/site.webmanifest.json` contains only the non-identity web-app manifest fields.
- `tools/build.mjs` renders shared facts, synchronizes visible FAQ content with existing `FAQPage` JSON-LD, folds page-local styles and runtimes into content-addressed bundles, rewrites optimized image references, generates the deployment CNAME/robots/sitemap/webmanifest, and writes `dist/`.
- `tools/validate.mjs` is the consolidated repository-wide validator.
- `.github/workflows/pages.yml` validates, builds, and uploads the generated `dist/` artifact before deployment is allowed.

All established public page paths are preserved. Compatibility copies of historical CSS/JavaScript asset URLs remain in the artifact, while generated pages load smaller content-addressed bundles that are reused whenever their bytes match.

See `ARCHITECTURE.md` for the dependency map, recorded baseline, and measured before/after results.

## Publishing

GitHub Pages must use **GitHub Actions** as its publishing source. Pull requests run the quality gate without deploying. A push to `main` can deploy only after validation and the production build both pass.

Runs for the same branch are serialized so that a newer push does not cancel an active production deployment.

Do not push or deploy without the site owner's explicit authorization.

## Content revisions and browser checks

`src/data/content-revisions.json` owns verified modification dates. Historical dates that cannot be established are `null`: the build omits them from sitemap and structured data. Known dates are shared by sitemap, WebPage/Article schema and the visible update line on guide articles.

After a substantive main-content or link change, run `npm run stamp -- page.html` (list both EN/ES outputs when both changed). For typo corrections, run `npm run stamp -- --minor page.html`; this updates the content fingerprint without claiming a new publication date. Review each output separately. The validator rejects stale fingerprints. Layout, class names, attribute order and whitespace do not change the fingerprint. Shared business-data changes still require an editorial decision about affected dates.

Run `npm run build`, then `npm run test:browser`. The first browser run requires `npx playwright install chromium`. Chromium checks parsed CSS selector parity, all page/resource responses and mobile overflow, delayed-script header stability, no-JavaScript navigation, calculator limits and clipboard behavior, and serious/critical accessibility issues on representative pages. Responsive captures are written to ignored `test-results/`. CI runs these checks before uploading the deployment artifact.

The page manifest explicitly defines routes and schema membership; there are no separate hard-coded page-count gates to update when adding a page.
