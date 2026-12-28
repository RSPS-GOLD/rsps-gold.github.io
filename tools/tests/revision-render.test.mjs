import test from 'node:test';
import assert from 'node:assert/strict';
import { getPageByOutput } from '../../src/data/pages.mjs';
import {
  PAYMENT_POLICY, formatCommercialPaymentFaqAnswer,
  formatCommercialPaymentFaqQuestion, formatPublishedRate,
} from '../../src/data/site.mjs';
import { contentRevisionHash, renderRevisionDate } from '../lib/content-revisions.mjs';
import { renderSupportedServersFaq } from '../lib/html-render.mjs';

test('a navigation disclosure cannot absorb the content before a matching FAQ', () => {
  const header = '<details><summary>Menu</summary></details><main><h1>Buy gold</h1>';
  const faq = '<details><summary>Which RSPS servers are supported?</summary><p>Old</p></details>';
  const result = renderSupportedServersFaq(header + faq + '</main>', getPageByOutput('index.html'), 'Updated');
  assert.equal(result, header + faq.replace('Old', 'Updated') + '</main>');
});

// Keep unrelated generated sections outside main so the expected digest
// can be calculated directly from the public words and destinations.
const shopSlots = '<!-- server-quote --><!-- selling-links -->';
const homeSlots = '<!-- server-picker --><!-- rate-list --><!-- seller-routes --><!-- minimum-orders -->';
const main = content => `<main>${content}</main>`;

test('flat-rate revisions use the published price, not the template price', () => {
  for (const server of ['alora', 'orion', 'ferox']) {
    const page = getPageByOutput(`${server}-gold.html`);
    const source = main('<p>From $99999 per 1B</p>');
    const actual = contentRevisionHash(source + shopSlots, page);
    assert.equal(actual, contentRevisionHash(main(formatPublishedRate(server))), server);
    assert.notEqual(actual, contentRevisionHash(source), server);
    assert.equal(actual, contentRevisionHash(source.replace('99999', '88888') + shopSlots, page));
  }
});

test('commercial FAQ fingerprints follow shared payment terms for named and unlisted servers', () => {
  for (const output of ['alora-gold.html', 'runex-gold.html', 'other-rsps-gold.html']) {
    const page = getPageByOutput(output);
    const question = formatCommercialPaymentFaqQuestion(page.server);
    const faq = answer => main(`<details><summary>${question}</summary><p>${answer}</p></details>`);
    const expected = faq(formatCommercialPaymentFaqAnswer(page.server));
    const actual = contentRevisionHash(faq('Old terms') + shopSlots, page);
    assert.equal(actual, contentRevisionHash(expected), output);
    assert.notEqual(actual, contentRevisionHash(faq('Old terms')), output);
  }
});

test('both home pages use their localized payment terms when stamped', () => {
  for (const output of ['index.html', 'es/index.html']) {
    const page = getPageByOutput(output);
    const source = main('<p data-payment-copy="homepage.intro">Old terms</p>');
    const expected = main(PAYMENT_POLICY.fragments[page.language].homepage.intro);
    assert.equal(contentRevisionHash(source + homeSlots, page), contentRevisionHash(expected), output);
  }
});

test('a date added by the guide renderer does not change its own fingerprint', () => {
  const guide = main('<h1>Guide</h1><p>First route</p>');
  const dated = renderRevisionDate(guide, { family: 'guide-article', lastModified: '2026-01-01' });
  assert.notEqual(guide, dated);
  assert.equal(contentRevisionHash(guide), contentRevisionHash(dated));
  assert.notEqual(contentRevisionHash(guide), contentRevisionHash(dated.replace('First', 'Second')));
});
