(function () {
  "use strict";

  var root = document.querySelector("[data-starter-checklist]");
  if (!root) return;

  var items = Array.from(root.querySelectorAll("[data-checklist-item]"));
  var count = root.querySelector("[data-checklist-count]");
  var bar = root.querySelector("[data-checklist-bar]");
  var reset = root.querySelector("[data-checklist-reset]");
  var status = root.querySelector("[data-checklist-status]");
  var storageKey = "rspsGoldHub.spawnpkStarterChecklist.v1";

  function readSaved() {
    try {
      var value = window.localStorage.getItem(storageKey);
      return value ? JSON.parse(value) : {};
    } catch (error) {
      return {};
    }
  }

  function writeSaved(value) {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  }

  function currentState() {
    return items.reduce(function (state, item) {
      state[item.getAttribute("data-checklist-item")] = item.checked;
      return state;
    }, {});
  }

  function render(announce) {
    var completed = items.filter(function (item) {
      return item.checked;
    }).length;
    var total = items.length;
    var percent = total ? Math.round((completed / total) * 100) : 0;

    if (count) count.textContent = completed + " of " + total + " complete";
    if (bar) bar.style.width = percent + "%";

    if (announce && status) {
      status.textContent =
        completed === total
          ? "Checklist complete. You are ready to choose a repeatable route."
          : "Progress saved: " + completed + " of " + total + " actions complete.";
    }
  }

  var saved = readSaved();
  items.forEach(function (item) {
    var key = item.getAttribute("data-checklist-item");
    item.checked = saved[key] === true;
    item.addEventListener("change", function () {
      var persisted = writeSaved(currentState());
      render(true);
      if (!persisted && status) {
        status.textContent = "Progress updated for this visit. Browser storage is unavailable.";
      }
    });
  });

  if (reset) {
    reset.addEventListener("click", function () {
      items.forEach(function (item) {
        item.checked = false;
      });
      writeSaved(currentState());
      render(false);
      if (status) status.textContent = "Checklist reset.";
      items[0]?.focus();
    });
  }

  render(false);
})();

(function () {
  "use strict";

  const form = document.getElementById("pet-calculator");
  if (!form) return;

  const field = name => form.querySelector("#pet-" + name);
  const choice = field("choice");
  const price = field("price");
  const bank = field("bank");
  const fuse = field("fuse");
  const missing = field("missing");
  const owned = field("owned");
  const result = field("result");
  const error = field("error");
  const rates = field("rates");
  const limits = JSON.parse(form.dataset.orderLimits || "{}");
  const minimum = Number(form.dataset.minimumT);

  // One 100M Cash Bag is 0.0001T. Compare exact bag counts, including owned items.
  const toT = bags => String(bags / 10000);
  const amount = bags => toT(bags) + "T";
  function readBags(input) {
    const raw = input.value.trim();
    if (!raw) return 0;
    const value = Number(raw + "e4");
    const valid = /^(?:\d+(?:\.\d{1,4})?|\.\d{1,4})$/.test(raw)
      && Number.isSafeInteger(value * 2) && (input !== price || value > 0);
    input.setAttribute("aria-invalid", String(!valid));
    return valid ? value : NaN;
  }

  // One view per page and one completed calculation per pet. No amounts or messages.
  const measured = new Set();
  function record(action, label) {
    const key = action + label;
    if (measured.has(key)) return;
    measured.add(key);
    window.dispatchEvent(new CustomEvent("rspshub:interaction", {
      detail: { action, label, page: location.pathname },
    }));
  }

  function update() {
    const pet = choice.selectedOptions[0].dataset.petName;
    const compare = choice.value !== "yoshi" && fuse.checked;
    field("fuse-option").hidden = choice.value === "yoshi";
    field("ingredients").hidden = !compare;
    field("quote").hidden = true;
    field("copy-help").hidden = true;
    field("message").textContent = "";
    rates.href = "spawnpk-gold.html?ref=spawnpk-pets#spawnpk-amount";
    error.textContent = "";
    result.textContent = "";
    for (const input of [price, bank, missing, owned]) input.removeAttribute("aria-invalid");
    const buy = readBags(price);
    const gold = readBags(bank);
    const spend = compare ? readBags(missing) : 0;
    const cost = spend + (compare ? readBags(owned) : 0);
    if ([buy, gold, cost].some(Number.isNaN)) {
      error.textContent = "Enter a positive price and non-negative amounts in T. Use up to four decimal places, without commas or letters.";
      return;
    }
    if (!buy) {
      result.textContent = "Enter the finished price for " + pet + " to check your budget.";
      return;
    }
    if (compare && (!missing.value.trim() || !owned.value.trim() || !cost)) {
      result.textContent = "Enter both ingredient values. Use 0 for an empty group. The total must be above zero.";
      return;
    }
    const useFusion = compare && (cost < buy || (cost === buy && spend < buy));
    const gap = Math.max(0, (useFusion ? spend : buy) - gold);
    const route = useFusion ? "Fusion" : "Buying";
    let summary = pet + " costs " + amount(buy) + " to buy. ";
    if (compare) {
      summary += "Fusion costs " + amount(cost) + " including owned items. ";
      summary += cost === buy ? "The two options are equal in value. " :
        route + " saves " + amount(Math.abs(buy - cost)) + ". ";
      summary += "You need " + amount(spend) + " in cash to fuse. ";
    }
    summary += gap ? route + " leaves a gap of " + amount(gap) + "." : "You have enough gold for " + (useFusion ? "fusion." : "the purchase.");
    record("spawnpk-pet-calculated", choice.value);
    if (gap) {
      const value = Number(toT(gap));
      const orderable = value >= minimum && value <= limits.maximum && value === Number(value.toFixed(limits.decimals));
      if (orderable) {
        rates.href = "spawnpk-gold.html?ref=spawnpk-pets&amount=" + toT(gap) + "#spawnpk-amount";
      } else if (value < minimum) {
        summary += " This is below the " + minimum + "T order minimum.";
      } else {
        summary += value > limits.maximum
          ? " The largest order is " + limits.maximum + "T."
          : " Order amounts allow up to " + limits.decimals + " decimal places. Choose your amount on the price page.";
      }
      field("message").textContent = orderable
        ? "I’m pricing a SpawnPK pet. I need " + amount(gap) + " in SpawnPK gold to " +
          (useFusion ? "fuse " : "buy ") + pet + ". Can you confirm stock and the total including fees?"
        : "I’m pricing a SpawnPK pet. Can you confirm the order limits and current rates for SpawnPK gold?";
      field("quote").hidden = false;
    }
    result.textContent = summary;
  }

  function selectPet() {
    form.querySelectorAll("[data-pet]").forEach(note => {
      note.hidden = note.dataset.pet !== choice.value;
    });
    // Only the available gold carries over to another pet.
    price.value = missing.value = owned.value = "";
    fuse.checked = false;
    update();
  }

  choice.addEventListener("change", selectPet);
  form.addEventListener("input", event => {
    if (event.target !== choice) update();
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    update();
  });
  form.addEventListener("reset", () => requestAnimationFrame(selectPet));
  selectPet();
  form.querySelectorAll("[data-guide-tool]").forEach(tool => { tool.hidden = false; });
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        record("spawnpk-pet-view", "spawnpk-pets");
        observer.disconnect();
      }
    });
    observer.observe(form);
  }
})();
