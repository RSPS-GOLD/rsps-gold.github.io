(() => {
  const finder = document.querySelector('[data-roat-rank-finder]');
  const budget = finder?.querySelector('[data-rank-budget]');
  if (!budget) return;

  const ranks = JSON.parse(document.getElementById('roat-donator-rank-data').textContent);
  const current = budget.querySelector('#roat-owned-rank');
  const price = budget.querySelector('#roat-ticket-price');
  const bank = budget.querySelector('#roat-ticket-bank');
  const total = budget.querySelector('[data-ticket-total]');
  const quote = budget.querySelector('[data-ticket-quote]');
  const minimum = Number(finder.dataset.minimumM);
  const limits = JSON.parse(finder.dataset.orderLimits || 'null');
  const prices = new Map();
  const format = value => value.toLocaleString('en-US') + ' PKP';

  for (const rank of ranks) current.add(new Option(rank.name, rank.id));

  // Parse whole points exactly, including fractional quantities of K, M and B.
  function points(input) {
    let raw = input.value.trim().toLowerCase();
    if (!raw && input === bank) return 0;
    // 1,500M could be 1.5M or 1500M. Require unambiguous notation.
    if (/^\d+,\d{3}[kmb]$/.test(raw)) return null;
    if (/^\d{1,3}(,\d{3})+$/.test(raw)) raw = raw.replaceAll(',', '');
    const match = raw.match(/^(\d+)(?:(?:[.,](\d+))?([kmb]))?$/);
    if (!match) return null;
    const decimals = { k: 3, m: 6, b: 9 }[match[3]] || 0;
    const fraction = (match[2] || '').replace(/0+$/, '');
    if (fraction.length > decimals) return null;
    const amount = Number(match[1] + fraction.padEnd(decimals, '0'));
    return Number.isSafeInteger(amount) ? amount : null;
  }

  function update() {
    const id = finder.dataset.matchedRank;
    const index = ranks.findIndex(rank => rank.id === id);
    budget.hidden = index < 0;
    quote.hidden = true;
    quote.href = 'roat-pkz-gold.html#server-quote-title';
    if (index < 0) return;

    const rank = ranks[index].name;
    budget.querySelector('[data-ticket-name]').textContent = rank;
    price.value = prices.get(id) || '';
    const covered = current.selectedIndex > index;
    price.disabled = bank.disabled = covered;
    const cost = points(price);
    const available = points(bank);
    price.setAttribute('aria-invalid', String(!covered && !!price.value && !cost));
    bank.setAttribute('aria-invalid', String(!covered && available === null));
    if (covered) {
      total.textContent = 'Your rank already includes these perks. No ticket needed (0 PKP).';
    } else if (!cost || available === null) {
      total.textContent = available === null
        ? 'Enter a balance of zero or more whole PKP.'
        : 'Enter a positive price in whole PKP for one ' + rank + ' ticket.';
    } else {
      const missing = cost - available;
      total.textContent = 'Ticket cost ' + format(cost) + ' · ' +
        (missing > 0 ? format(missing) + ' still needed.' : 'Fully funded with ' + format(-missing) + ' left.');
      if (missing <= 0) return;

      quote.hidden = false;
      // Only send an exact, orderable amount. Preserve smaller gaps in PKP.
      if (!limits || !minimum) return;
      const amount = missing / 1e6;
      if (amount < minimum) {
        total.textContent += ' The minimum order is ' + minimum + 'M PKP.';
      } else if (amount > limits.maximum) {
        total.textContent += ' This exceeds the ' + limits.maximum + 'M PKP order limit.';
      } else if (missing % (1e6 / 10 ** limits.decimals) === 0) {
        quote.href = 'roat-pkz-gold.html?amount=' + amount + '#server-quote-title';
      } else {
        total.textContent += ' Enter your preferred quantity on the price page.';
      }
    }
  }

  price.addEventListener('input', () => {
    prices.set(finder.dataset.matchedRank, price.value);
    update();
  });
  bank.addEventListener('input', update);
  // Checkbox handlers set the matching rank before this event bubbles.
  finder.addEventListener('change', update);
  finder.addEventListener('click', event => {
    if (!event.target.closest('[data-roat-rank-reset]')) return;
    prices.clear();
    price.value = bank.value = current.value = '';
    update();
  });
  window.addEventListener('pageshow', update);
  update();
})();
