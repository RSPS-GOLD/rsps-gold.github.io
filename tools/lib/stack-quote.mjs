import { DISCORD, ORDER_LIMITS, SERVERS, formatUsdAmount } from '../../src/data/site.mjs';

// Match the client display for both the quick amounts and the initial quote.
export function inventoryStack(items) {
  if (!Number.isSafeInteger(items) || items < 0) throw new RangeError('Expected a whole inventory count');
  if (items >= 10_000_000) return { size: 'millions', label: Math.floor(items / 1_000_000) + 'M' };
  if (items >= 100_000) return { size: 'thousands', label: Math.floor(items / 1000) + 'K' };
  return { size: 'small', label: String(items) };
}

export function inventoryItem(server, es) {
  const { currency } = server;
  if (server.id === 'impact') {
    return { image: 'impact-platinum-tokens', name: es ? 'fichas de platino' : 'platinum tokens', perUnit: 1e9 / currency.platinumTokenValueCoins, attribute: 'data-impact-preset' };
  }
  if (server.id === 'roatPkz') {
    return { image: 'roat-pk-points', name: 'PKP', perUnit: 1e6, attribute: 'data-roat-preset' };
  }
  return { image: 'spawnpk-cash-bag', name: es ? 'bolsas de 100M' : '100M cash bags', perUnit: 1e12 / currency.cashBagValueCoins, attribute: 'data-spawnpk-amount' };
}

function inventoryImage(item) {
  return `<img src="/assets/inventory/${item.image}.png" width="32" height="32" alt="">`;
}

export function renderStackPresets(page) {
  const server = SERVERS[page.server];
  const { currency, tiers } = server;
  const unit = currency.units.short.slice(1);
  const es = page.language === 'es';
  const count = new Intl.NumberFormat(es ? 'es-ES' : 'en-US', { useGrouping: 'always' });
  const roat = server.id === 'roatPkz';
  const item = inventoryItem(server, es);
  const amounts = tiers.map(tier => tier.from);
  // Roat also offers two common order sizes between its price thresholds.
  if (roat) {
    for (const n of [10, 25]) {
      if (n > server.minimumUnits && n < tiers.at(-1).from && !amounts.includes(n)) amounts.push(n);
    }
    amounts.sort((a, b) => a - b);
  }
  return amounts.map(amount => {
    const items = amount * item.perUnit;
    const { size, label } = inventoryStack(items);
    const icon = `<span class="preset-stack" aria-hidden="true" data-stack-size="${size}" data-count="${label}">${inventoryImage(item)}</span>`;
    return `<button type="button" ${item.attribute}="${amount}" aria-pressed="false" aria-description="${count.format(items)} ${item.name}">${icon}${amount}${unit}</button>`;
  }).join('\n        ');
}

// Order amounts stay in the published unit. Inventory counts are for reference only.
function settings(page) {
  const server = SERVERS[page.server];
  const roat = server.id === 'roatPkz';
  const slug = roat ? 'roat' : 'impact';
  const es = page.language === 'es';
  const say = (en, spanish) => es ? spanish : en;
  const locale = es ? 'es-ES' : 'en-US';
  const count = new Intl.NumberFormat(locale, { useGrouping: 'always' });
  const usd = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const price = server.publishedRate.usd;
  const tiers = server.tiers;
  const unit = server.currency.units.short.slice(1);
  const tokenValue = server.currency.platinumTokenValueCoins;
  const item = inventoryItem(server, es);
  const example = roat ? Math.max(10, server.minimumUnits) : server.minimumUnits;
  return {
    roat, slug, say, unit, example,
    config: { server: server.id, price, unit, currency: server.currency.canonicalName, tokenValue, tiers, example, limits: ORDER_LIMITS },
    item,
    exact: n => count.format(n * item.perUnit),
    money: n => '$' + usd.format(n),
  };
}

// Use whole-order prices for both the gear example and the FAQ comparisons.
function orderPrices(tiers, amounts) {
  return amounts.map(amount => {
    const tier = tiers.findLast(t => t.from <= amount);
    if (!tier || amount > ORDER_LIMITS.maximum) return null;
    const cents = Math.round(tier.usd * 100);
    return { amount, cents, total: cents * amount };
  });
}

export function impactGearComparison(language, tiers = SERVERS.impact.tiers) {
  const missing = 12;
  const next = tiers.find(t => t.from > missing);
  if (!next) return '';
  const [small, large] = orderPrices(tiers, [missing, next.from]);
  if (!small || !large || large.total >= small.total) return '';
  const usd = cents => '$' + formatUsdAmount(cents / 100, {
    locale: language, fractionDigits: 2, compact: cents % 100 === 0,
  });
  return language === 'es'
    ? `Antes de comisiones, ${missing}B cuestan ${usd(small.total)}. Con ${large.amount}B, la tarifa baja a ${usd(large.cents)} por 1B y el total a ${usd(large.total)}.`
    : `Before fees, ${missing}B costs ${usd(small.total)}. At ${large.amount}B, the rate drops to ${usd(large.cents)} per 1B, bringing the total down to ${usd(large.total)}.`;
}

export function renderOrderComparison({ server, language }, tiers = SERVERS[server].tiers) {
  const es = language === 'es';
  const unit = SERVERS[server].currency.units.short.slice(1);
  const threshold = tiers.at(-1)?.from;
  const prices = orderPrices(tiers, server === 'impact' ? [45, 50] : [threshold - 1, threshold]);
  const [small, large] = prices;
  if (!small || !large || large.total >= small.total) return '';

  const usd = new Intl.NumberFormat(es ? 'es-ES' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = cents => '$' + usd.format(cents / 100);
  const rows = prices.map(({ amount, cents, total }) =>
    `<div><dt><strong>${amount}${unit}</strong> × ${money(cents)}</dt><dd>${money(total)}</dd></div>`
  ).join('');
  const lower = small.amount + unit;
  const higher = large.amount + unit;
  return `<div class="order-comparison">
    <h3>${es ? `¿Por qué ${higher} cuestan menos que ${lower}?` : `Why does ${higher} cost less than ${lower}?`}</h3>
    <p>${es ? `La tarifa más baja se aplica a los ${higher} del pedido.` : `The lower rate applies to all ${higher} in the order.`}</p>
    <dl>${rows}</dl>
    <small>${es ? 'Precios en USD antes de comisiones' : 'Prices in USD before fees'}</small>
  </div>`;
}

export function renderTierRows(page) {
  const { tiers, currency } = SERVERS[page.server];
  const unit = currency.units.short.slice(1);
  const es = page.language === 'es';
  const usd = new Intl.NumberFormat(es ? 'es-ES' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const bagsPerT = page.server === 'spawnPk' ? inventoryItem(SERVERS[page.server], es).perUnit : null;
  const count = new Intl.NumberFormat(es ? 'es-ES' : 'en-US', { useGrouping: 'always' });
  return tiers.map(({ from, usd: rate }, i) => {
    const label = from + unit;
    const upper = tiers[i + 1]?.from;
    const range = upper ? label + (es ? ' a menos de ' : ' to under ') + upper + unit : label + '+';
    const example = `${label} = $${usd.format(from * rate)}`;
    const total = bagsPerT === null
      ? `<a data-price-example="${from}">${example}<span class="sr-only"> ${es ? 'en la calculadora' : 'in the calculator'}</span></a>`
      : `<a data-spk-example="${from}"><span>${example} <small class="spk-bag-count">${count.format(from * bagsPerT)} ${es ? 'bolsas' : 'Cash Bags'}</small></span></a>`;
    return `<tr><th scope="row">${range}</th><td>$${usd.format(rate)}</td><td>${total}</td></tr>`;
  }).join('\n    ');
}

// Display the same validated quote near the Discord link after reading the FAQ.
export function renderContactQuote(page) {
  const { slug, item, say } = settings(page);
  const id = slug + '-contact-message';
  return `<div data-contact-quote hidden>
    <p>${say('Copy the message into Discord to confirm stock, delivery time and the total including fees.', 'Copia el mensaje en Discord para confirmar la disponibilidad, la hora de entrega y el total con comisiones.')}</p>
    <div class="contact-order">
      <details>
        <summary>
          <span class="preset-stack" data-contact-stack aria-hidden="true">${inventoryImage(item)}</span>
          <span class="contact-estimate">
            <strong data-contact-quantity></strong>
            <span><b data-contact-price></b> <span>${say('before fees', 'antes de comisiones')}</span></span>
          </span>
          <span class="contact-preview">${say('Preview message', 'Ver mensaje')}</span>
        </summary>
        <p id="${id}" data-final-message></p>
      </details>
      <button type="button" class="btn btn--ghost copy-btn" data-copy-target="${id}" data-action="copy-server-quote" data-event-label="${slug}-contact" data-profile-copy="quote">${say('Copy message', 'Copiar mensaje')}</button>
    </div>
  </div>`;
}

export function renderStackRates(page) {
  const { slug, say, unit } = settings(page);
  const headings = [say('Order size', 'Cantidad'), say('Per 1', 'Por 1') + unit, say('Example (USD)', 'Ejemplo (USD)')];
  return `<table aria-labelledby="${slug}-rates-title" aria-describedby="${slug}-fees">
    <thead><tr>${headings.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
    <tbody>${renderTierRows(page)}</tbody>
  </table>`;
}

export function renderStackQuote(page) {
  const { roat, slug, say, config, item, exact, unit, money, example } = settings(page);
  const rate = config.tiers.findLast(tier => tier.from <= example).usd;
  const examplePrice = money(example * rate);
  const stack = inventoryStack(example * item.perUnit);
  // Keep the example amount separate from the headline rate rewritten by applyRateToText.
  const exampleRate = `<span data-stack-rate><span>${money(rate)}</span> ${say('per', 'por')} 1${unit}</span>`;
  const encoded = JSON.stringify(config).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
  const title = roat ? say('PKP calculator', 'Calculadora de PKP') : say('Impact gold calculator', 'Calculadora de oro de Impact');
  const label = roat
    ? say('PK Points in millions (M)', 'Puntos PK en millones (M)')
    : say('Gold in billions (B)', 'Oro en miles de millones (B)');
  const minimum = config.tiers[0].from + unit;
  const { maximum, decimals } = config.limits;
  const help = say(`${minimum}–${maximum}${unit} · Up to ${decimals} decimal places.`, `${minimum}–${maximum}${unit} · Hasta ${decimals} decimales.`);
  const fallback = roat
    ? say('See the prices below or send your amount in millions of PKP to ', 'Consulta los precios o envía la cantidad en millones de PKP a ')
    : say('See the prices below or send your Impact amount in billions of GP to ', 'Consulta los precios o envía la cantidad en miles de millones de GP a ');
  return `<section class="server-quote gold-calculator" data-server-quote data-quote-config="${encoded}">
    <div class="gold-calculator__title" id="${roat ? 'roat-pkz' : 'impact'}-order-message">
      <h2 id="server-quote-title" tabindex="-1">${title}</h2>
      <img src="/assets/server-picker/${config.server}.webp" alt="" width="120" height="80">
    </div>
    <fieldset data-quote-controls disabled aria-labelledby="server-quote-title">
      <label for="server-quote-amount">${label}</label>
      <div class="gold-entry">
        <input type="text" data-quote-amount id="server-quote-amount" inputmode="decimal" autocomplete="off" aria-describedby="quote-help quote-error" placeholder="${example}" spellcheck="false">
        <label for="server-quote-amount" class="gold-unit" aria-hidden="true">${unit} ${roat ? 'PKP' : 'GP'}</label>
      </div>
      <div class="gold-presets" role="group" aria-label="${say('Quick amounts', 'Cantidades rápidas')}">
        ${renderStackPresets(page)}
      </div>
      <p id="quote-help">${help}</p>
      <p id="order-notation" hidden role="status"></p>
      <p id="quote-error" data-quote-error role="alert"></p>
    </fieldset>
    <div class="gold-result" data-stack-result>
      <div class="gold-stack" aria-hidden="true">
        ${inventoryImage(item)}
        <span data-token-stack data-stack-size="${stack.size}">${stack.label}</span>
      </div>
      <div aria-live="polite" aria-atomic="true">
        <div data-quote-estimate>
          <span data-stack-amount>${say('Example', 'Ejemplo')} · ${example}${unit} ${roat ? 'PKP' : 'GP'}</span>
          ${exampleRate}
          <strong data-stack-price>${examplePrice} USD</strong>
        </div>
        <span data-token-total>${exact(example)} ${item.name}</span>
      </div>
    </div>
    <button type="button" data-better-tier hidden>${say('Choose a better rate', 'Elegir una tarifa mejor')}</button>
    <p class="gold-fee-note">${say('Estimate before fees.', 'Estimación antes de comisiones.')} <span data-quote-next hidden></span></p>
    <details class="request-preview" hidden>
      <summary>${say('Preview message', 'Ver mensaje')}</summary>
      <pre id="server-quote-message" data-quote-message></pre>
    </details>
    <div class="gold-quote-actions ${slug}-quote-actions">
      <button type="button" class="btn copy-btn btn--ghost" data-copy-target="server-quote-message" data-action="copy-server-quote" data-copy-success="${say('Copied!', '¡Copiado!')}" disabled>${say('Copy message', 'Copiar mensaje')}</button>
      <a class="btn btn--discord" data-quote-contact data-action="discord-profile" href="${DISCORD.profileUrl}" target="_blank" rel="noopener noreferrer">${say('Open Discord profile', 'Abrir perfil de Discord')}</a>
    </div>
    <p data-quote-fallback>${fallback}${DISCORD.username}${say(' on Discord.', ' por Discord.')}</p>
  </section>`;
}
