const deepFreeze = (value) => {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
};

export const SITE_ORIGIN = "https://rsps-gold.com";
export const SITE_NAME = "RSPS Gold Hub";
export const ACCEPTS_OTHER_SERVERS = true;
export const ORDER_LIMITS = Object.freeze({ maximum: 2147, decimals: 3 });

// Plausible now issues a site-specific script URL after a site is registered.
// Keep the integration dormant until that URL is supplied; an invented URL
// would look installed while silently collecting no measurements.
export const ANALYTICS = deepFreeze({
  domain: new URL(SITE_ORIGIN).hostname,
  scriptUrl: "",
});

export const UI_COPY = deepFreeze({
  en: { skipToContent: "Skip to content" },
  es: { skipToContent: "Saltar al contenido" },
});

export const REPUTATION = deepFreeze({
  eldorado: {
    profileUrl: "https://www.eldorado.gg/users/A6D9_Shop/reviews",
    positivePercent: "99.7%",
    reviewCount: "900+",
  },
  sythe: {
    // Replies in the public thread, not a count of unique customers.
    profileUrl: "https://www.sythe.org/threads/a6d9-vouches/",
    replyCount: "427+",
  },
});

export function formatReputationText(language = "en", reputation = REPUTATION) {
  const es = language === "es";
  const { positivePercent, reviewCount } = reputation.eldorado;
  const percent = es ? positivePercent.replace('.', ',').replace('%', '\u00a0%') : positivePercent;
  const { replyCount } = reputation.sythe;
  return {
    "eldorado-positive-label": percent + (es ? " positivas" : " positive"),
    "eldorado-review-label": reviewCount + (es ? " reseñas en Eldorado" : " Eldorado reviews"),
    "sythe-reply-label": replyCount + (es ? " respuestas en Sythe" : " Sythe replies"),
    "eldorado-positive-stat": percent,
    "eldorado-review-stat": reviewCount,
    "sythe-reply-stat": replyCount,
    "eldorado-all-reviews-link": es ? "Leer reseñas en Eldorado" : "Read Eldorado reviews",
    "sythe-thread-link": es ? "Ver referencias en Sythe" : "View Sythe vouch thread",
  };
}

export function formatPaymentProcessorQuestion(origin = SITE_ORIGIN) {
  return `Does ${new URL(origin).hostname} process payments?`;
}

const CURRENT_DISCORD_USERNAME = "a6d9";
const CURRENT_DISCORD_USER_ID = "640265737050652672";

export const DISCORD = deepFreeze({
  username: CURRENT_DISCORD_USERNAME,
  userId: CURRENT_DISCORD_USER_ID,
  profileUrl: `https://discord.com/users/${CURRENT_DISCORD_USER_ID}`,
  templateUsernames: ["a6d9"],
  templateUserIds: ["640265737050652672"],
});

export const SERVER_ORDER = deepFreeze([
  "impact",
  "roatPkz",
  "spawnPk",
  "alora",
  "runex",
  "orion",
  "ferox",
  "nearReality",
  "other",
]);

// Each threshold is inclusive. Its price applies to the entire order.
const impactTiers = [
  { from: 5, usd: 2 },
  { from: 15, usd: 1.35 },
  { from: 50, usd: 1.20 },
  { from: 100, usd: 1 },
];
const roatTiers = [
  { from: 5, usd: 3.50 },
  { from: 50, usd: 3 },
];
const spawnTiers = [
  { from: 5, usd: 9 },
  { from: 20, usd: 8 },
  { from: 50, usd: 7.50 },
  { from: 100, usd: 7 },
];

// Derive the advertised rate and minimum from the same data as the calculator.
function volumePricing(tiers) {
  const usd = tiers.at(-1).usd;
  return {
    tiers,
    minimumUnits: tiers[0].from,
    publishedRate: { qualifier: "from", usd, fractionDigits: Number.isInteger(usd) ? 0 : 2 },
  };
}

export const SERVERS = deepFreeze({
  impact: {
    id: "impact",
    sellAnchor: "sell",
    ...volumePricing(impactTiers),
    canonicalName: "Impact",
    aliases: ["Impact RSPS"],
    capability: "listed",
    currency: {
      canonicalName: "Impact gold",
      platinumTokenValueCoins: 1000,
      aliases: ["gold"],
      units: { short: "1B", long: "Bill" },
      templateUnits: { short: "1B", long: "Bill" },
    },
  },
  roatPkz: {
    id: "roatPkz",
    sellAnchor: "sell",
    ...volumePricing(roatTiers),
    canonicalName: "Roat PKZ",
    aliases: ["RoatPKZ", "Roat Pkz"],
    capability: "listed",
    currency: {
      canonicalName: "PKP",
      aliases: ["PK Points", "Roat PKZ gold"],
      units: { short: "1M", long: "Mill" },
      templateUnits: { short: "1M", long: "Mill" },
    },
  },
  spawnPk: {
    id: "spawnPk",
    sellAnchor: "spk-sell",
    ...volumePricing(spawnTiers),
    canonicalName: "SpawnPK",
    aliases: ["Spawn PK", "Spawn Server"],
    capability: "listed",
    currency: {
      canonicalName: "SpawnPK gold",
      aliases: ["coins", "Cash Bags"],
      units: { short: "1T", long: "Trill" },
      templateUnits: { short: "1T", long: "Trill" },
      cashBagValueCoins: 100_000_000,
    },
  },
  alora: {
    id: "alora",
    canonicalName: "Alora",
    aliases: [],
    capability: "listed",
    currency: {
      canonicalName: "Alora gold",
      aliases: ["gold"],
      units: { short: "1B", long: "Bill" },
      templateUnits: { short: "1B", long: "Bill" },
    },
    publishedRate: { qualifier: "from", usd: 35, fractionDigits: 0 },
  },
  runex: {
    id: "runex",
    canonicalName: "RuneX",
    aliases: ["Runex"],
    capability: "listed",
    currency: {
      canonicalName: "RuneX gold",
      aliases: ["gold"],
      units: null,
    },
    publishedRate: null,
  },
  orion: {
    id: "orion",
    canonicalName: "Orion",
    aliases: ["Orion RSPS"],
    capability: "listed",
    currency: {
      canonicalName: "Orion gold",
      aliases: ["gold"],
      units: { short: "1B", long: "Bill" },
      templateUnits: { short: "1B", long: "Bill" },
    },
    publishedRate: { qualifier: "from", usd: 25, fractionDigits: 0 },
  },
  ferox: {
    id: "ferox",
    canonicalName: "Ferox",
    aliases: ["Ferox PS"],
    capability: "listed",
    currency: {
      canonicalName: "Ferox gold",
      aliases: ["gold"],
      units: { short: "1B", long: "Bill" },
      templateUnits: { short: "1B", long: "Bill" },
    },
    publishedRate: { qualifier: "from", usd: 20, fractionDigits: 0 },
  },
  nearReality: {
    id: "nearReality",
    canonicalName: "Near-Reality",
    aliases: ["Near Reality"],
    capability: "listed",
    currency: {
      canonicalName: "NRGP",
      aliases: ["Near-Reality gold", "Near-Reality coins"],
      units: null,
    },
    publishedRate: null,
  },
  other: {
    id: "other",
    canonicalName: "Other RSPS",
    aliases: ["Other RSPS servers", "Otros RSPS", "unlisted server"],
    capability: "case-by-case",
    currency: {
      canonicalName: null,
      aliases: [],
      units: null,
    },
    publishedRate: null,
  },
});

export function validatePublishedRates(servers = SERVERS) {
  for (const [key, server] of Object.entries(servers)) {
    const rate = server.publishedRate;
    const { tiers } = server;
    if (tiers !== undefined || ["impact", "roatPkz", "spawnPk"].includes(key)) {
      if (!Array.isArray(tiers) || !tiers.length || tiers[0]?.from !== server.minimumUnits ||
          tiers.at(-1)?.usd !== rate?.usd || tiers.some((tier, i) =>
            !Number.isSafeInteger(tier?.from) || tier.from <= 0 || tier.from > ORDER_LIMITS.maximum ||
            !Number.isFinite(tier.usd) || tier.usd <= 0 || Number(tier.usd.toFixed(2)) !== tier.usd ||
            (i > 0 && (tier.from <= tiers[i - 1].from || tier.usd >= tiers[i - 1].usd)))) {
        throw new Error(`Invalid price tiers for ${key}: check minimum, thresholds, cent precision and published rate.`);
      }
    }
    if (rate === null) continue;
    if (!rate || !Number.isFinite(rate.usd) || rate.usd <= 0 ||
        !Number.isInteger(rate.fractionDigits) || rate.fractionDigits < 0 ||
        rate.fractionDigits > 6 || Number(rate.usd.toFixed(rate.fractionDigits)) !== rate.usd ||
        !server.currency?.units?.short) {
      throw new Error(`Invalid published rate for ${key}: use a positive finite USD value with precision matching fractionDigits and a currency unit, or null.`);
    }
  }
}

validatePublishedRates();

export const PAYMENT_POLICY = deepFreeze({
  fragments: {
    en: {
      homepage: {
        eyebrow: "Before you pay",
        heading: "RSPS gold payment methods",
        intro:
          "Confirm stock, delivery and the total including fees on Discord before placing an order or sending funds.",
        marketplaceHeading: "Cards and digital wallets",
        marketplaceSummary:
          "Eldorado.gg processes card and wallet payments for eligible orders. You may see Visa, Mastercard or Apple Pay.",
        marketplaceAvailability: "Payment options vary by location and are shown during checkout.",
        directHeading: "Direct crypto payments",
        directSummary:
          "For eligible trades, ask about Bitcoin (BTC), Ethereum (ETH), Litecoin (LTC) or Tether (USDT).",
        cryptoSafety: "Confirm the currency, network and wallet address with us before sending funds.",
        goldHeading: "OSRS and RS3 gold exchange",
        runescapeGoldAvailability:
          "Some orders can be completed using OSRS or RS3 gold. Eligibility and the exchange rate depend on the server, amount, stock and current market conditions.",
      },
      faq: {
        marketplaceQuestion: "Can I pay with Apple Pay, Visa or Mastercard?",
        marketplaceAnswer:
          "These options may appear at Eldorado.gg checkout. Check the methods available for your location and the final total before paying.",
        directQuestion: "Can I pay with cryptocurrency or RuneScape gold?",
        directAnswer:
          "For some orders, yes. Ask which cryptocurrencies we can accept or how much OSRS or RS3 gold you would need for the exchange.",
        processorQuestion: formatPaymentProcessorQuestion(),
        processorAnswer:
          "No. We agree on the order through Discord. You then pay through Eldorado.gg or use the direct payment method we agreed on.",
        confirmationQuestion: "What should I confirm before payment?",
        confirmationAnswer:
          "Verify the Discord user ID. Confirm the server, currency, amount, stock, unit price, total with fees, payment method and delivery plan. Stop if any details differ.",
      },
      commercialFaq: {
        featuredQuestions: {
          impact: "Which payment methods do you accept?",
          roatPkz: "Which payment methods can I use for Roat PKZ gold?",
          spawnPk: "How can I pay for SpawnPK gold?",
        },
        genericQuestion: "Which payment methods may be available?",
        directOrderAnswer:
          "Depending on your order, you can pay through Eldorado.gg, use crypto or trade OSRS or RS3 gold. We’ll confirm your options and the total including fees on Discord before you pay.",
        spawnPkAnswer:
          "Depending on your order, you can pay by card through Eldorado, use crypto or trade OSRS or RS3 gold. Ask which options are available for your amount and what the total will be after fees.",
        namedOrderAnswerTemplate:
          "Payment options are confirmed after the {serverName} order details are agreed. They may include Eldorado.gg checkout, supported cryptocurrency or an eligible OSRS or RS3 gold exchange, depending on the order and checkout availability.",
        unlistedAnswer:
          "Payment is agreed after the unlisted-server order details are confirmed. Options may include Eldorado.gg checkout, supported cryptocurrency or an eligible OSRS or RS3 gold exchange, depending on the order and checkout availability.",
      },
    },
    es: {
      homepage: {
        eyebrow: "Antes de pagar",
        heading: "Métodos de pago para comprar oro RSPS",
        intro:
          "Confirma por Discord las existencias, la entrega y el total con comisiones antes de hacer un pedido o enviar dinero.",
        marketplaceHeading: "Tarjetas y billeteras digitales",
        marketplaceSummary:
          "Eldorado.gg procesa los pagos con tarjeta o billetera digital en los pedidos que lo permiten. Las opciones pueden incluir Visa, Mastercard y Apple Pay.",
        marketplaceAvailability: "Los métodos disponibles dependen de tu ubicación y se muestran al pagar.",
        directHeading: "Pago directo con criptomonedas",
        directSummary:
          "Según el pedido, puedes pagar con Bitcoin (BTC), Ethereum (ETH), Litecoin (LTC) o Tether (USDT).",
        cryptoSafety:
          "Confirma la criptomoneda, la red y la dirección de la billetera antes de enviar fondos.",
        goldHeading: "Intercambio de oro de OSRS o RS3",
        runescapeGoldAvailability:
          "Algunas operaciones pueden completarse con oro de OSRS o RS3. La disponibilidad y la tasa de intercambio dependen del servidor, la cantidad, la tarifa actual, las existencias y el tipo de operación.",
      },
      faq: {
        websitePurchaseQuestion: "¿Puedo comprar directamente en el sitio web?",
        websitePurchaseAnswer:
          "No. Acordamos el pedido por Discord. Después puedes pagar en Eldorado.gg o usar el método de pago directo que hayamos acordado.",
        deliveryQuestion: "¿Cómo se entrega el oro?",
        deliveryAnswer:
          "Depende del servidor. Antes de pagar, acordamos por Discord cómo y cuándo recibirás el oro.",
        availabilityQuestion: "¿Hay disponibilidad en todo momento?",
        availabilityAnswer:
          "No. Las existencias varían según el servidor y la cantidad. Te confirmamos por Discord cuánto oro hay disponible antes de que pagues.",
      },
      commercialFaq: null,
    },
  },
});

export const site = deepFreeze({
  origin: SITE_ORIGIN,
  name: SITE_NAME,
  analytics: ANALYTICS,
  ui: UI_COPY,
  reputation: REPUTATION,
  discord: DISCORD,
  supportedServerOrder: SERVER_ORDER,
  acceptsOtherServers: ACCEPTS_OTHER_SERVERS,
  servers: SERVERS,
  paymentPolicy: PAYMENT_POLICY,
});

export function getServer(serverId) {
  const server = SERVERS[serverId];
  if (!server) throw new RangeError(`Unknown server id: ${serverId}`);
  return server;
}

export function formatUsdAmount(value, { fractionDigits = 0, compact = false, locale = "en" } = {}) {
  if (!Number.isFinite(value) || value < 0) {
    throw new TypeError("USD value must be a finite non-negative number");
  }
  if (!Number.isInteger(fractionDigits) || fractionDigits < 0 || fractionDigits > 6) {
    throw new RangeError("fractionDigits must be an integer from 0 through 6");
  }
  const fixed = value.toFixed(fractionDigits);
  const amount = compact && fixed.includes(".") ? fixed.replace(/\.?0+$/, "") : fixed;
  return locale === "es" ? amount.replace(".", ",") : amount;
}

export function formatPublishedRate(
  serverId,
  {
    locale = "en",
    unitStyle = "short",
    includeQualifier = true,
    qualifierCase = "title",
    compactAmount = false,
  } = {},
) {
  if (locale !== "en" && locale !== "es") throw new RangeError(`Unsupported locale: ${locale}`);
  if (unitStyle !== "short" && unitStyle !== "long") {
    throw new RangeError(`Unsupported unit style: ${unitStyle}`);
  }
  if (qualifierCase !== "title" && qualifierCase !== "lower") {
    throw new RangeError(`Unsupported qualifier case: ${qualifierCase}`);
  }

  const server = getServer(serverId);
  const rate = server.publishedRate;
  if (!rate) return null;
  const unit = server.currency.units?.[unitStyle] ?? server.currency.units?.short;
  if (!unit) throw new Error(`${serverId} has a published rate without a published unit`);

  const amount = `$${formatUsdAmount(rate.usd, {
    fractionDigits: rate.fractionDigits,
    compact: compactAmount,
    locale,
  })}`;
  const connector = locale === "es" ? "por" : "per";
  if (server.tiers && includeQualifier) {
    const threshold = server.tiers.at(-1).from + server.currency.units.short.slice(1);
    return `${amount} ${connector} ${unit} (${threshold}+)`;
  }
  if (!includeQualifier) return `${amount} ${connector} ${unit}`;

  const qualifier = locale === "es" ? "desde" : rate.qualifier;
  const displayedQualifier = qualifierCase === "title"
    ? qualifier[0].toUpperCase() + qualifier.slice(1)
    : qualifier;
  return `${displayedQualifier} ${amount} ${connector} ${unit}`;
}

export function formatCommercialPaymentFaqAnswer(serverId) {
  const server = getServer(serverId);
  const fragments = PAYMENT_POLICY.fragments.en.commercialFaq;
  if (serverId === "impact" || serverId === "roatPkz") return fragments.directOrderAnswer;
  if (serverId === "spawnPk") return fragments.spawnPkAnswer;
  if (serverId === "other") return fragments.unlistedAnswer;
  return fragments.namedOrderAnswerTemplate.replace("{serverName}", server.canonicalName);
}

export function formatCommercialPaymentFaqQuestion(serverId) {
  getServer(serverId);
  const fragments = PAYMENT_POLICY.fragments.en.commercialFaq;
  return fragments.featuredQuestions[serverId] ?? fragments.genericQuestion;
}

function formatServerList(names, locale) {
  if (names.length < 2) return names[0] || "";
  const connector = locale === "es" ? " y " : " and ";
  return `${names.slice(0, -1).join(", ")}${connector}${names.at(-1)}`;
}

export function formatSupportedServersFaqAnswer(
  locale = "en",
  {
    serverOrder = SERVER_ORDER,
    servers = SERVERS,
    acceptsOtherServers = ACCEPTS_OTHER_SERVERS,
  } = {},
) {
  if (locale !== "en" && locale !== "es") {
    throw new RangeError(`Unsupported locale: ${locale}`);
  }
  const names = serverOrder
    .filter((serverId) => serverId !== "other")
    .map((serverId) => {
      const server = servers[serverId];
      if (!server) throw new RangeError(`Unknown server id: ${serverId}`);
      return server.canonicalName;
    });
  const list = formatServerList(names, locale);
  if (locale === "es") {
    const other = acceptsOtherServers
      ? " Para otros servidores, consulta las existencias y los métodos de entrega."
      : "";
    return `Tenemos páginas para ${list}.${other}`;
  }
  const other = acceptsOtherServers
    ? " For other servers, ask us to check stock and transfer options."
    : "";
  return `We have pages for ${list}.${other}`;
}
