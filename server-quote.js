(function () {
  'use strict';
  const form = document.querySelector('[data-server-quote]');
  if (!form) return;
  const config = JSON.parse(form.dataset.quoteConfig);
  const es = document.documentElement.lang === 'es';
  const say = (en, spanish) => es ? spanish : en;
  const find = name => form.querySelector('[data-quote-' + name + ']');
  const amount = find('amount');
  const server = find('server');
  const currency = find('currency');
  const preview = form.querySelector('details');
  const copy = form.querySelector('[data-copy-target]');
  const contact = find('contact');
  const error = find('error');
  const estimate = find('estimate');
  const message = find('message');
  const params = new URLSearchParams(location.search);
  let money;
  function formatPrice(price) {
    if (!money) money = new Intl.NumberFormat(es ? 'es-ES' : 'en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
    return money.format(price);
  }
  const inputs = [server, currency, amount].filter(Boolean);

  function parse(raw) {
    const parsed = parseOrderAmount(raw, config.unit, config.limits);
    return parsed?.steps ? parsed : null;
  }

  function amountError(raw) {
    const {maximum, decimals} = config.limits;
    if (/^\d*[.,]\d+/.test(raw) && raw.match(/[.,](\d+)/)[1].length > decimals)
      return say(`Use up to ${decimals} decimal places.`, `Usa hasta ${decimals} decimales.`);
    if (!config.unit) {
      const match = /^(\d+(?:[.,]\d+)?)\s*([KMBT])$/i.exec(raw);
      if (match) {
        const n = Number(match[1].replace(',', '.'));
        const unit = match[2].toUpperCase();
        if (n > maximum) {
          const larger = 'KMBT'['KMBT'.indexOf(unit) + 1];
          const convert = larger && Number.isSafeInteger(n) && n <= maximum * 1000;
          return `Max ${maximum}${unit}. ` + (convert ? `Enter ${n / 1000}${larger} for the same amount.` : 'Ask on Discord about larger amounts.');
        }
      }
      return 'Enter a positive amount with K, M, B or T, e.g. 25M.';
    }
    return say(`Enter a positive amount up to ${maximum}${config.unit} with at most ${decimals} decimal places.`,
      `Introduce una cantidad positiva de hasta ${maximum}${config.unit} con un máximo de ${decimals} decimales.`);
  }

  const example = find('example');
  if (example) {
    example.hidden = false;
    example.addEventListener('click', () => {
      if (amount.value.trim()) return;
      amount.value = example.dataset.quoteExample;
      amount.dispatchEvent(new Event('input', { bubbles: true }));
      preview.open = !preview.hidden;
      amount.focus();
      amount.select();
    });
  }
  const touched = new Set();
  function update() {
    error.textContent = estimate.textContent = message.textContent = '';
    copy.disabled = contact.hidden = preview.hidden = true;
    amount.dataset.validatedAmount = '';
    for (const input of inputs) input.removeAttribute('aria-invalid');
    const details = [server, currency].filter(Boolean);
    const bad = details.find(input => !input.value.trim() || input.value.length > 80 ||
      /[\p{Cc}\p{Cf}<>]/u.test(input.value));
    const raw = amount.value.trim();
    if (example) example.closest('[data-example-panel]').hidden = !!raw;
    const parsed = parse(raw);
    showOrderNotation(amount, parsed);
    const suffix = form.querySelector('.quote-input span');
    if (suffix) suffix.hidden = /[a-z]$/i.test(raw);
    if (bad || !parsed) {
      preview.open = false;
      const field = bad || amount;
      if (!touched.has(field) && !field.value.trim() && !raw) return;
      field.setAttribute('aria-invalid', 'true');
      error.textContent = bad ? (bad === server ? 'Enter a server name (1–80 characters).' : 'Enter a currency name (1–80 characters).')
        : amountError(raw);
      return;
    }
    const { number, unit, steps, scale } = parsed;
    const quantity = number + unit;
    if (config.unit) amount.dataset.validatedAmount = number;
    const price = config.price === null ? null : steps * config.price / scale;
    const sum = price === null ? say('Price on request', 'Precio a consultar')
      : price < 0.01 ? say('Under $0.01 USD', 'Menos de $0,01 USD')
      : say('From $', 'Desde $') + formatPrice(price) + ' USD';
    const total = quantity + (config.server === 'roatPkz' ? ' PKP' : '');
    estimate.textContent = total + ' · ' + sum +
      (price === null ? '' : say(' before fees', ' antes de comisiones'));
    const name = server ? server.value.trim() : config.name;
    const currencyName = currency ? currency.value.trim() : config.currency;
    message.textContent = [
      say('Hi, I would like a quote.', 'Hola, quisiera una cotización.'),
      say('Server: ', 'Servidor: ') + name,
      say('Currency: ', 'Moneda: ') + currencyName,
      say('Amount: ', 'Cantidad: ') + total,
      price === null ? '' : say('Estimate: ', 'Estimación: ') + sum,
      say('Please confirm stock, minimum order, total including fees and delivery.',
          'Confirma las existencias, el pedido mínimo, el total con comisiones y la entrega.')
    ].filter(Boolean).join('\n');
    copy.disabled = contact.hidden = preview.hidden = false;
  }

  for (const input of inputs) {
    input.addEventListener('input', update);
    input.addEventListener('blur', () => {
      touched.add(input);
      if (!input.value.trim()) update();
    });
  }
  // Only maintain a link that arrived with a valid, fixed-unit buyer quote.
  // Plain visits and free-form requests never add entered details to the URL.
  let linkedAmount = params.get('amount');
  if (config.unit && linkedAmount && parse(linkedAmount)) {
    amount.value = linkedAmount;
    amount.addEventListener('input', () => {
      const value = amount.dataset.validatedAmount || null;
      if (value === linkedAmount) return;
      const url = new URL(location.href);
      if (value) url.searchParams.set('amount', value);
      else url.searchParams.delete('amount');
      try {
        history.replaceState(history.state, '', url);
        linkedAmount = value;
      } catch {
        // A restricted History API must not prevent requesting a quote.
      }
    });
    window.addEventListener('popstate', () => {
      const raw = new URLSearchParams(location.search).get('amount');
      if (raw === linkedAmount) return;
      linkedAmount = raw;
      amount.value = raw && parse(raw) ? raw : '';
      update();
    });
  }
  window.addEventListener('pageshow', event => {
    if (event.persisted) update();
  });
  update();
  find('fallback').hidden = true;
  find('controls').disabled = false;
})();
