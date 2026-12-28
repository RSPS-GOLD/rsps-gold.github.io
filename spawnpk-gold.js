(function () {
  "use strict";
  var controls = document.querySelector("[data-spawnpk-request-controls]");
  var amount = document.getElementById("spawnpk-amount");
  var preview = document.getElementById("spawnpk-order-message");
  var error = document.getElementById("spawnpk-amount-error");
  if (!controls || !amount || !preview || !error) return;
  var copyButtons = document.querySelectorAll('[data-copy-target="spawnpk-order-message"]');
  var quoteActions = document.querySelector(".gold-quote-actions");
  var presets = document.querySelectorAll("[data-spawnpk-amount]");
  var previewToggle = document.getElementById("spawnpk-preview-toggle");
  var previewPanel = document.getElementById("spawnpk-message-panel");
  var template = preview.textContent;
  var exampleAmount = amount.getAttribute("placeholder");
  var exampleLabel = document.getElementById("spawnpk-example-label");
  var hint = document.getElementById("spawnpk-request-hint");
  var change = document.querySelector(".spk-change");
  var chooseText = change && change.textContent;
  var emptyMessage = error.textContent || "";
  var finalPreview = document.getElementById("spawnpk-final-message");
  var finalHelp = document.getElementById("spawnpk-final-help");
  var estimate = document.getElementById("spawnpk-estimate");
  var coinsPerBag = Number(estimate && estimate.getAttribute("data-bag-value"));
  var bagsPerTrillion = 1e12 / coinsPerBag;
  var estimateValue = document.getElementById("spawnpk-estimate-value");
  var estimateRate = document.getElementById("spawnpk-rate");
  var betterTier = document.getElementById("spawnpk-better-tier");
  var bagStack = document.getElementById("spawnpk-bag-stack");
  var bagTotal = document.getElementById("spawnpk-bag-total");
  var rateNode = document.querySelector("[data-rate-amount]");
  var tiers = readTiers();
  var priceRows = document.getElementById("spk-price-list")?.querySelectorAll("tbody tr");
  var minimum = tiers.length ? tiers[0].from : 5;
  var limits = JSON.parse(amount.getAttribute("data-order-limits"));
  var locale = document.documentElement.lang || "en";
  var es = locale === "es";
  var usd = new Intl.NumberFormat(es ? "es-ES" : "en-US", {
    minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always"
  });

  // The headline is the best rate, so it cannot stand in for missing tiers.
  function readTiers() {
    var prices;
    try {
      prices = JSON.parse(rateNode && rateNode.getAttribute("data-tiers"));
    } catch (_) {
      return [];
    }
    if (!Array.isArray(prices) || !prices.every(function (tier, i) {
      return tier && Number.isInteger(tier.from) && tier.from > 0 &&
        Number.isFinite(tier.usd) && tier.usd > 0 &&
        (!i || tier.from > prices[i - 1].from);
    })) return [];
    return prices;
  }

  function money(cents) {
    return "$" + usd.format(cents / 100);
  }

  function showAlternative(next, total) {
    if (!betterTier) return;
    betterTier.hidden = true;
    betterTier.textContent = "";
    betterTier.setAttribute("data-better-tier", "");
    if (!next || next.from > limits.maximum) return;
    var nextTotal = next.from * Math.round(next.usd * 100);
    if (nextTotal > total) return;
    var saving = total - nextTotal;
    var difference = saving ? (es ? "Ahorra " : "Save ") + money(saving)
      : (es ? "Mismo precio" : "Same price");
    betterTier.setAttribute("data-better-tier", String(next.from));
    betterTier.textContent = (es ? "Elige " : "Get ") + next.from + (es ? "T por " : "T for ") +
      money(nextTotal) + " · " + difference;
    betterTier.hidden = false;
  }

  // Check the complete input. Rejecting one keystroke could turn 5.5 into 55.
  var unit = document.getElementById("spk-unit");
  function parseAmount(raw) {
    var parsed = parseOrderAmount(raw, "T", limits);
    return parsed && parsed.steps >= minimum * parsed.scale ? parsed : null;
  }

  var invalidLink = false;
  // Never turn a malformed link or a different unit into a valid default order.
  function readLinkedAmount(raw) {
    var quantity = raw === null ? null : parseAmount(raw);
    invalidLink = raw !== null && !quantity;
    amount.value = quantity ? quantity.number : "";
  }
  var params = document.location ? new URLSearchParams(document.location.search) : null;
  if (params && params.get("ref") === "spawnpk-pets") {
    template += es ? " Estoy ahorrando para una mascota de SpawnPK." : " I’m saving for a SpawnPK pet.";
  }
  var linkedAmount = params ? params.get("amount") : null;
  if (linkedAmount !== null) readLinkedAmount(linkedAmount);

  function updateRequest() {
    quoteActions?.classList.remove("request-copied");
    var parsed = parseAmount(amount.value);
    var valid = parsed !== null;
    var value = valid ? parsed.number : "";
    // A blank field can illustrate the price, never authorize a request.
    var example = !amount.value && !invalidLink;
    var shown = example ? parseAmount(exampleAmount) : parsed;
    if (unit) unit.hidden = /T$/i.test(amount.value);
    amount.setAttribute("data-validated-amount", value);
    error.hidden = valid || example;
    amount.setAttribute("aria-describedby", error.hidden ? "spk-gold-unit spk-amount-limit" : "spk-gold-unit spawnpk-amount-error");
    amount.setAttribute("aria-invalid", error.hidden ? "false" : "true");
    exampleLabel.hidden = !example;
    hint.hidden = !example;
    if (change) change.textContent = valid ? (es ? "Cambiar cantidad" : "Change amount") : chooseText;
    if (previewToggle && previewPanel) {
      previewToggle.hidden = !valid;
      if (!valid) {
        previewPanel.hidden = true;
        previewToggle.setAttribute("aria-expanded", "false");
      }
    }
    showOrderNotation(amount, parsed);
    copyButtons.forEach(function (button) { button.disabled = !valid; });
    presets.forEach(function (button) {
      button.setAttribute("aria-pressed", valid && button.getAttribute("data-spawnpk-amount") === value ? "true" : "false");
    });
    preview.textContent = valid
      ? template.replace(exampleAmount + "T", value + "T")
      : example ? "" : emptyMessage;
    if (finalPreview) {
      finalPreview.hidden = !valid;
      finalPreview.textContent = valid ? preview.textContent : "";
    }
    if (finalHelp) finalHelp.hidden = valid;
    if (estimate && estimateValue) {
      var index = shown ? tiers.findLastIndex(function (tier) { return tier.from * shown.scale <= shown.steps; }) : -1;
      priceRows?.forEach(function (row, i) {
        if (valid && i === index) row.setAttribute("aria-current", "true");
        else row.removeAttribute("aria-current");
      });
      estimate.hidden = index < 0;
      if (index >= 0) {
        // One rate applies to every T in the order. Compare totals in cents.
        var cents = Math.round(tiers[index].usd * 100);
        var total = Math.round(shown.steps * cents / shown.scale);
        estimateValue.textContent = shown.number + "T · " + money(total);
        if (estimateRate) estimateRate.textContent = money(cents) + (es ? " por 1T" : " per 1T");
        showAlternative(valid && tiers[index + 1], total);
        var bags = shown.steps * bagsPerTrillion / shown.scale;
        if (!Number.isSafeInteger(bags) || bags <= 0) {
          if (bagStack) bagStack.parentElement.hidden = true;
          if (bagTotal) bagTotal.textContent = "";
          return;
        }
        if (bagStack) {
          var millions = bags >= 10000000;
          var thousands = bags >= 100000;
          bagStack.textContent = millions ? Math.floor(bags / 1000000) + "M"
            : thousands ? Math.floor(bags / 1000) + "K" : String(bags);
          bagStack.setAttribute("data-stack-size", millions ? "millions" : thousands ? "thousands" : "small");
        }
        if (bagTotal) bagTotal.textContent = bags.toLocaleString(locale, { useGrouping: "always" }) + " × " + bagTotal.getAttribute("data-bag-label");
      } else {
        estimateValue.textContent = "";
        if (estimateRate) estimateRate.textContent = "";
        showAlternative(null);
        if (bagStack) {
          bagStack.textContent = "";
          bagStack.removeAttribute("data-stack-size");
        }
        if (bagTotal) bagTotal.textContent = "";
      }
    }
  }

  function setAmount(value) {
    amount.value = value;
    amount.dispatchEvent(new Event("input", { bubbles: true }));
  }
  controls.disabled = false;
  amount.addEventListener("input", function () {
    invalidLink = false;
    updateRequest();
  });
  if (betterTier) {
    betterTier.addEventListener("click", function () {
      var target = betterTier.getAttribute("data-better-tier");
      if (!target) return;
      setAmount(target);
      presets.forEach(function (button) {
        if (button.getAttribute("data-spawnpk-amount") === target) button.focus({ preventScroll: true });
      });
    });
  }
  presets.forEach(function (button) {
    button.addEventListener("click", function () {
      setAmount(button.getAttribute("data-spawnpk-amount"));
    });
  });
  if (previewToggle && previewPanel) {
    // Without JavaScript the message stays visible and can be copied manually.
    previewPanel.hidden = true;
    previewToggle.setAttribute("aria-expanded", "false");
    previewToggle.addEventListener("click", function () {
      previewPanel.hidden = !previewPanel.hidden;
      previewToggle.setAttribute("aria-expanded", previewPanel.hidden ? "false" : "true");
    });
  }
  updateRequest();

  // Only amend an existing buyer link. Plain visits and seller inputs stay private.
  if (linkedAmount !== null) {
    amount.addEventListener("input", function () {
      var value = amount.dataset.validatedAmount || null;
      if (value === linkedAmount) return;
      var url = new URL(location.href);
      if (value) url.searchParams.set("amount", value);
      else url.searchParams.delete("amount");
      try {
        history.replaceState(history.state, "", url);
        linkedAmount = value;
      } catch (_) { /* The quote still works in a restricted browser. */ }
    });
    window.addEventListener("popstate", function () {
      var value = new URLSearchParams(location.search).get("amount");
      if (value === linkedAmount) return;
      linkedAmount = value;
      readLinkedAmount(value);
      updateRequest();
    });
  }

  var buy = document.getElementById("spk-contact-buy");
  var sell = document.getElementById("spk-contact-sell");
  if (!buy || !sell) return;
  var title = document.getElementById("spk-final-title");
  var buyerTitle = title.textContent;
  function showSale(active) {
    if (sell.hidden === !active) return;
    title.textContent = active ? title.dataset.sellerTitle : buyerTitle;
    buy.hidden = active;
    sell.hidden = !active;
  }
  function followTrade(hash, link) {
    if (hash === "#spk-sell" || hash === "#sell") showSale(true);
    if (hash === "#spk-rates" || hash === "#rates" || hash === "#spawnpk-amount") showSale(false);
    if (hash === "#spk-safety" || hash === "#safety") {
      if (link) {
        if (link.closest("#spk-sell, #spk-how")) showSale(Boolean(link.closest("#spk-sell")));
      } else if (typeof history.state?.quoteSale === "boolean") {
        showSale(history.state.quoteSale);
      } else {
        // The shared identity card can be reached from either side of a trade.
        try {
          history.replaceState({ ...history.state, quoteSale: !sell.hidden }, "");
        } catch (_) { /* History access is optional. */ }
      }
    }
  }
  followTrade(location.hash);
  window.addEventListener("hashchange", function () { followTrade(location.hash); });
  amount.addEventListener("input", function () { showSale(false); });
  document.getElementById("sell-amount")?.addEventListener("input", function () { showSale(true); });
  // Copied links and modified clicks open the example independently of this order.
  document.querySelectorAll("[data-spk-example]").forEach(function (link) {
    link.href = "?amount=" + encodeURIComponent(link.dataset.spkExample) + "#rates";
    link.setAttribute("aria-label", (es ? "Calcular " : "Calculate ") + link.textContent);
  });
  document.addEventListener("click", function (event) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    var target = event.target;
    if (target.closest('[data-copy-target="sell-message"], [data-sell-choice] button')) showSale(true);
    if (target.closest('[data-copy-target="spawnpk-order-message"]')) showSale(false);
    var link = target.closest("a");
    if (!link) return;
    if (link.hasAttribute("data-spk-example")) {
      event.preventDefault();
      // A new tier can be selected after scrolling away from the same fragment.
      location.assign(link.hash);
      setAmount(link.dataset.spkExample);
    } else {
      followTrade(link.getAttribute("href"), link);
    }
  });
})();

(function () {
  "use strict";
  var root = document.getElementById("spk-preview");
  if (!root) return;
  // Expand FAQ answers for both in-page links and direct incoming fragment URLs.
  function revealHash(hash) {
    if (!hash || hash.charAt(0) !== "#") return;
    var id;
    try { id = decodeURIComponent(hash.slice(1)); } catch (_) { return; }
    var target = document.getElementById(id);
    if (!target || !root.contains(target)) return;
    var details = target.closest("details");
    if (details) details.open = true;
  }
  document.querySelectorAll('a[href^="#"]').forEach(function (link) {
    link.addEventListener("click", function () { revealHash(link.getAttribute("href")); }, true);
  });
  revealHash(window.location.hash);
  window.addEventListener("hashchange", function () { revealHash(window.location.hash); });
})();
