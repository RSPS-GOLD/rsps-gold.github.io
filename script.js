(function () {
  var isSpanish = document.documentElement.lang.toLowerCase().indexOf("es") === 0;

  function languageStorage(area, method, ...args) {
    try {
      // Accessing the storage object itself can also throw.
      return window[area][method](...args);
    } catch {
      return null;
    }
  }

  function storeExplicitLanguage(code) {
    if (code === "en" || code === "es") {
      languageStorage("localStorage", "setItem", "selectedLanguage", code);
    }
  }

  function browserPrefersSpanish() {
    var languages = window.navigator.languages
      ? Array.from(window.navigator.languages)
      : [];
    if (!languages.length && window.navigator.language) {
      languages = [window.navigator.language];
    }
    return languages.some(function (language) {
      return String(language).toLowerCase().indexOf("es") === 0;
    });
  }

  function preserveQuote(link) {
    var amount = document.getElementById("server-quote-amount") || document.getElementById("spawnpk-amount");
    if (!amount) return;

    var url = new URL(link.href);
    var value = amount.dataset.validatedAmount;
    url.search = "";
    url.hash = "";
    if (value && /^\d+(?:\.\d+)?[MB]?$/.test(value)) {
      url.searchParams.set("amount", value);
      url.hash = amount.id === "spawnpk-amount" ? "spawnpk-amount" : "server-quote-title";
    }
    // Keep the seller's place, but only a purchase amount belongs in the URL.
    var sale = document.querySelector("[data-contact-sale]");
    if (sale && !sale.hidden) {
      url.hash = amount.id === "spawnpk-amount" ? "spk-sell" : "sell";
    }
    var ref = new URLSearchParams(location.search).get("ref");
    if ((ref === "impact-donator" && /\/impact-gold\.html$/.test(url.pathname)) ||
        (ref === "spawnpk-pets" && /\/spawnpk-gold\.html$/.test(url.pathname))) {
      url.searchParams.set("ref", ref);
    }
    link.href = url.href;
  }

  function showSpanishSuggestion() {
    if (document.getElementById("languageSuggestion")) return;
    var spanishOption = document.querySelector('.language-option[data-language-code="es"]');
    var spanishUrl = spanishOption && spanishOption.getAttribute("href");
    if (!spanishUrl) return;

    var suggestion = document.createElement("section");
    suggestion.className = "language-suggestion";
    suggestion.id = "languageSuggestion";
    suggestion.lang = "es";
    suggestion.setAttribute("role", "region");
    suggestion.setAttribute("aria-label", "Sugerencia de idioma español");
    suggestion.innerHTML =
      '<button class="language-suggestion__close" type="button" aria-label="Cerrar sugerencia de idioma">&times;</button>' +
      '<p>Esta página también está disponible en español.</p>' +
      '<div class="language-suggestion__actions">' +
      '<a class="language-suggestion__accept" href="' + spanishUrl + '" hreflang="es" lang="es">Ver en español</a>' +
      '<button class="language-suggestion__keep" type="button">Continuar en <span lang="en">English</span></button>' +
      "</div>";

    function handleSuggestionEscape(event) {
      if (event.key === "Escape") dismissSuggestion();
    }

    function dismissSuggestion() {
      languageStorage("sessionStorage", "setItem", "spanishLanguageSuggestionDismissed", "true");
      document.removeEventListener("keydown", handleSuggestionEscape);
      suggestion.remove();
    }

    suggestion
      .querySelector(".language-suggestion__accept")
      .addEventListener("click", function () {
        preserveQuote(this);
        storeExplicitLanguage("es");
        dismissSuggestion();
      });
    suggestion
      .querySelector(".language-suggestion__keep")
      .addEventListener("click", function () {
        storeExplicitLanguage("en");
        dismissSuggestion();
      });
    suggestion
      .querySelector(".language-suggestion__close")
      .addEventListener("click", dismissSuggestion);

    document.querySelector(".site-header").after(suggestion);
    document.addEventListener("keydown", handleSuggestionEscape);
  }

  function initLanguageSwitcher() {
    var switcher = document.getElementById("languageDropdown");
    if (!switcher) return;

    var trigger = switcher.querySelector(".language-trigger");
    var menu = switcher.querySelector(".language-menu");
    var options = Array.from(switcher.querySelectorAll(".language-option"));
    if (!trigger || !menu || !options.length) return;

    var languageMenuCloseTimer;

    function closeLanguageMenu(restoreFocus) {
      window.clearTimeout(languageMenuCloseTimer);
      switcher.classList.remove("is-open");
      trigger.setAttribute("aria-expanded", "false");
      menu.setAttribute("aria-hidden", "true");
      languageMenuCloseTimer = window.setTimeout(function () {
        if (!switcher.classList.contains("is-open")) menu.hidden = true;
      }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 170);

      if (restoreFocus) trigger.focus();
    }

    function openLanguageMenu(focusSelected) {
      window.clearTimeout(languageMenuCloseTimer);
      menu.hidden = false;
      menu.setAttribute("aria-hidden", "false");
      window.requestAnimationFrame(function () {
        switcher.classList.add("is-open");
        trigger.setAttribute("aria-expanded", "true");
        if (focusSelected) {
          var selected = menu.querySelector('[aria-current="page"]');
          if (selected) selected.focus();
        }
      });
    }

    var storedLanguage = languageStorage("localStorage", "getItem", "selectedLanguage");
    if (storedLanguage && storedLanguage !== "en" && storedLanguage !== "es") {
      languageStorage("localStorage", "removeItem", "selectedLanguage");
      storedLanguage = null;
    }

    trigger.addEventListener("click", function () {
      if (switcher.classList.contains("is-open")) {
        closeLanguageMenu(false);
      } else {
        openLanguageMenu(false);
      }
    });

    trigger.addEventListener("keydown", function (event) {
      if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openLanguageMenu(true);
      } else if (event.key === "Escape") {
        closeLanguageMenu(false);
      }
    });

    options.forEach(function (option) {
      option.addEventListener("click", function () {
        preserveQuote(option);
        storeExplicitLanguage(option.getAttribute("data-language-code"));
        closeLanguageMenu(false);
      });

      option.addEventListener("keydown", function (event) {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault();
          option.click();
          return;
        }
        var currentIndex = options.indexOf(option);
        var nextIndex = currentIndex;
        if (event.key === "ArrowDown") nextIndex = (currentIndex + 1) % options.length;
        if (event.key === "ArrowUp") nextIndex = (currentIndex - 1 + options.length) % options.length;
        if (event.key === "Home") nextIndex = 0;
        if (event.key === "End") nextIndex = options.length - 1;
        if (nextIndex !== currentIndex) {
          event.preventDefault();
          options[nextIndex].focus();
        }
      });
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && switcher.classList.contains("is-open")) {
        closeLanguageMenu(true);
      }
    });

    switcher.addEventListener("focusout", function (event) {
      if (event.relatedTarget && !switcher.contains(event.relatedTarget)) closeLanguageMenu(false);
    });

    document.addEventListener("pointerdown", function (event) {
      if (switcher.classList.contains("is-open") && !switcher.contains(event.target)) {
        closeLanguageMenu(false);
      }
    });

    if (
      !isSpanish &&
      !storedLanguage &&
      !languageStorage("sessionStorage", "getItem", "spanishLanguageSuggestionDismissed") &&
      browserPrefersSpanish()
    ) {
      // After first paint the full prompt would push the quote controls down.
      // Keep the same language choices in reach without moving the page.
      if (window.performance?.getEntriesByType?.("paint").length) {
        trigger.classList.add("suggest-spanish");
        trigger.title = "Esta página también está disponible en español.";
      } else {
        showSpanishSuggestion();
      }
    }
  }
  var impactSlayerTaskTiers = [
    {
      key: "normal",
      name: "Normal",
      min: 1,
      max: 64,
      points: 400,
      next: "Hard tasks unlock at level 65.",
      note: "Use this tier to learn the task loop and build your first point reserve.",
    },
    {
      key: "hard",
      name: "Hard",
      min: 65,
      max: 84,
      points: 700,
      next: "Elite boss tasks unlock at level 85.",
      note: "Check whether the assigned location supports efficient bursting or barraging.",
    },
    {
      key: "elite",
      name: "Elite",
      min: 85,
      max: 99,
      points: 1250,
      next: "Elite is the final Slayer task tier.",
      note: "Confirm boss access, mechanics, supplies and death risk before the trip.",
    },
  ];
  var impactHunterData = {
    stages: [
      {
        min: 1,
        max: 4,
        creature: "Crimson swifts",
        trap: "bird snare",
        location: "the north-east side of Hunter Island",
        access: "Use ::home, then the Spiritual Fairy Tree to Hunter Island.",
        risk: "Non-Wilderness route",
      },
      {
        min: 5,
        max: 8,
        creature: "Golden warblers",
        trap: "bird snare",
        location: "the west side of Hunter Island",
        access: "Use ::home, then the Spiritual Fairy Tree to Hunter Island.",
        risk: "Non-Wilderness route",
      },
      {
        min: 9,
        max: 18,
        creature: "Copper longtails",
        trap: "bird snare",
        location: "the east side of Hunter Island",
        access: "Use ::home, then the Spiritual Fairy Tree to Hunter Island.",
        risk: "Non-Wilderness route",
      },
      {
        min: 19,
        max: 52,
        creature: "Tropical wagtails",
        trap: "bird snare",
        location: "the centre of Hunter Island",
        access: "Use ::home, then the Spiritual Fairy Tree to Hunter Island.",
        risk: "Non-Wilderness route",
      },
      {
        min: 53,
        max: 62,
        creature: "grey chinchompas",
        trap: "box trap",
        location: "the Hunter Island chinchompa area south of the teleport",
        access: "Use the Spiritual Fairy Tree to Hunter Island and run south.",
        risk: "Non-Wilderness route",
      },
      {
        min: 63,
        max: 72,
        creature: "red chinchompas",
        trap: "box trap",
        location: "the Hunter Island chinchompa area south of the teleport",
        access: "Use the Spiritual Fairy Tree to Hunter Island and run south.",
        risk: "Non-Wilderness route",
      },
      {
        min: 73,
        max: 99,
        alternatives: {
          wilderness: {
            creature: "black chinchompas",
            trap: "box trap",
            location: "the ::chins destination",
            access: "Use ::chins after preparing a low-risk Wilderness setup.",
            risk: "Unsafe single-combat Wilderness",
          },
          "avoid-wilderness": {
            creature: "red chinchompas",
            trap: "box trap",
            location: "the Hunter Island chinchompa area south of the teleport",
            access: "Use the Spiritual Fairy Tree to Hunter Island and run south.",
            risk: "Non-Wilderness route",
          },
        },
      },
    ],
    trapLimits: [
      { min: 1, max: 19, count: 1 },
      { min: 20, max: 39, count: 2 },
      { min: 40, max: 59, count: 3 },
      { min: 60, max: 79, count: 4 },
      { min: 80, max: 99, count: 5 },
    ],
  };
  var impactThievingData = {
    stages: [
      {
        minLevel: 1,
        maxLevel: 4,
        target: "Man",
        action: "Pickpocket",
        location: "Home Thieving area",
        access: "Use ::home and run south.",
        section: "home-route",
      },
      {
        minLevel: 5,
        maxLevel: 19,
        target: "Bakery stall",
        action: "Steal from",
        location: "Home Thieving area",
        access: "Use ::home, run south and follow marker 2.",
        section: "home-route",
      },
      {
        minLevel: 20,
        maxLevel: 34,
        target: "Silk stall",
        action: "Steal from",
        location: "Home Thieving area",
        access: "Use ::home, run south and follow marker 3.",
        section: "home-route",
      },
      {
        minLevel: 35,
        maxLevel: 49,
        target: "Fur Stall",
        action: "Steal from",
        location: "Ardougne, south of the teleport",
        access: "Use the Spiritual Fairy Tree at Home and select Ardougne.",
        section: "fur-stall",
        alternative: {
          minLevel: 40,
          text: "Guards are also documented as an optional manual pickpocket route from level 40.",
        },
      },
      {
        minLevel: 50,
        maxLevel: 64,
        target: "Silver Stall",
        action: "Steal from",
        location: "Ardougne, north of the teleport",
        access: "Use the Spiritual Fairy Tree at Home and select Ardougne.",
        section: "silver-stall",
        alternative: {
          minLevel: 40,
          text: "Guards remain the documented optional pickpocket branch before the level-75 stage.",
        },
      },
      {
        minLevel: 65,
        maxLevel: 74,
        target: "highlighted high-level stall",
        action: "Steal from",
        location: "the Thieving stall row at Home",
        access: "Return with ::home and use the highlighted stall shown in the guide.",
        section: "spice-stall",
        alternative: {
          minLevel: 40,
          text: "Guards remain the documented optional pickpocket branch before the level-75 stage.",
        },
      },
      {
        minLevel: 75,
        maxLevel: 84,
        target: "end stall",
        action: "Steal from stall",
        location: "the end of the Thieving stall row at Home",
        access: "Use ::home and move to the stall on the end.",
        section: "gem-stall",
      },
      {
        minLevel: 85,
        maxLevel: 99,
        alternatives: {
          stall: {
            target: "end stall",
            action: "Steal from",
            location: "the end of the Thieving stall row at Home",
            access: "Use ::home and move to the stall on the end.",
            section: "gem-stall",
          },
          pickpocket: {
            target: "Arvel",
            action: "Pickpocket",
            location: "the Thieving stalls at Home",
            access: "Use ::home and find Arvel beside the stall row.",
            section: "arvel",
          },
        },
      },
    ],
  };

  function reportInteraction(action, element) {
    if (!action) return;

    window.dispatchEvent(
      new CustomEvent("rspshub:interaction", {
        detail: {
          action: action,
          page: window.location.pathname,
          label: (element.getAttribute("data-event-label") || element.textContent || "").trim(),
        },
      }),
    );
  }

  window.addEventListener("rspshub:interaction", function (event) {
    if (typeof window.plausible !== "function" || !event.detail || !event.detail.action) return;
    window.plausible(event.detail.action, {
      props: {
        page: event.detail.page || window.location.pathname,
        label: event.detail.label || "",
      },
    });
  });

  // Let the browser manage scrolling, history, modified clicks and reduced motion.
  // Only repair focus if history traversal left it on the previous section.
  var fragmentTargets = new Map();
  var fragmentOrigin;
  document.querySelectorAll('a[href^="#"]').forEach(function (link) {
    var target = document.getElementById(link.hash.slice(1));
    if (!target) return;
    // Some old fragment URLs point to an empty alias inside the actual section.
    if (target.matches('.spk-alias[aria-hidden="true"]')) target = target.parentElement;
    if (target.closest('[aria-hidden="true"]') || target.tabIndex >= 0) return;
    if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
    fragmentTargets.set(link.hash, target);
    link.addEventListener("click", function (event) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (!location.hash) fragmentOrigin = link;
      if (link.hash === location.hash && target.id !== link.hash.slice(1)) {
        // A repeated alias click produces no hashchange.
        requestAnimationFrame(function () {
          if (document.activeElement === document.body && location.hash === link.hash) {
            target.focus({ preventScroll: true });
          }
        });
      }
    });
  });
  window.addEventListener("hashchange", function (event) {
    var oldHash = new URL(event.oldURL).hash;
    var previous = oldHash ? fragmentTargets.get(oldHash) : fragmentOrigin;
    var next = location.hash ? fragmentTargets.get(location.hash) : fragmentOrigin;
    if (!next || next === document.activeElement) return;
    var fromAlias = document.activeElement === document.body && location.hash && next.id !== location.hash.slice(1);
    if (document.activeElement === previous || fromAlias) {
      next.focus({ preventScroll: true });
    }
  });

  initCopyButtons();

  document.addEventListener("click", function (event) {
    var element = event.target.closest?.("[data-action], a[href^='https://discord.com/users/']");
    if (!element || element.classList.contains("copy-btn")) return;
    reportInteraction(element.getAttribute("data-action") || "discord-profile", element);
  });

  initCommercialFaq();
  initAmountPaste();

  function initCopyButtons() {
    var discordUsername = "a6d9";
    var copyMessages = isSpanish
      ? { copied: "Copiado", failed: "No se pudo copiar. Copia el texto manualmente." }
      : { copied: "Copied", failed: "Copy failed - copy the text manually" };
    var toast = document.getElementById("copy-toast");
    var toastTimer;
    var copySequence = 0;
    var activeCopy;
    var lastCopyWasRequest = false;
    var feedbackTimer;
    var resetFeedback;

    // A request can change while clipboard access is pending, or after the
    // button label has reset but the longer Discord prompt is still visible.
    function clearCopyState() {
      if (!activeCopy) return;
      copySequence++;
      activeCopy.closest(".seller-quote, .gold-quote-actions")?.classList.remove("request-copied");
      activeCopy = null;
      if (resetFeedback) resetFeedback();
      window.clearTimeout(toastTimer);
      if (toast) {
        toast.classList.remove("is-visible");
        toast.textContent = "";
      }
    }

    document.addEventListener("input", function (event) {
      if (activeCopy && event.target.closest("[data-server-quote], .seller-quote, #spawnpk-amount, #pet-calculator")) clearCopyState();
    });
    window.addEventListener("popstate", clearCopyState);
    // Seller quantity choices and navigation between trade sections do not fire input.
    document.addEventListener("click", function (event) {
      if (!activeCopy || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (event.target.closest('[data-sell-choice] button, a[href^="#"]')) clearCopyState();
    });

    function showCopied(message, duration) {
      if (!toast) return;
      // Leave the next action clear when the button is near the bottom edge.
      toast.classList.toggle("toast--top", activeCopy.getBoundingClientRect().bottom > window.innerHeight / 2);
      toast.textContent = message || copyMessages.copied;
      toast.classList.add("is-visible");
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(function () {
        toast.classList.remove("is-visible");
      }, duration || 1800);
    }

    function fallbackCopy(text) {
      var previousFocus = document.activeElement;
      var textArea = document.createElement("textarea");
      var copied = false;
      textArea.value = text;
      textArea.setAttribute("readonly", "");
      textArea.style.position = "fixed";
      textArea.style.top = "0";
      textArea.style.left = "0";
      textArea.style.opacity = "0";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      try {
        copied = document.execCommand("copy");
      } catch (error) {
        copied = false;
      }
      document.body.removeChild(textArea);
      if (previousFocus && previousFocus.focus) previousFocus.focus({ preventScroll: true });
      return copied;
    }

    function copyText(text, sequence) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard
          .writeText(text)
          .then(function () {
            return true;
          })
          .catch(function () {
            return sequence === copySequence && fallbackCopy(text);
          });
      }

      return Promise.resolve(fallbackCopy(text));
    }

    function getCopyText(button) {
      var targetId = button.getAttribute("data-copy-target");
      if (targetId) {
        var target = document.getElementById(targetId);
        return target ? target.textContent.trim() : "";
      }

      return discordUsername;
    }

    function revealRequest(button) {
      var target = button.closest("#contact")?.querySelector("[data-final-message]") ||
        document.getElementById(button.getAttribute("data-copy-target"));
      if (!target) return;
      var details = target.closest("details");
      if (details) details.open = true;
      if (target.closest("#spawnpk-message-panel[hidden]")) {
        document.getElementById("spawnpk-preview-toggle")?.click();
      }
      var selection = window.getSelection();
      if (selection) selection.selectAllChildren(target);
      var bounds = target.getBoundingClientRect();
      if (bounds.bottom > window.innerHeight || bounds.top < 0) {
        target.scrollIntoView({ block: "center", behavior: "instant" });
      }
    }

    document.querySelectorAll(".copy-btn").forEach(function (button) {
      // Preserve icons, accessible attributes and nested labels during feedback.
      var labelNodes = [];
      var labelWalker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
      var labelNode;
      while ((labelNode = labelWalker.nextNode())) {
        if (labelNode.nodeValue.trim() && !labelNode.parentElement.closest('[aria-hidden="true"], svg')) {
          labelNodes.push({ node: labelNode, value: labelNode.nodeValue });
        }
      }
      var helpId = button.getAttribute("data-copy-fallback");
      var copyHelp = helpId && document.getElementById(helpId);
      button.addEventListener("click", function () {
        clearCopyState();
        activeCopy = button;
        var sequence = copySequence;
        var text = getCopyText(button);
        var successMessage = button.getAttribute("data-copy-success") || copyMessages.copied;
        reportInteraction(button.getAttribute("data-action"), button);

        if (!text) {
          showCopied(copyMessages.failed);
          return;
        }

        copyText(text, sequence).then(function (copied) {
          if (sequence !== copySequence || text !== getCopyText(button)) return;
          if (copyHelp) {
            copyHelp.hidden = copied;
            if (copied) button.removeAttribute("aria-describedby");
            else button.setAttribute("aria-describedby", copyHelp.id);
          }
          var copyAction = button.getAttribute("data-action");
          var request = copyAction === "copy-server-quote" || copyAction === "copy-spawnpk-order" ||
            (copyAction === "copy-selling-message" && button.closest(".seller-quote"));
          if (request) button.closest(".seller-quote, .gold-quote-actions")?.classList.toggle("request-copied", copied);
          if (request && !copied) revealRequest(button);
          if (request && copied) {
            var amount = copyAction === "copy-server-quote" && document.querySelector("[data-stack-amount]");
            var detail = amount ? amount.textContent + " · " : "";
            showCopied(isSpanish
              ? detail + "Copiado. Pégalo en Discord para " + discordUsername + "."
              : detail + "Copied. Paste in Discord to message " + discordUsername + ".", 3600);
          } else if (copied && lastCopyWasRequest && copyAction?.startsWith("copy-discord")) {
            showCopied(successMessage + (isSpanish
              ? ". Vuelve a copiar tu mensaje para Discord."
              : ". Copy your message again for Discord."), 3600);
          } else if (copied || !copyHelp) {
            showCopied(copied ? successMessage : copyMessages.failed);
          }
          if (copyAction) reportInteraction(copyAction + (copied ? "-success" : "-failed"), button);
          if (!copied) return;
          lastCopyWasRequest = Boolean(request);

          // Keep the profile buttons still while the status toast announces the result.
          if (button.hasAttribute("data-profile-copy")) button.classList.add("is-copied");
          else labelNodes.forEach(function (entry, index) {
            entry.node.nodeValue = index === 0 ? entry.value.replace(entry.value.trim(), successMessage) : "";
          });
          resetFeedback = function restore() {
            window.clearTimeout(feedbackTimer);
            button.classList.remove("is-copied");
            labelNodes.forEach(function (entry) { entry.node.nodeValue = entry.value; });
            resetFeedback = null;
          };
          feedbackTimer = window.setTimeout(resetFeedback, 1400);
        });
      });
    });
  }

  function initCommercialFaq() {
    document.querySelectorAll(".faq-list details").forEach(function (item) {
      item.addEventListener("toggle", function () {
        if (!item.open) return;

        document.querySelectorAll(".faq-list details").forEach(function (other) {
          if (other !== item) {
            other.removeAttribute("open");
          }
        });
      });
    });
  }

  function initAmountPaste() {
    // Never join two pasted lines into a single amount in a one-line text input.
    document.addEventListener("paste", function (event) {
      var input = event.target;
      if (input.type !== "text" || !input.matches(
        "#spawnpk-amount, #pet-calculator input, [data-rank-budget] input, #price-per-impax, #current-spent-impax, #current-total-donated, " +
        "[data-calc], [data-roat-calc], [data-quote-amount], [data-sell-amount], #impact-profit-calculator input"
      )) return;
      var text = event.clipboardData && event.clipboardData.getData("text");
      if (!text || !/[\r\n]/.test(text)) return;
      event.preventDefault();
      input.setRangeText(text.replace(/[\r\n]+/g, " "), input.selectionStart, input.selectionEnd, "end");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  // Never guess whether 1,234 means 1234 or 1.234.
  function normalizeDecimal(text) {
    return /^\d*,\d+(?:[kmbt])?$/i.test(text) && !/,\d{3}[kmbt]?$/i.test(text)
      ? text.replace(",", ".") : text;
  }

  function initImpactRankCalculator() {
    var form = document.getElementById("impax-rank-calculator");
    if (!form) return;

    var impactRanks = {
      knight: {
        name: "Knight",
        requirement: null,
        requirementLabel: "Membership bond",
        icon: "assets/impact-rank-set/impact-rank-knight.png",
      },
      baron: {
        name: "Baron",
        requirement: 500,
        requirementLabel: "500 Spent Impax",
        icon: "assets/impact-rank-set/impact-rank-baron.png",
      },
      paladin: {
        name: "Paladin",
        requirement: 2000,
        requirementLabel: "2,000 Spent Impax",
        icon: "assets/impact-rank-set/impact-rank-paladin.png",
      },
      warlord: {
        name: "Warlord",
        requirement: 6000,
        requirementLabel: "6,000 Spent Impax",
        icon: "assets/impact-rank-set/impact-rank-warlord.png",
      },
      governor: {
        name: "Governor",
        requirement: 12500,
        requirementLabel: "12,500 Spent Impax",
        icon: "assets/impact-rank-set/impact-rank-governor.png",
      },
      duke: {
        name: "Duke",
        requirement: 25000,
        requirementLabel: "25,000 Spent Impax",
        icon: "assets/impact-rank-set/impact-rank-duke.png",
      },
      prince: {
        name: "Prince",
        requirement: 50000,
        requirementLabel: "50,000 Spent Impax",
        icon: "assets/impact-rank-set/impact-rank-prince.png",
      },
      king: {
        name: "King",
        requirement: 100000,
        requirementLabel: "100,000 Spent Impax",
        icon: "assets/impact-rank-set/impact-rank-king.png",
      },
      emperor: {
        name: "Emperor",
        requirement: 200000,
        requirementLabel: "200,000 Spent Impax",
        icon: "assets/impact-rank-set/impact-rank-emperor.png",
      },
    };

    var currentSpentInput = document.getElementById("current-spent-impax");
    var targetRankSelect = document.getElementById("target-impact-rank");
    var pricePerImpaxInput = document.getElementById("price-per-impax");
    var previewIcon = document.getElementById("calculator-preview-icon");
    var previewName = document.getElementById("calculator-preview-name");
    var previewRequirement = document.getElementById(
      "calculator-preview-requirement",
    );
    var resultIcon = document.getElementById("calculator-result-icon");
    var resultTitle = document.getElementById("calculator-result-title");
    var resultRequirement = document.getElementById(
      "calculator-result-requirement",
    );
    var requiredOutput = document.getElementById("calculator-required");
    var currentOutput = document.getElementById("calculator-current");
    var remainingOutput = document.getElementById("calculator-remaining");
    var costOutput = document.getElementById("calculator-cost");
    var progressLabel = document.getElementById("calculator-progress-label");
    var progressText = document.getElementById("calculator-progress-text");
    var progressBar = document.getElementById("calculator-progress");
    var status = document.getElementById("calculator-status");
    var commercePanel = document.getElementById("rank-calculator-commerce");
    var commerceSummary = document.getElementById(
      "rank-calculator-commerce-summary",
    );
    var integerFormatter = new Intl.NumberFormat("en-US", {
      maximumFractionDigits: 0,
    });
    var bankInput = document.getElementById("rank-bank-gp");
    var maxPricePerImpax = 100000000;
    var gpFormatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 9 });
    var quoteLink = commercePanel && commercePanel.querySelector('[data-action="impact-guide-to-gold"]');

    function formatGp(value) {
      if (value >= 1e9) return gpFormatter.format(value / 1e9) + "B GP";
      if (value >= 1e6) return gpFormatter.format(value / 1e6) + "M GP";
      return integerFormatter.format(value) + " GP";
    }

    function showQuote(rank, cost) {
      if (!commercePanel || !commerceSummary) return;
      // The guide may abbreviate costs in GP or M. Shop requests always use B.
      var amount = (cost / 1e9).toFixed(9).replace(/\.?0+$/, "");
      var label = amount + "B GP";
      commerceSummary.textContent = "You need another " + label + " to cover the estimated Impax cost for " + rank.name + ".";
      if (quoteLink) {
        var minimumB = Number(commercePanel.dataset.minimumB);
        var limits = JSON.parse(commercePanel.dataset.orderLimits);
        // Keep the exact guide cost. Never round it into a different purchase.
        var belowMinimum = cost < minimumB * 1e9;
        var aboveMaximum = cost > limits.maximum * 1e9;
        var exact = cost % (1e9 / 10 ** limits.decimals) === 0;
        var buttonLabel = quoteLink.querySelector(".rank-commerce-button__label");
        if (!belowMinimum && !aboveMaximum && exact) {
          quoteLink.href = "impact-gold.html?amount=" + amount + "&ref=impact-donator#server-quote-title";
          buttonLabel.textContent = "Get a quote for " + label;
        } else {
          quoteLink.href = "impact-gold.html?ref=impact-donator#rates";
          buttonLabel.textContent = "View Impact prices";
          if (belowMinimum) buttonLabel.textContent += " (" + minimumB + "B minimum)";
          if (aboveMaximum) buttonLabel.textContent += " (" + limits.maximum + "B maximum)";
        }
      }
      commercePanel.hidden = false;
    }

    function setCostOutput(displayValue, fullValue) {
      costOutput.textContent = displayValue;
      if (fullValue) {
        costOutput.title = fullValue;
        costOutput.setAttribute("aria-label", fullValue);
      } else {
        costOutput.removeAttribute("title");
        costOutput.removeAttribute("aria-label");
      }
    }

    function parseGpPrice(input) {
      var raw = normalizeDecimal(input.value.trim().toLowerCase());
      var match = raw.match(/^(\d+)(?:\.0+)?$|^(\d*)(?:\.(\d{1,6}))?m$/);
      if (!match) return null;
      // Convert the fractional millions as digits to avoid truncating whole GP.
      var gp = Number(match[1] || (match[2] + (match[3] || "").padEnd(6, "0")));
      return gp > 0 && gp <= maxPricePerImpax ? gp : null;
    }

    function setRankArtwork(rank) {
      var altText = rank.name + " rank icon";
      previewIcon.src = rank.icon;
      previewIcon.alt = altText;
      previewName.textContent = rank.name;
      previewRequirement.textContent = rank.requirementLabel;
      resultIcon.src = rank.icon;
      resultIcon.alt = altText;
      resultTitle.textContent = rank.name;
      resultRequirement.textContent =
        rank.requirement === null
          ? "Membership bond rank"
          : rank.requirementLabel + " required";
    }

    function setProgress(rankName, percent, valueText) {
      var safePercent = Math.floor(Math.min(Math.max(percent, 0), 100));
      progressLabel.textContent = "Progress toward " + rankName;
      progressText.textContent = valueText || safePercent + "%";
      progressBar.style.setProperty("--rank-progress", safePercent + "%");
      progressBar.setAttribute("aria-valuenow", String(safePercent));
      progressBar.setAttribute(
        "aria-valuetext",
        valueText || safePercent + " percent",
      );
    }

    function setStatus(message, state) {
      status.textContent = message;
      status.classList.remove("is-complete", "is-neutral");
      if (state) status.classList.add(state);
    }

    function updateCalculator() {
      var rank = impactRanks[targetRankSelect.value] || impactRanks.baron;
      var spentText = currentSpentInput.value.trim();
      var currentSpent = /^\d+$/.test(spentText) ? Number(spentText) : NaN;
      var invalidSpent = rank.requirement !== null && spentText !== "" && !Number.isSafeInteger(currentSpent);
      var pricePerImpax = parseGpPrice(pricePerImpaxInput);
      var balance = normalizeDecimal(bankInput.value.trim().toLowerCase());
      var bankGp = balance === "" ? 0 : /^(?:\d+\.?\d*|\.\d+)[mb]?$/.test(balance)
        ? Number(balance.replace("m", "e6").replace("b", "e9")) : NaN;
      bankInput.setAttribute("aria-invalid", "false");
      setRankArtwork(rank);
      currentSpentInput.setAttribute("aria-invalid", String(invalidSpent));
      pricePerImpaxInput.setAttribute("aria-invalid", "false");
      if (commercePanel) commercePanel.hidden = true;

      if (rank.requirement === null) {
        requiredOutput.textContent = "Membership bond";
        currentOutput.textContent = "Not applicable";
        remainingOutput.textContent = "Not applicable";
        setCostOutput("Not applicable");
        setProgress(rank.name, 0, "Not applicable");
        setStatus(
          "Knight is activated with a Membership bond rather than a Spent Impax requirement.",
          "is-neutral",
        );
        return;
      }

      requiredOutput.textContent = integerFormatter.format(rank.requirement);

      if (!Number.isSafeInteger(currentSpent)) {
        currentOutput.textContent = "\u2014";
        remainingOutput.textContent = "\u2014";
        setCostOutput("\u2014");
        setProgress(rank.name, 0);
        setStatus(
          invalidSpent
            ? "Enter a whole Spent Impax total of zero or more without separators."
            : "Enter your current Spent Impax to calculate the remaining amount.",
          "is-neutral",
        );
        return;
      }

      var remainingImpax = Math.max(rank.requirement - currentSpent, 0);
      var progressPercent = Math.min(
        (currentSpent * 100) / rank.requirement,
        100,
      );

      currentOutput.textContent = integerFormatter.format(currentSpent);
      remainingOutput.textContent = integerFormatter.format(remainingImpax);
      setProgress(rank.name, progressPercent);

      if (remainingImpax === 0) {
        setCostOutput("0 GP", "0 GP");
        setStatus(
          "You have already reached the " + rank.name + " requirement.",
          "is-complete",
        );
        return;
      }

      if (!pricePerImpaxInput.value.trim()) {
        setCostOutput("—");
        setStatus("You need " + integerFormatter.format(remainingImpax) +
          " more Spent Impax. Enter a price per Impax to estimate the GP cost.", "is-neutral");
        return;
      }
      if (pricePerImpax === null) {
        pricePerImpaxInput.setAttribute("aria-invalid", "true");
        setCostOutput("\u2014");
        setStatus(
          "You need " +
            integerFormatter.format(remainingImpax) +
            " more Spent Impax. Use a price from 1 GP to 100m, such as 12.5m or 12500000, without thousands separators.",
          "is-neutral",
        );
        return;
      }

      var estimatedCost = remainingImpax * pricePerImpax;
      if (!Number.isFinite(estimatedCost)) {
        setCostOutput("\u2014");
        setStatus(
          "The entered values are too large to produce a reliable estimate.",
          "is-neutral",
        );
        return;
      }

      var fullCost = integerFormatter.format(estimatedCost) + " GP";
      var compactCost = formatGp(estimatedCost);
      setCostOutput(compactCost, fullCost);
      if (!Number.isSafeInteger(bankGp)) {
        bankInput.setAttribute("aria-invalid", "true");
        setStatus("Enter your available GP as a whole amount, or use M or B.", "is-neutral");
        return;
      }
      if (bankGp >= estimatedCost) {
        setStatus("Your balance covers the estimated cost. You still need " +
          integerFormatter.format(remainingImpax) + " more Spent Impax for " + rank.name + ".", "is-neutral");
        return;
      }
      showQuote(rank, estimatedCost - bankGp);
      setStatus(
        "You need " +
          integerFormatter.format(remainingImpax) +
          " more Spent Impax to reach " +
          rank.name +
          ". At " +
          integerFormatter.format(pricePerImpax) +
          " GP per Impax, the estimated additional cost is " +
          compactCost +
          ".",
      );
    }

    currentSpentInput.addEventListener("input", updateCalculator);
    pricePerImpaxInput.addEventListener("input", updateCalculator);
    bankInput.addEventListener("input", updateCalculator);
    targetRankSelect.addEventListener("change", updateCalculator);
    form.addEventListener("submit", function (event) {
      event.preventDefault();
    });
    form.addEventListener("reset", function () {
      window.requestAnimationFrame(updateCalculator);
    });

    updateCalculator();
    form.parentElement.hidden = false;
  }

  function initImpactProfitCalculator() {
    var form = document.getElementById("impact-profit-calculator");
    if (!form) return;

    var sessionInput = document.getElementById("money-session-minutes");
    var lootInput = document.getElementById("money-loot-value");
    var suppliesInput = document.getElementById("money-supply-costs");
    var lossesInput = document.getElementById("money-loss-costs");
    var result = document.getElementById("money-profit-result");
    var state = document.getElementById("money-profit-state");
    var heading = document.getElementById("money-profit-heading");
    var totalCostsOutput = document.getElementById("money-total-costs");
    var netProfitOutput = document.getElementById("money-net-profit");
    var gpHourOutput = document.getElementById("money-gp-hour");
    var summary = document.getElementById("money-profit-summary");
    var moneyInputs = [lootInput, suppliesInput, lossesInput];
    var targetInput = document.getElementById("money-target-price");
    var bankInput = document.getElementById("money-bank-value");
    var sessionSource = document.getElementById("money-session-source");
    var ownSession = sessionSource.textContent;
    var goal = document.getElementById("money-goal");
    var goalStatus = document.getElementById("money-goal-status");
    var goalLink = document.getElementById("money-goal-link");
    var limits = JSON.parse(form.dataset.orderLimits || "{}");
    var minimum = Number(form.dataset.minimumB);
    var powers = { k: 3, m: 6, b: 9, t: 12 };
    var fullFormatter = new Intl.NumberFormat("en-US", {
      maximumFractionDigits: 0,
    });
    var compactFormatter = new Intl.NumberFormat("en-US", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 3,
    });

    function parseImpactNumber(input) {
      var rawValue = input.value.trim().toLowerCase();
      if (rawValue === "") return { value: null, empty: true, valid: true };

      rawValue = normalizeDecimal(rawValue);
      var match = rawValue.match(/^(?:\d+(?:\.\d+)?|\.\d+)([kmbt])?$/);
      if (!match) return { value: null, empty: false, valid: false };

      var suffix = match[1] || "";
      // Scale before converting to Number so 1.001M equals exactly 1001000 GP.
      var value = Number(suffix ? rawValue.slice(0, -1) + "e" + powers[suffix] : rawValue);
      var valid = Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;

      return { value: valid ? value : null, empty: false, valid: valid };
    }

    function parseSessionMinutes() {
      var rawValue = sessionInput.value.trim();
      if (rawValue === "") return { value: null, empty: true, valid: true };
      if (!/^\d+(?:\.\d+)?$/.test(rawValue)) {
        return { value: null, empty: false, valid: false };
      }

      var value = Number(rawValue);
      return {
        value: Number.isFinite(value) && value > 0 ? value : null,
        empty: false,
        valid: Number.isFinite(value) && value > 0,
      };
    }

    function formatCompactGp(value) {
      var absoluteValue = Math.abs(value);
      var units = [
        { threshold: 1000000000000, suffix: "T" },
        { threshold: 1000000000, suffix: "B" },
        { threshold: 1000000, suffix: "M" },
        { threshold: 1000, suffix: "K" },
      ];
      var unit = units.find(function (item) {
        return absoluteValue >= item.threshold;
      });
      var sign = value < 0 ? "-" : "";

      if (!unit) return sign + fullFormatter.format(Math.round(absoluteValue)) + " GP";
      return (
        sign +
        compactFormatter.format(absoluteValue / unit.threshold) +
        unit.suffix +
        " GP"
      );
    }

    function formatFullGp(value) {
      var roundedValue = Math.round(value);
      return fullFormatter.format(roundedValue) + " GP";
    }

    function setOutput(element, value) {
      var compactValue = formatCompactGp(value);
      var fullValue = formatFullGp(value);
      element.textContent = compactValue;
      element.setAttribute("aria-label", fullValue);
      element.title = fullValue;
    }

    function clearOutput(element) {
      element.textContent = "—";
      element.removeAttribute("aria-label");
      element.removeAttribute("title");
    }

    function setResultState(resultState, label, title, message) {
      result.classList.remove("is-positive", "is-neutral", "is-negative");
      result.classList.add("is-" + resultState);
      state.textContent = label;
      heading.textContent = title;
      summary.textContent = message;
    }

    function updateGoal(gpPerHour) {
      var target = parseImpactNumber(targetInput);
      var bank = parseImpactNumber(bankInput);
      var validTarget = target.empty || (Number.isSafeInteger(target.value) && target.value > 0);
      var validBank = bank.empty || Number.isSafeInteger(bank.value);
      targetInput.setAttribute("aria-invalid", String(!validTarget));
      bankInput.setAttribute("aria-invalid", String(!validBank));
      goalLink.hidden = true;
      goalLink.removeAttribute("href");
      goal.hidden = target.empty && bank.empty;
      if (goal.hidden) return;
      if (!validTarget || !validBank) {
        goalStatus.textContent = "Enter a positive upgrade price and a balance of zero or more in whole GP.";
        return;
      }
      if (target.empty || bank.empty) {
        goalStatus.textContent = "Enter both the upgrade price and the GP you have after this session.";
        return;
      }
      var gap = target.value - bank.value;
      if (gap <= 0) {
        goalStatus.textContent = gap === 0
          ? "Goal reached. You can pay for the upgrade now."
          : "Goal reached. You’ll have " + formatFullGp(-gap) + " left after the upgrade.";
        if (gap < 0) {
          goalLink.textContent = "Get an offer for my surplus";
          goalLink.href = "impact-gold.html#sell";
          goalLink.hidden = false;
        }
        return;
      }

      var hours = gap / gpPerHour;
      var timing = gpPerHour == null
        ? "Complete the session above to estimate time left."
        : "Use a profitable session to estimate time left.";
      if (gpPerHour > 0 && Number.isFinite(hours)) {
        timing = (hours < 0.01 ? "Under 0.01 hours" : "About " + compactFormatter.format(hours) + (hours === 1 ? " hour" : " hours")) +
          " left at this net rate.";
      }
      goalStatus.textContent = formatFullGp(gap) + " short. " + timing;
      // The storefront accepts B. Never round a shortfall into a larger order.
      var amount = gap / 1e9;
      if (amount >= minimum && amount <= limits.maximum && gap % (1e9 / 10 ** limits.decimals) === 0) {
        goalLink.textContent = "Check the price of " + amount + "B GP";
        goalLink.href = "impact-gold.html?amount=" + amount + "#server-quote-title";
      } else {
        goalLink.textContent = "View Impact prices" + (amount < minimum ? " (" + minimum + "B minimum)" : "");
        goalLink.href = "impact-gold.html#rates";
      }
      goalLink.hidden = false;
    }

    function updateProfitCalculator() {
      var session = parseSessionMinutes();
      var moneyValues = moneyInputs.map(parseImpactNumber);
      var hasInvalidMoney = moneyValues.some(function (item) {
        return !item.valid;
      });

      sessionInput.setAttribute("aria-invalid", String(!session.valid));
      moneyInputs.forEach(function (input, index) {
        input.setAttribute("aria-invalid", String(!moneyValues[index].valid));
      });

      if (!session.valid || hasInvalidMoney) {
        clearOutput(totalCostsOutput);
        clearOutput(netProfitOutput);
        clearOutput(gpHourOutput);
        updateGoal(null);
        setResultState(
          "negative",
          "CHECK THE VALUES",
          "Use a valid session and GP values",
          "Session length must be greater than zero. GP values must be non-negative numbers with an optional K, M, B or T suffix.",
        );
        return;
      }

      if (
        session.empty ||
        moneyValues.some(function (item) {
          return item.empty;
        })
      ) {
        clearOutput(totalCostsOutput);
        clearOutput(netProfitOutput);
        clearOutput(gpHourOutput);
        updateGoal(null);
        setResultState(
          "neutral",
          "READY TO CALCULATE",
          "Enter a completed session",
          "Enter a session length and values to calculate your result.",
        );
        return;
      }

      var lootValue = moneyValues[0].value;
      var supplies = moneyValues[1].value;
      var lossesAndFees = moneyValues[2].value;
      var totalCosts = supplies + lossesAndFees;
      var netProfit = lootValue - totalCosts;
      var gpPerHour = netProfit * (60 / session.value);

      if (
        !Number.isFinite(totalCosts) ||
        !Number.isFinite(netProfit) ||
        !Number.isFinite(gpPerHour)
      ) {
        clearOutput(totalCostsOutput);
        clearOutput(netProfitOutput);
        clearOutput(gpHourOutput);
        updateGoal(null);
        setResultState(
          "negative",
          "CHECK THE VALUES",
          "The result is too large",
          "Reduce the entered values and try again.",
        );
        return;
      }

      setOutput(totalCostsOutput, totalCosts);
      setOutput(netProfitOutput, netProfit);
      setOutput(gpHourOutput, gpPerHour);
      updateGoal(gpPerHour);

      if (netProfit > 0) {
        setResultState(
          "positive",
          "POSITIVE SESSION",
          "The session finished in profit",
          "Your estimated net result is " +
            formatCompactGp(netProfit) +
            " (" +
            formatFullGp(netProfit) +
            "), or approximately " +
            formatCompactGp(gpPerHour) +
            " per hour (" +
            formatFullGp(gpPerHour) +
            " per hour).",
        );
      } else if (netProfit < 0) {
        setResultState(
          "negative",
          "NEGATIVE SESSION",
          "The session finished at a loss",
          "This session lost approximately " +
            formatCompactGp(Math.abs(netProfit)) +
            " (" +
            formatFullGp(Math.abs(netProfit)) +
            ") after supplies and other costs. The hourly equivalent is " +
            formatCompactGp(gpPerHour) +
            ".",
        );
      } else {
        setResultState(
          "neutral",
          "BREAK-EVEN SESSION",
          "The session broke even",
          "Loot value and total costs were equal. The estimated net result is 0 GP.",
        );
      }
    }

    document.querySelectorAll("[data-impact-session]").forEach(function (button) {
      button.hidden = false;
      button.addEventListener("click", function () {
        var session = button.dataset.impactSession.split(" ");
        [sessionInput, lootInput, suppliesInput, lossesInput].forEach(function (input, index) {
          input.value = session[index];
        });
        sessionSource.textContent = "Example · " + button.closest("article").querySelector("h3").textContent;
        updateProfitCalculator();
        document.getElementById("profit-calculator").scrollIntoView();
        document.getElementById("profit-calculator-title").focus({ preventScroll: true });
      });
    });
    form.addEventListener("input", function (event) {
      if (event.target === sessionInput || moneyInputs.includes(event.target)) {
        sessionSource.textContent = ownSession;
      }
      updateProfitCalculator();
    });
    form.addEventListener("submit", function (event) {
      event.preventDefault();
    });
    form.addEventListener("reset", function () {
      sessionSource.textContent = ownSession;
      window.requestAnimationFrame(updateProfitCalculator);
    });

    updateProfitCalculator();
    form.parentElement.hidden = false;
  }

  function initImpactSlayerTierHelper() {
    var form = document.getElementById("slayer-tier-helper");
    if (!form) return;

    var levelInput = document.getElementById("slayer-current-level");
    var result = document.getElementById("slayer-tier-result");
    if (!levelInput || !result) return;

    var numberFormatter = new Intl.NumberFormat("en-US");

    function showDefaultResult() {
      levelInput.setAttribute("aria-invalid", "false");
      result.classList.remove("is-error", "is-result");
      result.textContent =
        "Enter your current level to see the active tier, point payout and next unlock.";
    }

    function updateTierResult() {
      var rawValue = levelInput.value.trim();
      var isInteger = /^\d+$/.test(rawValue);
      var level = isInteger ? Number(rawValue) : NaN;
      var isValid =
        isInteger &&
        Number.isInteger(level) &&
        level >= 1 &&
        level <= 99;

      levelInput.setAttribute("aria-invalid", String(!isValid));
      result.classList.toggle("is-error", !isValid);
      result.classList.toggle("is-result", isValid);

      if (!isValid) {
        result.textContent =
          "Enter a whole Slayer level from 1 through 99.";
        return;
      }

      var tier = impactSlayerTaskTiers.find(function (item) {
        return level >= item.min && level <= item.max;
      });

      if (!tier) {
        result.textContent =
          "The entered level does not match a documented Slayer tier.";
        return;
      }

      result.textContent =
        "At level " +
        level +
        ", you are in the " +
        tier.name +
        " task tier. " +
        tier.name +
        " tasks award " +
        numberFormatter.format(tier.points) +
        " Slayer points per completion. " +
        tier.next +
        " " +
        tier.note;
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      updateTierResult();
    });
    levelInput.addEventListener("input", function () {
      if (!levelInput.value && !levelInput.validity.badInput) showDefaultResult();
      else updateTierResult();
    });
    form.addEventListener("reset", function () {
      window.requestAnimationFrame(showDefaultResult);
    });

    showDefaultResult();
    form.parentElement.hidden = false;
  }

  function initImpactSlayerDirectory() {
    var form = document.getElementById("slayer-directory-filters");
    if (!form) return;

    var searchInput = document.getElementById("slayer-monster-search");
    var levelFilter = document.getElementById("slayer-directory-level");
    var riskFilter = document.getElementById("slayer-risk-filter");
    var barrageFilter = document.getElementById("slayer-barrage-filter");
    var bossFilter = document.getElementById("slayer-boss-filter");
    var tableWrap = document.getElementById("slayer-directory-table-wrap");
    var count = document.getElementById("slayer-directory-count");
    var emptyState = document.getElementById("slayer-directory-empty");
    var rows = Array.prototype.slice.call(
      document.querySelectorAll("#slayer-directory-body tr"),
    );

    if (
      !searchInput ||
      !riskFilter ||
      !barrageFilter ||
      !bossFilter ||
      !tableWrap ||
      !count ||
      !emptyState ||
      !rows.length
    ) {
      return;
    }

    function selectedTier() {
      var checked = form.querySelector(
        'input[name="slayer-tier-filter"]:checked',
      );
      return checked ? checked.value : "all";
    }

    function updateDirectory() {
      var query = searchInput.value.trim().toLowerCase();
      var validLevel = levelFilter.validity.valid;
      levelFilter.setAttribute("aria-invalid", String(!validLevel));
      var tier = selectedTier();
      var risk = riskFilter.value;
      var requiresBarrage = barrageFilter.checked;
      var requiresBoss = bossFilter.checked;
      var visibleCount = 0;

      rows.forEach(function (row) {
        var matchesSearch =
          !query || (row.dataset.search || "").indexOf(query) !== -1;
        var matchesTier = validLevel && (tier === "all" || row.dataset.tier === tier);
        var matchesRisk = risk === "all" || row.dataset.risk === risk;
        var matchesBarrage =
          !requiresBarrage || row.dataset.barrage === "true";
        var matchesBoss = !requiresBoss || row.dataset.boss === "true";
        var matches =
          matchesSearch &&
          matchesTier &&
          matchesRisk &&
          matchesBarrage &&
          matchesBoss;

        row.hidden = !matches;
        if (matches) visibleCount += 1;
      });

      tableWrap.hidden = visibleCount === 0;
      emptyState.hidden = visibleCount !== 0;
      count.textContent = !validLevel ? "Enter a whole Slayer level from 1 to 99." :
        visibleCount === 1
          ? "1 verified task or route entry shown."
          : visibleCount + " verified task or route entries shown.";
    }

    form.hidden = false;
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      updateDirectory();
    });
    searchInput.addEventListener("input", updateDirectory);
    levelFilter.addEventListener("input", function () {
      var level = levelFilter.valueAsNumber;
      var tier = impactSlayerTaskTiers.find(function (entry) {
        return level >= entry.min && level <= entry.max;
      });
      form.elements.namedItem("slayer-tier-filter").value = tier ? tier.key : "all";
      updateDirectory();
    });
    form.addEventListener("change", function (event) {
      if (event.target.name === "slayer-tier-filter") levelFilter.value = "";
      if (event.target !== searchInput) updateDirectory();
    });
    form.addEventListener("reset", function () {
      window.requestAnimationFrame(updateDirectory);
    });

    updateDirectory();
  }

  function initImpactHunterPlanner() {
    var form = document.getElementById("hunter-level-planner");
    if (!form) return;

    var levelInput = document.getElementById("hunter-current-level");
    var result = document.getElementById("hunter-planner-result");
    if (!levelInput || !result) return;

    function showDefaultResult() {
      levelInput.setAttribute("aria-invalid", "false");
      result.classList.remove("is-error", "is-result");
      result.textContent =
        "Enter your level to see the recommended creature, trap limit, location, risk and next unlock.";
    }

    function selectedPreference() {
      var selected = form.querySelector(
        'input[name="hunter-route-preference"]:checked',
      );
      return selected ? selected.value : "avoid-wilderness";
    }

    function nextDocumentedChange(level, stage, trapLimit) {
      var events = [];
      var nextStage = impactHunterData.stages.find(function (item) {
        return item.min > stage.min;
      });
      var nextTrapLimit = impactHunterData.trapLimits.find(function (item) {
        return item.min > trapLimit.min;
      });

      if (nextStage) {
        events.push({
          level: nextStage.min,
          text:
            nextStage.min === 73
              ? "the Wilderness or Hunter Island route decision"
              : "the next recommended creature",
        });
      }
      if (nextTrapLimit) {
        events.push({
          level: nextTrapLimit.min,
          text:
            nextTrapLimit.count +
            " active " +
            (nextTrapLimit.count === 1 ? "trap" : "traps"),
        });
      }

      events.sort(function (a, b) {
        return a.level - b.level;
      });
      if (!events.length) return null;

      var nextLevel = events[0].level;
      var sameLevelEvents = events.filter(function (event) {
        return event.level === nextLevel;
      });
      return {
        level: nextLevel,
        remaining: nextLevel - level,
        text: sameLevelEvents
          .map(function (event) {
            return event.text;
          })
          .join(" and "),
      };
    }

    function updatePlanner() {
      var rawValue = levelInput.value.trim();
      var isInteger = /^\d+$/.test(rawValue);
      var level = isInteger ? Number(rawValue) : NaN;
      var isValid =
        isInteger &&
        Number.isInteger(level) &&
        level >= 1 &&
        level <= 99;

      levelInput.setAttribute("aria-invalid", String(!isValid));
      result.classList.toggle("is-error", !isValid);
      result.classList.toggle("is-result", isValid);

      if (!isValid) {
        result.textContent =
          "Enter a whole Hunter level from 1 through 99.";
        return;
      }

      var stage = impactHunterData.stages.find(function (item) {
        return level >= item.min && level <= item.max;
      });
      var trapLimit = impactHunterData.trapLimits.find(function (item) {
        return level >= item.min && level <= item.max;
      });

      if (!stage || !trapLimit) {
        result.textContent =
          "The entered level does not match the documented Hunter route.";
        return;
      }

      var method = stage.alternatives
        ? stage.alternatives[selectedPreference()]
        : stage;
      var nextChange = nextDocumentedChange(level, stage, trapLimit);
      var trapLabel =
        trapLimit.count +
        " " +
        method.trap +
        (trapLimit.count === 1 ? "" : "s");
      var nextText;

      if (nextChange) {
        nextText =
          " Next change: " +
          nextChange.text +
          " at level " +
          nextChange.level +
          " (" +
          nextChange.remaining +
          " " +
          (nextChange.remaining === 1 ? "level" : "levels") +
          " remaining).";
      } else if (level === 99) {
        nextText = " The documented 1–99 route is complete.";
      } else {
        nextText =
          " No further creature or trap unlock appears in the documented 1–99 route.";
      }

      result.textContent =
        "At level " +
        level +
        ", train " +
        method.creature +
        " at " +
        method.location +
        " using up to " +
        trapLabel +
        ". " +
        method.access +
        " Risk: " +
        method.risk +
        "." +
        nextText;
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      updatePlanner();
    });
    form.addEventListener("change", function () {
      if (levelInput.value.trim() !== "") updatePlanner();
    });
    levelInput.addEventListener("input", function () {
      if (levelInput.value.trim() === "") showDefaultResult();
    });
    form.addEventListener("reset", function () {
      window.requestAnimationFrame(showDefaultResult);
    });

    showDefaultResult();
    form.hidden = false;
  }

  function initImpactThievingPlanner() {
    var form = document.getElementById("thieving-level-planner");
    if (!form) return;

    var levelInput = document.getElementById("thieving-current-level");
    var result = document.getElementById("thieving-planner-result");
    if (!levelInput || !result) return;

    function showDefaultResult() {
      levelInput.setAttribute("aria-invalid", "false");
      result.classList.remove("is-error", "is-result");
      result.textContent =
        "Enter your level to see the recommended target, action, location, travel route and next unlock.";
    }

    function selectedPreference() {
      var selected = form.querySelector(
        'input[name="thieving-route-preference"]:checked',
      );
      return selected ? selected.value : "both";
    }

    function addResultLink(section, label) {
      var link = document.createElement("a");
      link.href = "#" + section;
      link.textContent = label;
      result.appendChild(document.createTextNode(" "));
      result.appendChild(link);
    }

    function updatePlanner() {
      var rawValue = levelInput.value.trim();
      var isInteger = /^\d+$/.test(rawValue);
      var level = isInteger ? Number(rawValue) : NaN;
      var isValid =
        isInteger &&
        Number.isInteger(level) &&
        level >= 1 &&
        level <= 99;

      levelInput.setAttribute("aria-invalid", String(!isValid));
      result.classList.toggle("is-error", !isValid);
      result.classList.toggle("is-result", isValid);

      if (!isValid) {
        result.textContent =
          "Enter a whole Thieving level from 1 through 99.";
        return;
      }

      var stage = impactThievingData.stages.find(function (item) {
        return level >= item.minLevel && level <= item.maxLevel;
      });
      if (!stage) {
        result.textContent =
          "The entered level does not match the documented Thieving route.";
        return;
      }

      var nextStage = impactThievingData.stages.find(function (item) {
        return item.minLevel > stage.minLevel;
      });
      var nextText = "";
      if (nextStage) {
        var remaining = nextStage.minLevel - level;
        var nextTarget = nextStage.alternatives
          ? "the end-stall or Arvel choice"
          : nextStage.target;
        nextText =
          " " +
          (remaining === 1 ? "1 level remains" : remaining + " levels remain") +
          " until " +
          nextTarget +
          " unlocks at level " +
          nextStage.minLevel +
          ".";
      } else if (level === 99) {
        nextText = " The documented 1–99 route is complete.";
      } else {
        nextText =
          " No further target unlock appears in the documented 1–99 route.";
      }

      result.textContent = "";
      if (stage.alternatives) {
        var preference = selectedPreference();
        if (preference === "both") {
          result.textContent =
            "At level " +
            level +
            ", choose either the end stall at Home or pickpocket Arvel beside the stalls. The official guide presents this as a preference choice and publishes no comparative rate." +
            nextText;
          addResultLink("arvel", "Compare the level-85 routes.");
        } else {
          var method = stage.alternatives[preference];
          var methodTarget =
            method.target === "Arvel" ? method.target : "the " + method.target;
          result.textContent =
            "At level " +
            level +
            ", " +
            method.action.toLowerCase() +
            " " +
            methodTarget +
            " at " +
            method.location +
            ". " +
            method.access +
            nextText;
          addResultLink(method.section, "View this method.");
        }
        return;
      }

      var alternativeText =
        stage.alternative && level >= stage.alternative.minLevel
          ? " " + stage.alternative.text
          : "";
      var stageTarget =
        stage.target === "Arvel" ? stage.target : "the " + stage.target;
      result.textContent =
        "At level " +
        level +
        ", " +
        stage.action.toLowerCase() +
        " " +
        stageTarget +
        " at " +
        stage.location +
        ". " +
        stage.access +
        alternativeText +
        nextText;
      addResultLink(stage.section, "View this stage.");
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      updatePlanner();
    });
    form.addEventListener("change", function () {
      if (levelInput.value.trim() !== "") updatePlanner();
    });
    levelInput.addEventListener("input", function () {
      if (levelInput.value.trim() === "") showDefaultResult();
    });
    form.addEventListener("reset", function () {
      window.requestAnimationFrame(showDefaultResult);
    });

    showDefaultResult();
    form.hidden = false;
  }

  function initCompactHeaderMenu() {
    document.querySelectorAll(".site-header").forEach(function (header, index) {
      var inner = header.querySelector(".header__inner");
      var navigation = header.querySelector(".nav");
      if (!inner || !navigation) return;

      var menuToggle = header.querySelector(".site-menu-toggle");
      if (!menuToggle) return;
      var disclosure = menuToggle.closest(".nav-disclosure");

      function setMenuOpen(isOpen, returnFocus) {
        if (disclosure) disclosure.open = isOpen;
        menuToggle.setAttribute("aria-expanded", String(isOpen));
        menuToggle.setAttribute(
          "aria-label",
          isOpen
            ? (isSpanish ? "Menú: cerrar navegación" : "Menu: close navigation")
            : (isSpanish ? "Menú: abrir navegación" : "Menu: open navigation"),
        );
        navigation.classList.toggle("is-open", isOpen);
        header.classList.toggle("is-menu-open", isOpen);
        if (!isOpen && returnFocus) menuToggle.focus();
      }

      // Preserve a menu opened before this script finished loading.
      setMenuOpen(Boolean(disclosure?.open), false);
      menuToggle.addEventListener("click", function (event) {
        event.preventDefault();
        var opening = menuToggle.getAttribute("aria-expanded") !== "true";
        setMenuOpen(opening, false);
        // The generated toggle follows the navigation links in DOM order.
        if (opening && event.detail === 0) navigation.querySelector("a[href]")?.focus();
      });

      navigation.addEventListener("focusout", function (event) {
        if (event.relatedTarget && !navigation.contains(event.relatedTarget) && event.relatedTarget !== menuToggle) {
          setMenuOpen(false, false);
        }
      });

      navigation.querySelectorAll("a").forEach(function (link) {
        link.addEventListener("click", function () {
          setMenuOpen(false, false);
        });
      });

      document.addEventListener("keydown", function (event) {
        if (
          event.key === "Escape" &&
          menuToggle.getAttribute("aria-expanded") === "true"
        ) {
          setMenuOpen(false, true);
        }
      });

      document.addEventListener("click", function (event) {
        if (
          menuToggle.getAttribute("aria-expanded") === "true" &&
          !menuToggle.contains(event.target) &&
          !navigation.contains(event.target)
        ) {
          setMenuOpen(false, false);
        }
      });

      window.matchMedia("(max-width: 980px)").addEventListener("change", function (event) {
        if (!event.matches && menuToggle.getAttribute("aria-expanded") === "true") setMenuOpen(false, false);
      });
    });
  }

  function initRoatCommandDirectory() {
    var directory = document.querySelector("[data-roat-command-directory]");
    var controls = document.querySelector("[data-roat-command-controls]");
    var searchInput = document.querySelector("[data-roat-command-search]");
    var categorySelect = document.querySelector("[data-roat-command-category]");
    var countOutput = document.querySelector("[data-roat-command-count]");
    var emptyState = document.querySelector("[data-roat-command-empty]");
    if (
      !directory ||
      !controls ||
      !searchInput ||
      !categorySelect ||
      !countOutput ||
      !emptyState
    ) {
      return;
    }

    var rows = Array.from(directory.querySelectorAll("tbody tr"));
    if (!rows.length) return;

    function normalize(value) {
      return String(value || "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
    }

    function updateDirectory() {
      var query = normalize(searchInput.value);
      var category = categorySelect.value;
      var visibleCount = 0;

      rows.forEach(function (row) {
        var categories = normalize(row.getAttribute("data-command-category"))
          .split(" ")
          .filter(Boolean);
        var matchesCategory =
          category === "all" || categories.indexOf(category) !== -1;
        var matchesQuery = !query || normalize(row.textContent).includes(query);
        var isVisible = matchesCategory && matchesQuery;
        row.hidden = !isVisible;
        if (isVisible) visibleCount += 1;
      });

      countOutput.textContent =
        visibleCount === 1
          ? "Showing 1 command"
          : "Showing " + visibleCount + " commands";
      emptyState.hidden = visibleCount !== 0;
    }

    searchInput.addEventListener("input", updateDirectory);
    categorySelect.addEventListener("change", updateDirectory);
    searchInput.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && searchInput.value) {
        searchInput.value = "";
        updateDirectory();
      }
    });

    controls.hidden = false;
    updateDirectory();
  }

  function initRoatMoneyMakingGuide() {
    var finder = document.querySelector("[data-roat-money-finder]");
    var dataElement = document.getElementById("roat-money-methods");
    if (finder && dataElement) {
      var controls = finder.querySelector("[data-roat-money-finder-controls]");
      var results = finder.querySelector("[data-roat-money-results]");
      var emptyState = finder.querySelector("[data-roat-money-empty]");
      var filters = Array.from(finder.querySelectorAll("[data-money-filter]"));
      var methods = [];

      try {
        methods = JSON.parse(dataElement.textContent);
      } catch (error) {
        methods = [];
      }

      function escapeText(value) {
        return String(value)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#039;");
      }

      function getFilter(name) {
        var input = finder.querySelector('[data-money-filter="' + name + '"]');
        return input ? input.value : "";
      }

      function matchesRisk(method, preference) {
        if (preference === "avoid") return method.risk.indexOf("avoid") !== -1;
        if (preference === "some") {
          return method.risk.indexOf("avoid") !== -1 || method.risk.indexOf("some") !== -1;
        }
        return method.risk.indexOf("high") !== -1;
      }

      function matchesAttention(method, preference) {
        var allowed =
          preference === "low"
            ? ["low"]
            : preference === "medium"
              ? ["low", "medium"]
              : ["low", "medium", "high"];
        return method.attention.some(function (value) {
          return allowed.indexOf(value) !== -1;
        });
      }

      function renderFinder() {
        if (!methods.length || !results || !emptyState) return;
        var stage = getFilter("stage");
        var risk = getFilter("risk");
        var attention = getFilter("attention");
        var access = getFilter("access");
        var activity = getFilter("activity");
        var matches = methods
          .filter(function (method) {
            var stageMatch = method.stage.indexOf(stage) !== -1;
            var riskMatch = matchesRisk(method, risk);
            var attentionMatch = matchesAttention(method, attention);
            var accessMatch =
              access === "any" ||
              access === "royal" ||
              (access === "none" && method.access !== "royal");
            var activityMatch = activity === "any" || method.category === activity;
            return stageMatch && riskMatch && attentionMatch && accessMatch && activityMatch;
          });

        results.innerHTML = matches
          .map(function (method) {
            var estimate = document.querySelector('[data-roat-estimate="' + method.id + '"]');
            var model = estimate && estimate.querySelector(".roat-model-net");
            return (
              "<article>" +
              (model ? '<p class="roat-method-finder__match">WIKI MODEL</p>' :
                '<p class="roat-method-finder__match">MATCHED ROUTE</p>') +
              "<h3>" +
              escapeText(method.name) +
              "</h3>" +
              (model ? model.outerHTML : "") +
              "<p>" +
              escapeText(method.why) +
              "</p>" +
              '<dl class="roat-method-finder__facts"><div><dt>Requirement</dt><dd>' +
              escapeText(method.requirement) +
              "</dd></div><div><dt>Main risk</dt><dd>" +
              escapeText(method.riskText) +
              "</dd></div></dl>" +
              '<a href="#' +
              escapeText(method.sectionId) +
              '">Review ' +
              escapeText(method.name) +
              "</a>" +
              "</article>"
            );
          })
          .join("");
        results.hidden = matches.length === 0;
        emptyState.hidden = matches.length !== 0;
      }

      if (controls && results && emptyState && filters.length) {
        filters.forEach(function (input) {
          input.addEventListener("change", renderFinder);
        });
        controls.hidden = false;
        renderFinder();
      }
    }

    var calculator = document.querySelector("[data-roat-money-calculator]");
    if (!calculator) return;

    var result = calculator.parentElement.querySelector("[data-roat-calc-result]");
    var state = result && result.querySelector("[data-roat-calc-state]");
    var summary = result && result.querySelector("[data-roat-calc-summary]");
    var fields = {
      minutes: calculator.querySelector('[data-roat-calc="minutes"]'),
      gross: calculator.querySelector('[data-roat-calc="gross"]'),
      supplies: calculator.querySelector('[data-roat-calc="supplies"]'),
      charges: calculator.querySelector('[data-roat-calc="charges"]'),
      scrolls: calculator.querySelector('[data-roat-calc="scrolls"]'),
      fees: calculator.querySelector('[data-roat-calc="fees"]'),
      deaths: calculator.querySelector('[data-roat-calc="deaths"]'),
      lossPerDeath: calculator.querySelector('[data-roat-calc="lossPerDeath"]'),
      other: calculator.querySelector('[data-roat-calc="other"]'),
    };
    var outputs = {
      gross: result && result.querySelector('[data-roat-calc-output="gross"]'),
      costs: result && result.querySelector('[data-roat-calc-output="costs"]'),
      deathLoss: result && result.querySelector('[data-roat-calc-output="deathLoss"]'),
      net: result && result.querySelector('[data-roat-calc-output="net"]'),
      hourly: result && result.querySelector('[data-roat-calc-output="hourly"]'),
    };

    if (
      !result ||
      !state ||
      !summary ||
      Object.keys(fields).some(function (key) {
        return !fields[key];
      }) ||
      Object.keys(outputs).some(function (key) {
        return !outputs[key];
      })
    ) {
      return;
    }

    result.setAttribute("aria-atomic", "true");
    var powers = { k: 3, m: 6, b: 9 };
    var compactFormatter = new Intl.NumberFormat("en-US", {
      maximumFractionDigits: 2,
    });
    var fullFormatter = new Intl.NumberFormat("en-US", {
      maximumFractionDigits: 0,
    });

    function parseMoney(input, required, positive, allowSuffix) {
      var rawValue = input.value.trim().toLowerCase();
      if (!rawValue) {
        return required
          ? { valid: false, empty: true, value: null }
          : { valid: true, empty: true, value: 0 };
      }
      rawValue = normalizeDecimal(rawValue);
      if (input === fields.deaths && !/^\d+$/.test(rawValue)) {
        return { valid: false, empty: false, value: null };
      }
      var match = rawValue.match(
        allowSuffix === false
          ? /^(?:\d+(?:\.\d+)?|\.\d+)$/
          : /^(?:\d+(?:\.\d+)?|\.\d+)([kmb])?$/,
      );
      if (!match) return { valid: false, empty: false, value: null };
      var suffix = allowSuffix === false ? "" : match[1] || "";
      // Parse the scaled decimal once to avoid classifying a tie as a loss.
      var value = Number(suffix ? rawValue.slice(0, -1) + "e" + powers[suffix] : rawValue);
      var valid =
        Number.isFinite(value) &&
        value >= 0 &&
        (!positive || value > 0) &&
        value <= Number.MAX_SAFE_INTEGER;
      return { valid: valid, empty: false, value: valid ? value : null };
    }

    function formatPkp(value) {
      var absolute = Math.abs(value);
      var sign = value < 0 ? "-" : "";
      var scale =
        absolute >= 1000000000
          ? { value: 1000000000, suffix: "B" }
          : absolute >= 1000000
            ? { value: 1000000, suffix: "M" }
            : absolute >= 1000
              ? { value: 1000, suffix: "K" }
              : null;
      // Keep whole-point model results exact when a two-decimal suffix would round them.
      if (scale && Number.isInteger(absolute) && absolute % (scale.value / 100)) {
        return sign + fullFormatter.format(absolute) + " PKP";
      }
      return scale
        ? sign + compactFormatter.format(absolute / scale.value) + scale.suffix + " PKP"
        : sign + fullFormatter.format(Math.round(absolute)) + " PKP";
    }

    function setCalculatorState(type, label, message) {
      result.classList.remove("is-positive", "is-neutral", "is-negative");
      result.classList.add("is-" + type);
      state.textContent = label;
      summary.textContent = message;
    }

    function clearCalculator() {
      Object.keys(outputs).forEach(function (key) {
        outputs[key].textContent = "—";
      });
    }

    function updateCalculator() {
      var values = {
        minutes: parseMoney(fields.minutes, true, true, false),
        gross: parseMoney(fields.gross, true, false),
        supplies: parseMoney(fields.supplies, false, false),
        charges: parseMoney(fields.charges, false, false),
        scrolls: parseMoney(fields.scrolls, false, false),
        fees: parseMoney(fields.fees, false, false),
        deaths: parseMoney(fields.deaths, false, false, false),
        lossPerDeath: parseMoney(fields.lossPerDeath, false, false),
        other: parseMoney(fields.other, false, false),
      };

      Object.keys(fields).forEach(function (key) {
        fields[key].setAttribute("aria-invalid", String(!values[key].valid));
      });

      if (
        Object.keys(values).some(function (key) {
          return !values[key].valid;
        })
      ) {
        clearCalculator();
        setCalculatorState(
          "negative",
          "CHECK THE VALUES",
          "Use non-negative numbers without thousands separators. Enter a whole death count and a positive session duration. PKP fields accept K, M or B.",
        );
        return;
      }

      var deathLoss = values.deaths.value * values.lossPerDeath.value;
      var totalCosts =
        values.supplies.value +
        values.charges.value +
        values.scrolls.value +
        values.fees.value +
        deathLoss +
        values.other.value;
      var netSession = values.gross.value - totalCosts;
      var netPerHour = netSession * (60 / values.minutes.value);

      if (
        !Number.isFinite(deathLoss) ||
        !Number.isFinite(totalCosts) ||
        !Number.isFinite(netSession) ||
        !Number.isFinite(netPerHour)
      ) {
        clearCalculator();
        setCalculatorState(
          "negative",
          "CHECK THE VALUES",
          "The result is too large. Reduce the entered values and try again.",
        );
        return;
      }

      outputs.gross.textContent = formatPkp(values.gross.value);
      outputs.costs.textContent = formatPkp(totalCosts);
      outputs.deathLoss.textContent = formatPkp(deathLoss);
      outputs.net.textContent = formatPkp(netSession);
      outputs.hourly.textContent = formatPkp(netPerHour);

      if (netSession > 0) {
        setCalculatorState(
          "positive",
          "POSITIVE SESSION",
          "Gross value exceeded the entered costs. Compare several sessions before treating this hourly result as typical.",
        );
      } else if (netSession < 0) {
        setCalculatorState(
          "negative",
          "NEGATIVE SESSION",
          "Entered costs exceeded gross value. Review risk, interruptions and operating costs before repeating the method.",
        );
      } else {
        setCalculatorState(
          "neutral",
          "BREAK EVEN",
          "Gross session value and total costs are equal.",
        );
      }
    }

    Object.keys(fields).forEach(function (key) {
      fields[key].addEventListener("input", updateCalculator);
    });
    calculator.addEventListener("submit", function (event) {
      event.preventDefault();
      updateCalculator();
    });
    calculator.addEventListener("reset", function () {
      window.requestAnimationFrame(function () {
        Object.keys(fields).forEach(function (key) {
          fields[key].setAttribute("aria-invalid", "false");
        });
        clearCalculator();
        setCalculatorState(
          "neutral",
          "READY TO CALCULATE",
          "Enter a session length and gross value; blank cost fields count as zero.",
        );
      });
    });
    calculator.parentElement.hidden = false;
  }

  function initRoatDonatorRankFinder() {
    var finder = document.querySelector("[data-roat-rank-finder]");
    var dataElement = document.getElementById("roat-donator-rank-data");
    if (!finder || !dataElement) return;

    var checkboxes = Array.from(
      finder.querySelectorAll('input[type="checkbox"]'),
    );
    var result = finder.querySelector("[data-roat-rank-result]");
    var reset = finder.querySelector("[data-roat-rank-reset]");
    var ranks;

    try {
      ranks = JSON.parse(dataElement.textContent);
    } catch (error) {
      return;
    }

    if (!Array.isArray(ranks) || !result) return;

    function escapeRankText(value) {
      return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
    }

    function selectedPriorities() {
      return checkboxes
        .filter(function (checkbox) {
          return checkbox.checked;
        })
        .map(function (checkbox) {
          return {
            id: checkbox.value,
            label: checkbox.parentElement.textContent.trim(),
          };
        });
    }

    function rankMatches(rank, priorities) {
      return priorities.every(function (priority) {
        return Boolean(
          rank.priorities &&
            Object.prototype.hasOwnProperty.call(
              rank.priorities,
              priority.id,
            ),
        );
      });
    }

    function renderRank(rank, priorities, heading) {
      var reasons = priorities
        .map(function (priority) {
          return (
            "<li><strong>" +
            escapeRankText(priority.label) +
            ":</strong> " +
            escapeRankText(rank.priorities[priority.id]) +
            "</li>"
          );
        })
        .join("");

      return (
        "<div class=\"roat-rank-finder__recommendation\">" +
        "<h3>" +
        escapeRankText(heading) +
        ": " +
        escapeRankText(rank.name) +
        "</h3><p>" +
        escapeRankText(rank.summary) +
        "</p><ul>" +
        reasons +
        "</ul><a href=\"#" +
        escapeRankText(rank.sectionId) +
        "\">View " +
        escapeRankText(rank.name) +
        " details</a></div>"
      );
    }

    function updateFinder() {
      var priorities = selectedPriorities();
      finder.dataset.matchedRank = "";
      if (!priorities.length) {
        result.innerHTML =
          "<p>Select one or more priorities to compare the verified cumulative benefits.</p>";
        return;
      }

      var matchIndex = ranks.findIndex(function (rank) {
        return rankMatches(rank, priorities);
      });

      if (matchIndex < 0) {
        result.innerHTML =
          "<p>No single rank matches every selected priority. Review Royal and Divine benefits below.</p>";
        return;
      }

      var recommendation = ranks[matchIndex];
      finder.dataset.matchedRank = recommendation.id;
      var alternative = ranks[matchIndex + 1];
      var output = renderRank(
        recommendation,
        priorities,
        "Lowest matching rank",
      );

      if (alternative) {
        output += renderRank(
          alternative,
          priorities,
          "One tier higher",
        );
      } else {
        output +=
          '<p class="roat-rank-finder__highest">Divine Donator is the highest current rank, so there is no higher alternative.</p>';
      }

      result.innerHTML = output;
    }

    checkboxes.forEach(function (checkbox) {
      checkbox.addEventListener("change", updateFinder);
    });

    if (reset) {
      reset.addEventListener("click", function () {
        checkboxes.forEach(function (checkbox) {
          checkbox.checked = false;
        });
        updateFinder();
      });
    }
    updateFinder();
    finder.querySelector("[data-guide-tool]").hidden = false;
  }

  function initPageEnhancements() {
    initLanguageSwitcher();
    initImpactRankCalculator();
    initImpactProfitCalculator();
    initImpactSlayerTierHelper();
    initImpactSlayerDirectory();
    initImpactHunterPlanner();
    initImpactThievingPlanner();
    initCompactHeaderMenu();
    initRoatCommandDirectory();
    initRoatMoneyMakingGuide();
    initRoatDonatorRankFinder();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initPageEnhancements);
  } else {
    initPageEnhancements();
  }
})();
