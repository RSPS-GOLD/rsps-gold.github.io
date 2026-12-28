(() => {
  const panel = document.querySelector('.seller-quote');
  if (!panel) return;
  const { unit, label, perUnit, item, message, limits } = JSON.parse(panel.dataset.sellConfig);
  const es = document.documentElement.lang === 'es';
  const say = (en, spanish) => es ? spanish : en;
  const count = new Intl.NumberFormat(es ? 'es-ES' : 'en-US', { useGrouping: 'always' });
  const input = panel.querySelector('[data-sell-amount]');
  const suffix = panel.querySelector('[data-sell-unit]');
  const error = panel.querySelector('#sell-error');
  const choices = panel.querySelector('[data-sell-choice]');
  const preview = panel.querySelector('#sell-message');
  const step = panel.querySelector('#sell-step');
  const prompt = step.textContent;
  const copy = panel.querySelector('.copy-btn');
  const local = value => es ? value.replace('.', ',') : value;

  function describe({ steps, scale, number }) {
    const amount = local(number) + label;
    if (!item) return amount;
    const full = count.format(steps * (perUnit / scale)) + ' ' + item;
    return amount + ' (' + full + ')';
  }

  function update(confirmed = false) {
    panel.classList.remove('request-copied');
    step.textContent = prompt;
    step.hidden = false;
    preview.hidden = copy.hidden = copy.disabled = choices.hidden = true;
    preview.textContent = error.textContent = '';
    input.removeAttribute('aria-invalid');
    const raw = input.value.trim();
    if (suffix) suffix.textContent = raw.toUpperCase().endsWith(unit) ? label.slice(unit.length).trim() : label;
    if (!raw) return;
    step.hidden = true;
    const parsed = parseOrderAmount(raw, unit, limits);
    if (!parsed?.steps) {
      input.setAttribute('aria-invalid', 'true');
      error.textContent = orderLimitError(raw, unit, limits, es) || say(`Enter a positive amount in ${label} without thousands separators.`,
        `Escribe una cantidad positiva en ${label} sin separadores de miles.`);
      return;
    }

    // A seller could mean 1.234B or 1234B. Never put a guess on the clipboard.
    if (!confirmed && /^[1-9]\d{0,2}[.,]\d{3}(?:\s*[MBT])?$/i.test(raw)) {
      const whole = parseOrderAmount(raw.replace(/[.,]/, ''), unit, limits);
      error.textContent = whole
        ? say('Which amount do you want to sell?', '¿Qué cantidad quieres vender?')
        : say(`The maximum is ${limits.maximum}${unit}. Did you mean ${parsed.number}${unit}?`,
          `El máximo es ${limits.maximum}${unit}. ¿Querías decir ${local(parsed.number)}${unit}?`);
      [parsed, whole].forEach((value, i) => {
        const button = choices.children[i];
        button.hidden = !value;
        if (!value) return;
        button.dataset.value = local(value.number);
        button.textContent = local(value.number) + unit;
        button.setAttribute('aria-label', describe(value));
      });
      choices.hidden = false;
      return;
    }
    preview.textContent = message.replace('{amount}', describe(parsed));
    step.textContent = say('Copy this request and paste it into Discord. Nothing is sent automatically.',
      'Copia el mensaje y pégalo en Discord. No se envía nada automáticamente.');
    step.hidden = false;
    preview.hidden = copy.hidden = copy.disabled = false;
  }

  for (const button of choices.children) {
    button.addEventListener('click', () => {
      input.value = button.dataset.value;
      update(true);
      input.focus();
    });
  }
  input.addEventListener('input', () => update());
  window.addEventListener('pageshow', event => { if (event.persisted) update(); });
  update();
  panel.querySelector('.seller-fields').hidden = false;
  panel.querySelector('[data-sell-manual]').hidden = true;
})();
