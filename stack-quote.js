(() => {
  'use strict';
  const query = selector => document.querySelector(selector);
  const form = query('.gold-calculator');
  if (!form) return;
  const config = JSON.parse(form.dataset.quoteConfig);
  const roat = config.server === 'roatPkz';
  const es = document.documentElement.lang === 'es';
  const say = (en, spanish) => es ? spanish : en;
  const locale = es ? 'es-ES' : 'en-US';
  const count = new Intl.NumberFormat(locale, { useGrouping: 'always' });
  const money = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' });
  const params = new URLSearchParams(location.search);
  const fromGuide = !roat && params.get('ref') === 'impact-donator';
  const find = selector => form.querySelector(selector);
  const input = find('[data-quote-amount]');
  const unit = find('.gold-unit');
  const error = find('[data-quote-error]');
  const feeNote = find('.gold-fee-note');
  const nextStep = find('[data-quote-next]');
  const result = find('[data-stack-result]');
  const stack = find('[data-token-stack]');
  const total = find('[data-token-total]');
  const quantity = find('[data-stack-amount]');
  const price = find('[data-stack-price]');
  const rate = find('[data-stack-rate]');
  const betterTier = find('[data-better-tier]');
  const preview = find('details');
  const message = find('[data-quote-message]');
  const copy = find('[data-copy-target]');
  const actions = find('.gold-quote-actions');
  const contact = find('[data-quote-contact]');
  const presets = [...form.querySelectorAll('.gold-presets button')];
  const raidExample = query('[data-buy-example]');
  const priceExamples = document.querySelectorAll('#rates [data-price-example]');
  let currentTier;
  const contactQuote = query('[data-contact-quote]');
  const contactTitle = query('#contact [data-seller-title]');
  const saleLink = query('[data-contact-sale-link]');
  const buyerIntro = query('[data-contact-intro]');
  const sellerIntro = query('[data-contact-sale]');
  const buyTitle = contactTitle?.textContent;
  const sellLabel = saleLink?.textContent;
  const sellAmount = contactQuote && query('[data-sell-amount]');
  let editingSale = location.hash === '#sell' || (location.hash === '#safety' && history.state?.quoteSale === true)
    || Boolean(sellAmount?.value.trim());
  const perUnit = 10n ** BigInt(config.limits.decimals);
  // Artwork is cosmetic. Roat stacks count PK Points, only Impact uses GP per token.
  const basePerStep = (roat ? 1_000_000n : 1_000_000_000n) / perUnit;
  const perItem = roat ? 1n : BigInt(config.tokenValue);
  const tiers = config.tiers.map(({ from, usd }) => ({
    from: BigInt(from) * perUnit,
    cents: BigInt(Math.round(usd * 100)),
  }));
  const minimum = tiers[0].from;
  const currency = roat ? 'PKP' : 'GP';
  const unitLabel = config.unit + ' ' + currency;

  function inRateUnits(value) {
    const decimal = String(value % perUnit).padStart(config.limits.decimals, '0').replace(/0+$/, '');
    return String(value / perUnit) + (decimal ? '.' + decimal : '');
  }

  // Calculate and compare customer totals in whole cents, rounding only once.
  function centsFor(value, tier) {
    return (value * tier.cents + perUnit / 2n) / perUnit;
  }

  function dollars(cents) {
    return '$' + money.format(Number(cents) / 100);
  }

  function showPrice(value, example) {
    const index = tiers.findLastIndex(tier => tier.from <= value);
    if (!example && priceExamples.length) {
      currentTier = priceExamples[index]?.closest('tr');
      currentTier?.setAttribute('aria-current', 'true');
    }
    const tier = tiers[index];
    const cents = centsFor(value, tier);
    rate.textContent = dollars(tier.cents) + say(' per 1', ' por 1') + config.unit;
    const next = tiers[index + 1];
    if (!example && next) {
      const nextCents = centsFor(next.from, next);
      if (nextCents <= cents) {
        const amount = inRateUnits(next.from);
        const saving = cents - nextCents;
        const difference = saving
          ? say('Save ', 'Ahorra ') + dollars(saving)
          : say('Same price', 'Mismo precio');
        betterTier.dataset.betterTier = amount;
        betterTier.textContent = say('Get ', 'Elige ') + amount + config.unit + say(' for ', ' por ') + dollars(nextCents) + ' · ' + difference;
        betterTier.hidden = false;
      }
    }
    return dollars(cents) + ' USD';
  }

  function showStack(steps) {
    const value = steps * basePerStep;
    const items = value / perItem;
    const remainder = value % perItem;
    const millions = items >= 10_000_000n;
    const thousands = items >= 100_000n;
    stack.dataset.stackSize = millions ? 'millions' : thousands ? 'thousands' : 'small';
    stack.textContent = millions ? items / 1_000_000n + 'M' : thousands ? items / 1000n + 'K' : String(items);
    stack.style.setProperty('--digits', Math.max(5, stack.textContent.length));
    stack.parentElement.hidden = !items;
    const label = roat ? ' PKP' : items === 1n ? say(' platinum token', ' ficha de platino') : say(' platinum tokens', ' fichas de platino');
    total.textContent = [
      items ? count.format(items) + label : '',
      remainder ? count.format(remainder) + ' GP' : '',
    ].filter(Boolean).join(' + ');
  }

  // Use the calculator's validated message verbatim. Never suggest a buy
  // request to somebody preparing a sale, or show the default example here.
  function syncContactQuote() {
    if (!contactQuote) return;
    const show = Boolean(message.textContent && !editingSale);
    if (sellerIntro.hidden === editingSale) {
      contactTitle.textContent = editingSale ? contactTitle.dataset.sellerTitle : buyTitle;
      saleLink.textContent = editingSale ? saleLink.dataset.returnLabel : sellLabel;
      sellerIntro.hidden = !editingSale;
    }
    buyerIntro.hidden = show || editingSale;
    if (!show && contactQuote.hidden) return;
    contactQuote.hidden = !show;
    contactQuote.querySelector('[data-final-message]').textContent = show ? message.textContent : '';
    contactQuote.querySelector('[data-contact-quantity]').textContent = show ? quantity.textContent : '';
    contactQuote.querySelector('[data-contact-price]').textContent = show ? price.textContent : '';
    const icon = contactQuote.querySelector('[data-contact-stack]');
    icon.dataset.count = show ? stack.textContent : '';
    icon.dataset.stackSize = show ? stack.dataset.stackSize : '';
    if (!show) contactQuote.querySelector('details').open = false;
  }

  function update() {
    updateCalculator();
    syncContactQuote();
  }

  function updateCalculator() {
    actions.classList.remove('request-copied');
    currentTier?.removeAttribute('aria-current');
    currentTier = null;
    const raw = input.value.trim();
    if (raidExample) {
      const label = !raw && !invalidLink
        ? say('Price for ', 'Precio de ') + raidExample.dataset.buyExample + 'B'
        : raidExample.dataset.defaultLabel;
      raidExample.firstChild.nodeValue = label + ' ';
    }
    const orderAmount = parseOrderAmount(raw, config.unit, config.limits);
    showOrderNotation(input, orderAmount);
    const parsed = orderAmount ? BigInt(orderAmount.steps) : null;
    const belowMinimum = parsed !== null && parsed < minimum;
    const value = belowMinimum ? null : parsed;
    const example = !raw && !invalidLink;
    nextStep.textContent = example
      ? say('Choose an amount to copy your request.', 'Elige una cantidad para copiar tu solicitud.')
      : say('Copy your message and paste it into Discord.', 'Copia el mensaje y pégalo en Discord.');
    betterTier.hidden = true;
    betterTier.textContent = betterTier.dataset.betterTier = '';
    error.textContent = message.textContent = '';
    input.removeAttribute('aria-invalid');
    input.dataset.validatedAmount = '';
    copy.disabled = contact.hidden = preview.hidden = !value;
    if (!value) preview.open = false;
    for (const button of presets) {
      const n = BigInt(button.dataset.roatPreset || button.dataset.impactPreset);
      button.setAttribute('aria-pressed', String(value === n * perUnit));
    }
    const hasUnit = raw.toUpperCase().endsWith(config.unit);
    unit.textContent = hasUnit ? currency : unitLabel;
    unit.toggleAttribute('data-currency-only', hasUnit);
    result.hidden = feeNote.hidden = !value && !example;
    if (result.hidden) {
      input.setAttribute('aria-invalid', 'true');
      stack.textContent = total.textContent = quantity.textContent = price.textContent = '';
      rate.textContent = '';
      if (invalidLink) error.textContent = say('Invalid amount in the link. Enter a new amount in ', 'Cantidad del enlace no válida. Introduce otra cantidad en ') + unitLabel + '.';
      else if (belowMinimum) error.textContent = say('Minimum order is ', 'El pedido mínimo es de ') + inRateUnits(minimum) + unitLabel + '.';
      else error.textContent = orderLimitError(raw, config.unit, config.limits, es) || (roat
        ? say('Enter an amount in millions of PKP, e.g. 7.5M.', 'Escribe la cantidad en millones de PKP, por ejemplo 7,5M.')
        : say('Enter an amount in billions, e.g. 7.5B.', 'Escribe la cantidad en miles de millones, por ejemplo 7,5B.'));
      return;
    }

    const shown = value || BigInt(config.example) * perUnit;
    const amount = inRateUnits(shown);
    const sum = showPrice(shown, example);
    const order = (es ? amount.replace('.', ',') : amount) + unitLabel;
    quantity.textContent = (example ? say('Example · ', 'Ejemplo · ') : '') + order;
    price.textContent = sum;
    showStack(shown);
    if (example) return;

    input.dataset.validatedAmount = amount;
    const request = roat ? order + ' ' + say('on Roat PKZ', 'en Roat PKZ') : order + ' (' + config.currency + ')';
    message.textContent = [
      say('Hi, could I get a quote for ', 'Hola, ¿me das un precio para ') + request + '?',
      say('Estimate before fees: ', 'Estimación antes de comisiones: ') + sum,
      say('Please confirm stock, delivery time and the total including fees.',
        'Confirma las existencias, el plazo de entrega y el total con comisiones.'),
      fromGuide ? 'Ref: web-guide-impact-donator' : '',
    ].filter(Boolean).join('\n');
  }

  function setAmount(value) {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  betterTier.addEventListener('click', () => {
    const amount = betterTier.dataset.betterTier;
    if (!amount) return;
    setAmount(amount);
    find('[aria-pressed="true"]')?.focus();
  });
  for (const button of presets) {
    button.addEventListener('click', event => {
      const reveal = event.detail > 0 && contact.hidden;
      const n = button.dataset.roatPreset || button.dataset.impactPreset;
      setAmount(n);
      // Reveal newly inserted actions only on a tap. Leave the presets in
      // view and let keyboard users and subsequent comparisons scroll normally.
      if (reveal) {
        const bottom = actions.getBoundingClientRect().bottom + (innerHeight <= 425 ? 8 : 16);
        const clearance = parseFloat(getComputedStyle(input).scrollMarginTop) || 0;
        // On very short screens prioritize the result and its actions over the presets.
        const presetTop = button.getBoundingClientRect().top;
        const top = bottom - presetTop + clearance <= innerHeight
          ? presetTop : result.getBoundingClientRect().top;
        const delta = Math.min(bottom - innerHeight, top - clearance);
        if (delta > 0) window.scrollBy({ top: delta, behavior: 'instant' });
      }
    });
  }
  // Only change the current quote for ordinary navigation in this tab.
  function onFollow(link, action) {
    link?.addEventListener('click', event => {
      if (!event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) action(event);
    });
  }
  // A copied link quotes the displayed example. Normal clicks stay on this page.
  for (const link of priceExamples) {
    const example = link.dataset.priceExample;
    const query = new URLSearchParams({ amount: example });
    if (fromGuide) query.set('ref', 'impact-donator');
    link.href = '?' + query + '#server-quote-title';
    onFollow(link, event => {
      event.preventDefault();
      location.hash = link.hash;
      setAmount(example);
    });
  }
  onFollow(raidExample, () => {
    if (!input.value.trim() && !invalidLink) setAmount(raidExample.dataset.buyExample);
  });
  const requested = params.get('amount');
  let linkedAmount;
  let invalidLink = false;
  function readLinkedAmount(raw) {
    linkedAmount = raw;
    invalidLink = Boolean(raw && !parseOrderAmount(raw, config.unit, config.limits));
    input.value = invalidLink ? '' : raw || '';
  }
  if (requested) readLinkedAmount(requested);
  // Only amend an existing quote link. Keep plain visits and seller amounts private.
  function syncLinkedQuote() {
    const url = new URL(location.href);
    const amount = input.dataset.validatedAmount;
    if ((url.searchParams.get('amount') || '') === amount) return;
    if (amount) url.searchParams.set('amount', amount);
    else url.searchParams.delete('amount');
    try {
      history.replaceState(history.state, '', url);
      linkedAmount = amount || null;
    } catch {
      // Some embedded browsers restrict History API calls. The calculator still works.
    }
  }
  input.addEventListener('input', () => {
    editingSale = false;
    invalidLink = false;
    update();
    if (requested) syncLinkedQuote();
  });
  function showSale(active) {
    if (editingSale === active) return;
    editingSale = active;
    syncContactQuote();
  }
  // Clearing the seller field is still a sale edit. Do not revive a previous purchase.
  sellAmount?.addEventListener('input', () => showSale(true));
  // Direct links, browser history and repeated clicks can switch the contact
  // section before either form has an amount. Keep both inputs untouched.
  if (contactQuote) {
    window.addEventListener('popstate', event => {
      if (requested) {
        const raw = new URLSearchParams(location.search).get('amount');
        if (raw !== linkedAmount) {
          readLinkedAmount(raw);
          update();
        }
      }
      if (location.hash === '#safety' && typeof event.state?.quoteSale === 'boolean') {
        showSale(event.state.quoteSale);
      }
    });
    window.addEventListener('hashchange', () => {
      if (location.hash === '#sell' || location.hash === '#server-quote-title') {
        showSale(location.hash === '#sell');
      } else if (location.hash === '#safety' && history.state?.quoteSale !== editingSale) {
        // The ID check is shared by buyers and sellers. Remember only the intent.
        try {
          history.replaceState({ ...history.state, quoteSale: editingSale }, '');
        } catch {
          // Contact verification still works without history access.
        }
      }
    });
    const contactLinks = [
      'a[href="#sell"]', '#sell a[href="#safety"]', 'a[href="#server-quote-title"]',
      '[data-buy-contact]', '#how-to-order a[href="#safety"]', '#how-to-order a[href="#contact"]', '#how-to-order a[href="#discord-id"]',
    ];
    for (const link of document.querySelectorAll(contactLinks.join(','))) {
      onFollow(link, () => showSale(link.hash === '#sell' || Boolean(link.closest('#sell'))));
    }
  }
  // Confirming a quantity or copying an existing request doesn't fire input.
  sellAmount?.closest('.seller-quote').addEventListener('click', event => {
    if (event.target.closest('[data-sell-choice] button, .copy-btn')) showSale(true);
  });
  copy.addEventListener('click', () => showSale(false));
  window.addEventListener('pageshow', event => { if (event.persisted) update(); });
  update();
  nextStep.hidden = false;
  find('[data-quote-fallback]').hidden = true;
  find('[data-quote-controls]').disabled = false;
})();
