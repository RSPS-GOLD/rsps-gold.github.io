import { directory } from '../../src/data/server-directory.mjs';
import { pages } from '../../src/data/pages.mjs';
import { DISCORD, ORDER_LIMITS, SERVER_ORDER, SERVERS, formatPublishedRate, formatUsdAmount } from '../../src/data/site.mjs';
import { impactGearComparison, inventoryItem, renderContactQuote, renderOrderComparison, renderStackPresets, renderStackQuote, renderStackRates, renderTierRows } from './stack-quote.mjs';

const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function minimumOrder(server, es) {
  const { usd, fractionDigits } = server.publishedRate;
  const total = (server.tiers?.[0].usd ?? usd) * server.minimumUnits;
  const minimum = formatUsdAmount(total, { fractionDigits: server.tiers ? 2 : fractionDigits, compact: Number.isInteger(total), locale: es ? 'es' : 'en' });
  const quantity = server.minimumUnits + server.currency.units.short.slice(1);
  return { quantity, minimum };
}

export function minimumText(server, es) {
  if (!server.minimumUnits || !server.publishedRate) return '';
  const { quantity, minimum } = minimumOrder(server, es);
  const text = es ? `Mín. ${quantity} · desde $${minimum}` : `Min. ${quantity} · from $${minimum}`;
  return text + (es ? ' antes de comisiones' : ' before fees');
}

function renderTierCopy(html, server, language) {
  const { tiers, minimumUnits } = server;
  const unit = server.currency.units.short.slice(1);
  const usd = value => '$' + formatUsdAmount(value, { fractionDigits: 2, compact: Number.isInteger(value), locale: language });
  return html.replaceAll('{{min' + unit + '}}', minimumUnits + unit)
    .replaceAll('{{max' + unit + '}}', ORDER_LIMITS.maximum + unit)
    .replaceAll('{{orderDecimals}}', String(ORDER_LIMITS.decimals))
    .replaceAll('{{orderLimits}}', escape(JSON.stringify(ORDER_LIMITS)))
    .replaceAll('{{bestRate' + unit + '}}', tiers.at(-1).from + unit)
    .replaceAll('{{bestTotal}}', usd(tiers.at(-1).from * tiers.at(-1).usd))
    .replaceAll('{{firstRate}}', usd(tiers[0].usd))
    .replaceAll('{{minTotal}}', usd(minimumUnits * tiers[0].usd));
}

function serverRoute(id, language) {
  const routes = pages.filter(page => page.server === id && page.family.startsWith('commercial-'));
  return routes.find(page => page.language === language) || routes.find(page => page.language === 'en');
}

function minimumOrders(language) {
  const es = language === 'es';
  const rows = SERVER_ORDER.map(id => SERVERS[id]).filter(server => server.tiers).map(server => {
    const { quantity, minimum } = minimumOrder(server, es);
    const { pathname } = serverRoute(server.id, language);
    const anchor = server.id === 'spawnPk' ? 'spk-price-list' : 'rates';
    const label = server.id === 'roatPkz' ? server.canonicalName + ' (PKP)'
      : es ? 'Oro de ' + server.canonicalName : server.currency.canonicalName;
    return `<tr><th scope="row"><a href="${pathname}#${anchor}">${escape(label)}</a></th><td>${quantity}</td><td>$${minimum}</td></tr>`;
  });
  return `<table class="minimum-orders" id="minimum-orders" tabindex="-1">
    <caption>${es ? 'Pedidos mínimos en USD antes de comisiones' : 'Minimum orders in USD before fees'}</caption>
    <thead><tr><th scope="col">${es ? 'Servidor' : 'Server'}</th><th scope="col">${es ? 'Mínimo' : 'Minimum'}</th><th scope="col">Total</th></tr></thead>
    <tbody>${rows.join('')}</tbody>
  </table>`;
}

function sellerRoutes(language) {
  const es = language === 'es';
  const links = SERVER_ORDER.map(id => SERVERS[id]).filter(server => server.sellAnchor).map(server => {
    const { pathname } = serverRoute(server.id, language);
    const name = escape(server.canonicalName);
    const unit = server.currency.units.short;
    const currency = server.id === 'roatPkz' ? 'PKP' : 'GP';
    const label = es ? `Vender en ${name}` : `Sell ${name} ${currency === 'PKP' ? currency : 'gold'}`;
    return `<a href="${pathname}#${server.sellAnchor}">
      <img src="/assets/inventory/${inventoryItem(server, es).image}.png" width="32" height="32" alt="" loading="lazy">
      <strong>${label}</strong><span>${unit} ${currency}</span>
    </a>`;
  });
  return `<div class="seller-routes">
    <h3>${es ? 'Elige tu servidor' : 'Choose your server'}</h3>
    <p>${links.join('')}</p>
  </div>`;
}

function serverOptions(language, compact) {
  const es = language === 'es';
  return SERVER_ORDER.map(id => {
    const server = SERVERS[id];
    const dest = serverRoute(id, language);
    const name = es && id === 'other' ? 'Otros RSPS' : escape(server.canonicalName);
    const title = id === 'roatPkz' ? name + ' (PKP)' : name;
    const english = dest.language !== language;
    const label = english ? ' <small class="choice-language">en inglés</small>' : '';
    const price = formatPublishedRate(id, { locale: language }) || (es ? 'Consultar precio' : 'Ask for a quote');
    const asset = id === 'other'
      ? (es ? 'other-es.svg' : 'other.svg')
      : `${id}.webp`;
    const entry = directory[id];
    const scene = !compact && entry.scene;
    const logoSizes = scene
      ? ` srcset="/assets/server-picker/${asset} 120w, /assets/${scene.logo}" sizes="(min-width: 1050px) 134px, (min-width: 620px) 12vw, 19vw" loading="lazy" fetchpriority="low"`
      : '';
    const logo = `<img class="server-picker__logo" src="/assets/server-picker/${asset}" alt="" width="120" height="74" decoding="async"${logoSizes}>`;
    const link = `href="${dest.pathname}"${english ? ' hreflang="en"' : ''}`;
    if (compact) {
      const tone = server.publishedRate ? 'choice-price' : 'choice-quote';
      return `<a data-server-picker="${id}" data-action="choose-server" ${link}>${logo}
        <span class="server-picker__copy"><strong>${title}${label}</strong><span class="${tone}">${price}</span></span>
        <span class="choice-arrow" aria-hidden="true">›</span></a>`;
    }
    const order = scene && id !== 'spawnPk' && server.tiers && minimumOrder(server, es);
    const minimum = order ? (es ? `Mín. ${order.quantity} por $${order.minimum}` : `Min. ${order.quantity} for $${order.minimum}`) : '';
    const backdrop = scene
      ? `<img class="rate-scene" src="/assets/server-directory/${id}.webp" width="640" height="300" loading="lazy" decoding="async" fetchpriority="low" alt="">
         <img class="rate-players" src="/assets/server-directory/${id}-players.webp" width="${scene.width}" height="${scene.height}" loading="lazy" decoding="async" fetchpriority="low" alt="">`
      : '';
    const coin = scene
      ? `<img src="/assets/inventory/${inventoryItem(server, es).image}.png" width="32" height="32" alt="" loading="lazy">`
      : '';
    return `<article class="server-card rate-row"${scene ? ' data-rate-scene' : ''}><a ${link} data-action="choose-rate" data-event-label="${name}"
        data-directory-server="${id}">
      <span class="rate-art">${backdrop}${logo}</span>
      <h3>${escape(entry.title?.[language] ?? title)}${label}</h3>
      <p>${minimum ? minimum + '<br>' : ''}${escape(entry[language])}</p>
      <span class="rate-footer">
        ${coin}<span class="${server.publishedRate ? 'rate-amount' : 'rate-quote'}">${price}</span>
      </span>
      <span class="rate-arrow" aria-hidden="true"></span>
    </a></article>`;
  }).join('\n');
}

function sellingLinks() {
  const links = pages.filter(p => p.family.startsWith('commercial-') &&
    p.language === 'en' && SERVERS[p.server].sellAnchor).map(p => {
      const server = SERVERS[p.server];
      return `<a href="${p.pathname}#${server.sellAnchor}">${escape(server.canonicalName)}</a>`;
    });
  if (!links.length) return '';
  return `<p class="shell selling-links">Selling gold? We consider offers for ${new Intl.ListFormat('en').format(links)} when we need stock.</p>`;
}

// The profile totals cover multiple games. Only the SpawnPK page has a
// server-specific quote, kept in its own template with the original link.
function tradeReviews(page) {
  const es = page.language === 'es';
  const prefix = es ? '../' : '';
  const spk = page.server === 'spawnPk';
  const heading = spk ? 'spk-about-title' : 'reviews-title';
  const fallback = spk ? '#spk-reputation' : '#trade-reviews';
  const scope = spk
    ? (es ? 'Incluyen SpawnPK y otros juegos.' : 'Feedback covers SpawnPK and other games.')
    : (es ? 'Las reseñas incluyen varios juegos.' : 'Feedback covers several games.');
  return `<div class="shell trade-feedback">
    <div>
      <h2 id="${heading}">${es ? 'Reseñas de operaciones' : 'Trade reviews'}</h2>
      <p>${scope}</p>
    </div>
    <a href="${fallback}" data-reputation-link="eldorado" data-action="reviews-eldorado" rel="noopener noreferrer">
      <img src="${prefix}assets/eldorado-logo.png" width="1080" height="1080" alt="" loading="lazy" decoding="async">
      <span><strong data-reputation-text="eldorado-positive-label">Eldorado</strong><small data-reputation-text="eldorado-review-label">${es ? 'Ver reseñas' : 'Read reviews'}</small></span>
    </a>
    <a href="${fallback}" data-reputation-link="sythe" data-action="reviews-sythe" rel="noopener noreferrer">
      <img src="${prefix}assets/sythe-logo-160.webp" width="160" height="60" alt="" loading="lazy" decoding="async">
      <span><strong data-reputation-text="sythe-reply-label">Sythe</strong><small>${es ? 'Ver referencias' : 'View vouch thread'}</small></span>
    </a>
  </div>`;
}

// Sale requests have no purchase tier or minimum. Impact sellers quote B GP directly.
function sellerQuote(page) {
  const { currency, canonicalName } = SERVERS[page.server];
  const say = (en, es) => page.language === 'es' ? es : en;
  const unit = currency.units.short.slice(1);
  const slug = { impact: 'impact', roatPkz: 'roat-pkz', spawnPk: 'spawnpk' }[page.server];
  const { maximum, decimals } = ORDER_LIMITS;
  const label = { B: 'B GP', M: 'M PKP', T: 'T' }[unit];
  const impact = page.server === 'impact';
  const payout = {
    impact: say('Which crypto and network do you use? Who sends first?', '¿Qué criptomoneda y red usan? ¿Quién envía primero?'),
    roatPkz: say('How and when do you pay?', '¿Cómo y cuándo pagan?'),
    spawnPk: say('Which crypto and network do you use? When would you pay?', '¿En qué criptomoneda y red pagan? ¿Cuándo recibiría el pago?'),
  }[page.server];
  const message = say(
    `Hi, are you buying {amount} on ${canonicalName}? What’s your rate per 1${unit} and how much would I get after fees?`,
    `Hola, ¿compran {amount} en ${canonicalName}? ¿Cuánto pagan por 1${unit} y cuánto recibiría después de las comisiones?`
  ) + ' ' + payout;
  const config = { unit, label, message, limits: ORDER_LIMITS };
  if (page.server === 'roatPkz') {
    config.item = 'PKP';
    config.perUnit = 1e6;
  } else if (page.server === 'spawnPk') {
    config.item = say('Cash Bags of 100M', 'bolsas de 100M');
    config.perUnit = 1e12 / currency.cashBagValueCoins;
  }
  const help = say(`Max ${maximum}${unit} · Up to ${decimals} decimal places`,
    `Máx. ${maximum}${unit} · Hasta ${decimals} decimales`);
  const manual = impact
    ? say('Send your Impact amount in B GP on Discord. Confirm the cryptocurrency, network and payout after fees before trading.',
      'Envía tu cantidad de Impact en B GP por Discord. Confirma la criptomoneda, la red y el importe neto antes de entregar el oro.')
    : say(`Send your ${canonicalName} amount in ${label} on Discord. Ask for the rate and payout after fees.`,
      `Indica tu cantidad de ${canonicalName} en ${label} por Discord. Pregunta por la tarifa y el importe neto.`);
  const example = { impact: 25, roatPkz: 10, spawnPk: 6 }[page.server];
  const placeholder = ` placeholder="${say('e.g.', 'Ej.')} ${example}"`;
  const input = `<input data-sell-amount id="sell-amount" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" aria-describedby="sell-help sell-step sell-error"${placeholder}>`;
  const discordLabel = say('Open Discord profile', 'Abrir perfil de Discord');
  const step = {
    impact: say(`Got 35B from a Nex split and keeping 10B for gear? Enter ${example} to request an offer for ${example}B on Discord.`,
      `¿Te tocaron 35B del botín de Nex y quieres guardar 10B para equipo? Escribe ${example} para pedir una oferta por ${example}B en Discord.`),
    roatPkz: say(`Collected 14M PKP and keeping 4M for your next kit? Enter ${example} to ask for an offer on ${example}M PKP.`,
      `¿Cobraste 14M de PKP y quieres guardar 4M para tu próximo equipo? Escribe ${example} para pedir una oferta por ${example}M de PKP.`),
    spawnPk: say(`Got 80,000 Cash Bags and want to keep 20,000? Enter ${example} to ask for an offer on the remaining ${example}T.`,
      `¿Tienes 80.000 bolsas de 100M y quieres guardar 20.000? Escribe ${example} para pedir una oferta por los ${example}T restantes.`),
  }[page.server];
  const copyLabel = !impact
    ? say('Copy sell request', 'Copiar solicitud')
    : say('Copy request', 'Copiar mensaje');
  const handle = `<strong>${escape(DISCORD.username)}</strong>`;
  const friend = say(`DMs closed? Add ${handle} as a friend.`, `¿No puedes escribirnos? Añade a ${handle}.`);
  return `<div class="seller-quote" data-sell-config="${escape(JSON.stringify(config))}">
    <p class="rate-note" data-sell-manual>${escape(manual)}</p>
    <div class="seller-fields" hidden>
      <label for="sell-amount">${say('Amount to sell', 'Cantidad para vender')} <span class="sr-only">(${label})</span></label>
      <div class="seller-entry">${input}<span data-sell-unit aria-hidden="true">${label}</span></div>
      <p id="sell-help" class="rate-note">${help}</p>
      <p id="sell-error" role="alert"></p>
      <div class="gold-actions" data-sell-choice hidden>
        <button type="button" class="btn btn--ghost">${say('Decimal amount', 'Cantidad decimal')}</button>
        <button type="button" class="btn btn--ghost">${say('Whole amount', 'Cantidad entera')}</button>
      </div>
      <blockquote id="sell-message" aria-live="polite" hidden></blockquote>
      <p id="sell-step" class="rate-note">${step}</p>
    </div>
    <div class="gold-actions">
      <button class="btn btn--ghost copy-btn" type="button" data-copy-target="sell-message" data-action="copy-selling-message" data-event-label="sell-${slug}" hidden disabled>${copyLabel}</button>
      <a class="btn btn--discord" href="${escape(DISCORD.profileUrl)}" data-action="discord-sell-${slug}" data-event-label="sell-${slug}" target="_blank" rel="noopener noreferrer">${discordLabel}</a>
    </div>
    <p class="rate-note">${friend}</p>
  </div>`;
}

// Examples use the same units and price source as the editable estimate.
function quoteExample(server) {
  const examples = {
    alora: [1.5, '1.2B for gear + 300M for supplies'],
    orion: [2.2, '3B for an upgrade − 800M in your bank'],
    ferox: [0.75, '750M Ferox coins'],
    runex: ['500M', '“Can I get a quote for 500M RuneX GP including fees?”'],
    nearReality: ['250M', '1B for gear − 750M in your bank = 250M NRGP'],
  };
  if (server.id === 'other') return '<p class="quote-example">Server · currency · amount<br>Include the unit, e.g. 250M. We’ll check whether we can supply it.</p>';
  if (!examples[server.id]) return '';
  const [value, description] = examples[server.id];
  let price = '';
  let label = value + (server.id === 'nearReality' ? ' NRGP' : ' GP');
  if (server.publishedRate) {
    label = value + server.currency.units.short.slice(1);
    const total = server.publishedRate.usd * value;
    price = ` = ${label} · from $${formatUsdAmount(total, { fractionDigits: 2, compact: Number.isInteger(total) })} before fees, subject to the minimum order.`;
  }
  return `<div class="quote-example" data-example-panel>
      <p>${escape(description + price)}</p>
      <button type="button" data-quote-example="${value}" hidden>Use ${label}</button>
    </div>`;
}

function quote(page) {
  const server = SERVERS[page.server];
  const custom = server.capability === 'case-by-case';
  const es = page.language === 'es';
  const say = (en, spanish) => es ? spanish : en;
  const unit = server.currency.units?.short.slice(1);
  const config = {
    name: custom ? null : server.canonicalName,
    currency: server.currency.canonicalName,
    unit: unit || null,
    price: server.publishedRate?.usd ?? null,
    server: page.server,
    limits: ORDER_LIMITS,
  };
  const help = unit === 'M' ? say('25 or 25M = 25M PKP', '25 o 25M = 25M PKP')
    : unit ? say('2.5 or 2.5B = 2.5 billion', '2,5 o 2,5B = 2.500 millones')
    : 'Use K, M, B or T. For example, enter 2.5B for 2500M';
  const title = server.publishedRate ? say('Estimate your order', 'Calcula el precio') : 'Request a quote';
  const label = unit === 'M' ? say('Millions of PKP', 'Millones de PKP')
    : unit ? say('Amount in billions', 'Cantidad en miles de millones') : 'Amount and unit';
  const contact = escape(DISCORD.username);
  return `<section class="server-quote" data-server-quote data-quote-config="${escape(JSON.stringify(config))}">
    <h2 id="server-quote-title" tabindex="-1">${title}</h2>
    ${quoteExample(server)}
    <fieldset data-quote-controls disabled aria-labelledby="server-quote-title">
      ${custom ? `<label>Server<input type="text" data-quote-server autocomplete="off" placeholder="Name of your server" aria-describedby="quote-error" required></label>
      <label>Currency<input type="text" data-quote-currency autocomplete="off" placeholder="Currency name" aria-describedby="quote-error" required></label>` : ''}
      <label for="server-quote-amount">${label}</label>
      <div class="quote-input">
        <input type="text" data-quote-amount id="server-quote-amount" inputmode="${unit ? 'decimal' : 'text'}" autocomplete="off" required aria-describedby="quote-help quote-error" placeholder="${unit === 'M' ? '25' : unit ? say('2.5','2,5') : '25M'}">
        ${unit ? `<span aria-hidden="true">${unit === 'M' ? 'M PKP' : 'B'}</span>` : ''}
      </div>
      <p id="quote-help">${help}. ${say(`Max ${ORDER_LIMITS.maximum}${unit || ' per unit'}, up to ${ORDER_LIMITS.decimals} decimal places.`, `Máximo ${ORDER_LIMITS.maximum}${unit || ''}, hasta ${ORDER_LIMITS.decimals} decimales.`)}</p>
      <p id="order-notation" hidden role="status"></p>
      <p id="quote-error" data-quote-error role="alert"></p>
      <p data-quote-estimate aria-live="polite"></p>
      <details class="request-preview" hidden>
        <summary>${say('Preview message', 'Ver mensaje')}</summary>
        <pre id="server-quote-message" data-quote-message></pre>
      </details>
      <button type="button" class="copy-btn btn btn--ghost" data-copy-target="server-quote-message" data-action="copy-server-quote" data-copy-success="${say('Copied! Paste in Discord','Copia lista para Discord')}" disabled>${say('Copy message','Copiar mensaje')}</button>
    </fieldset>
    <p data-quote-fallback>${say('Send your server, currency and amount to ', 'Envía el servidor, la moneda y la cantidad a ')}${contact}.</p>
    <a class="btn btn--discord" data-quote-contact data-action="discord-profile" href="${escape(DISCORD.profileUrl)}" target="_blank" rel="noopener noreferrer">${say('Message ', 'Contactar con ')}${contact}${say(' on Discord', ' en Discord')}</a>
    <p class="quote-note">${say('Ask about stock, the minimum order and the total with fees on Discord.', 'Pregunta en Discord por las existencias, el pedido mínimo y el total con comisiones.')}</p>
  </section>`;
}

function insert(html, marker, content, page) {
  if (html.split(marker).length !== 2) throw new Error(`${page.output} must contain one ${marker}`);
  return html.replace(marker, () => content);
}

function guideContact(page) {
  const server = page.server && SERVERS[page.server];
  const rates = server
    ? pages.find(p => p.server === page.server && p.family.startsWith('commercial-') && p.language === 'en').pathname
    : '/#gold-rates';
  const name = server ? server.canonicalName + ' gold' : 'RSPS gold';
  const roat = page.server === 'roatPkz';
  const showSale = page.family === 'guide-hub' || page.source.endsWith('-money-making-guide.html');
  const surplus = server?.sellAnchor && showSale
    ? `<p>${{
        impact: 'GP to spare?',
        roatPkz: 'More PKP than you need for your next kit?',
        spawnPk: 'Have spare Cash Bags after selling your loot?',
      }[page.server]} <a data-action="guide-sell" href="${rates}#${server.sellAnchor}">${roat ? 'Get an offer for your PKP' : `Sell ${escape(name)} for crypto`}</a></p>`
    : '';
  const handle = escape(DISCORD.username);
  const header = `<a class="btn btn--gold header__cta" href="${rates}" data-action="guide-header-gold-prices">${roat ? 'PKP prices' : 'Gold prices'}</a>`;
  const request = roat
    ? `Message ${handle} on Discord with the number of PK Points (PKP) you need. We’ll confirm stock and the total including fees.`
    : `Message ${handle} on Discord with ${server ? 'the amount you need' : 'your server and amount'} to check stock and get a quote.`;
  const aside = `<aside class="guide-contact shell" aria-labelledby="guide-contact-title">
    <div><h2 id="guide-contact-title">Need ${escape(name)}?</h2>
    <p>${request}</p>${surplus}</div>
    <div class="guide-contact__actions">
      <a class="btn btn--discord" data-action="guide-discord" href="${escape(DISCORD.profileUrl)}" target="_blank" rel="noopener noreferrer">Ask on Discord</a>
      <a class="btn btn--ghost" data-action="guide-view-rates" href="${rates}">${roat ? 'Check PKP prices' : 'View rates'}</a>
    </div>
  </aside>`;
  return { header, aside };
}

function renderGuideReading(html, page) {
  // Render the mobile header in its final position before the deferred script runs.
  const toc = html.match(/<aside class="guide-toc\b[^"]*"[^>]*>\s*<p class="kicker" id="([\w-]+)">/);
  const trail = html.match(/<nav class="breadcrumbs shell guide-context__inner"[^>]*>[\s\S]*?(?=<\/nav>)/);
  if (!toc || !trail) throw new Error('Missing guide breadcrumbs or contents heading in ' + page.output);
  const jump = `<a class="guide-jump" href="#${toc[1]}">Contents</a>`;
  html = insert(html, trail[0], trail[0] + jump, page);
  html = insert(html, toc[0], toc[0].replace(/>$/, ' tabindex="-1">'), page);
  return html.replace('</body>', '<script src="guide-reading.js" defer></script>\n</body>');
}

export function renderStorefront(html, page) {
  const prefix = page.language === 'es' ? '../' : '';
  if (page.family.startsWith('guide-')) {
    const { header, aside } = guideContact(page);
    const server = SERVERS[page.server];
    if (server?.tiers) {
      const unit = server.currency.units.short.slice(1).toLowerCase();
      const attributes = `data-minimum-${unit}="${server.minimumUnits}" data-order-limits="${escape(JSON.stringify(ORDER_LIMITS))}"`;
      html = html.replace(/id="(?:rank-calculator-commerce|impact-profit-calculator|rank-finder|pet-calculator)"/g,
        id => `${id} ${attributes}`);
    }
    html = html.replace(/<a [^>]*data-action="guide-header-gold-prices"[^>]*>[^<]*<\/a>/, () => header);
    html = insert(html, '</main>', aside + '\n</main>', page);
    return page.family === 'guide-article' ? renderGuideReading(html, page) : html;
  }
  if (page.family === 'home') {
    html = insert(html, '<!-- server-picker -->', serverOptions(page.language, true), page);
    html = insert(html, '<!-- seller-routes -->', sellerRoutes(page.language), page);
    html = insert(html, '<!-- minimum-orders -->', minimumOrders(page.language), page);
    return insert(html, '<!-- rate-list -->', serverOptions(page.language, false), page);
  }
  if (!page.family.startsWith('commercial-')) return html;
  const server = SERVERS[page.server];
  if (server.tiers) {
    html = renderTierCopy(html, server, page.language);
    if (page.server === 'impact') {
      html = insert(html, '{{impactGearComparison}}', impactGearComparison(page.language), page);
    }
    html = insert(html, '<!-- minimum-order -->', minimumText(server, page.language === 'es'), page);
    html = insert(html, '<!-- seller-quote -->', sellerQuote(page), page);
    html = insert(html, '<!-- trade-reviews -->', tradeReviews(page), page);
  }
  const scripts = ['order-amount.js'];
  if (page.server === 'spawnPk') {
    scripts.push('spawnpk-gold.js');
    html = insert(html, '<!-- spawnpk-prices -->', renderTierRows(page), page);
    html = insert(html, '<!-- spawnpk-presets -->', renderStackPresets(page), page);
  } else if (page.server === 'impact' || page.server === 'roatPkz') {
    html = insert(html, '<!-- contact-quote -->', renderContactQuote(page), page);
    html = insert(html, '<!-- order-comparison -->', renderOrderComparison(page), page);
    html = insert(html, '<!-- server-rates -->', renderStackRates(page), page);
    html = insert(html, '<!-- server-quote -->', renderStackQuote(page), page);
    scripts.push('stack-quote.js');
  } else {
    html = insert(html, '<!-- selling-links -->', sellingLinks(), page);
    html = insert(html, '<!-- server-quote -->', quote(page), page);
    scripts.push('server-quote.js');
  }
  if (server.tiers) scripts.push('seller-quote.js');
  const tags = scripts.map(name => `<script src="${prefix}${name}" defer></script>`).join('\n');
  return html.replace('</body>', tags + '\n</body>');
}
