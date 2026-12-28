// Shared by the storefront calculators. Keep the order in integer steps so
// price tiers, half-cent rounding and item counts use the exact same amount.
function matchOrderAmount(raw) {
  if (raw.length > 32) return null;
  return /^(\d*)(?:[.,](\d+))?(?:\s*([KMBT]))?$/i.exec(raw);
}

function parseOrderAmount(raw, unit, limits) {
  const match = matchOrderAmount(raw);
  if (!match) return null;
  const [, whole, fraction = '', suffix = ''] = match;
  const currency = suffix.toUpperCase() || unit;
  if ((!whole && !fraction) || !currency || (unit && currency !== unit)) return null;
  if (fraction.length > limits.decimals) return null;
  const scale = 10 ** limits.decimals;
  const steps = Number(whole + fraction.padEnd(limits.decimals, '0'));
  if (!Number.isSafeInteger(steps) || steps > limits.maximum * scale) return null;
  return { steps, scale, number: String(steps / scale), unit: currency };
}

// Only report limits for an amount in the right unit. A wrong suffix or
// thousands separator needs different guidance.
function orderLimitError(raw, unit, limits, es) {
  const match = matchOrderAmount(raw);
  if (!match || (match[3] && match[3].toUpperCase() !== unit)) return '';
  if (match[2]?.length > limits.decimals) return es
    ? `Usa hasta ${limits.decimals} decimales.`
    : `Use up to ${limits.decimals} decimal places.`;
  const whole = Number(match[1]);
  if (whole > limits.maximum || (whole === limits.maximum && Number(match[2]) > 0)) return es
    ? `La cantidad máxima es ${limits.maximum}${unit}.`
    : `The maximum is ${limits.maximum}${unit}.`;
  return '';
}

// Both keyboards are supported. Show the exact count when a decimal could
// reasonably be mistaken for a thousands separator. Never change the order.
function showOrderNotation(input, parsed) {
  const note = document.getElementById('order-notation');
  if (!note) return;
  const raw = input.value.trim();
  const es = document.documentElement.lang === 'es';
  let text = '';
  if (parsed && /^[1-9]\d{0,2}[.,]\d{3}(?:\s*[KMBT])?$/i.test(raw)) {
    const { steps, scale, number, unit } = parsed;
    const count = steps * ({ K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[unit] / scale);
    const shown = (es ? number.replace('.', ',') : number) + unit;
    const full = count.toLocaleString(es ? 'es-ES' : 'en-US', { useGrouping: 'always' });
    text = es ? `Interpretamos ${shown} como ${full}. Escribe los miles sin separador.`
      : `Read as ${shown} = ${full}. Enter thousands without separators.`;
  } else if (/^\d{1,3}(?:[., ]\d{3}){2,}\s*[KMBT]?$/i.test(raw)) {
    text = es ? 'Escribe 1500 en vez de 1.500. Usa la coma solo para decimales.'
      : 'Enter 1500 for one thousand five hundred. Use a decimal point only for fractions.';
  }
  note.hidden = !text;
  note.textContent = text;
}
