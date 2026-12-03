/** @param {HTMLFormElement} form */
function validateCartQuantities(form) {
  const inputs = Array.from(
    form.querySelectorAll("[data-quantity-variant]"),
  ).filter((input) => input instanceof HTMLInputElement);
  for (const input of inputs) {
    const variant = input.dataset.quantityVariant;
    const total = inputs
      .filter((other) => other.dataset.quantityVariant === variant)
      .reduce((sum, other) => sum + (other.valueAsNumber || 0), 0);
    const minimum = Number(input.dataset.quantityMinimum);
    const increment = Number(input.dataset.quantityIncrement);
    const limit = input.dataset.quantityLimit;
    let error = "";
    if (limit !== undefined && limit !== "") {
      const maximum = Number(limit);
      input.max = String(
        Math.max(0, maximum - total + (input.valueAsNumber || 0)),
      );
      if (total > maximum) error = input.dataset.quantityLimitError ?? "";
    }
    if (total > 0 && (total < minimum || total % increment !== 0)) {
      error = input.dataset.quantityRuleError ?? "";
    }
    input.setCustomValidity(error);
  }
}

document.addEventListener("input", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  if (!input.matches("[data-quantity-variant]")) return;
  if (input.form) validateCartQuantities(input.form);
});

document.addEventListener("click", (event) => {
  const button = event.target;
  if (!(button instanceof HTMLButtonElement) || !button.hasAttribute("data-quantity-step")) return;

  const quantity = button.closest("[data-product-quantity]");
  const input = quantity?.querySelector('input[type="number"]');
  if (!(input instanceof HTMLInputElement) || input.disabled) return;

  const previousValue = input.value;
  if (button.dataset.quantityStep === "up") {
    input.stepUp();
  } else {
    input.stepDown();
  }

  if (input.value === previousValue) return;
  const status = quantity?.querySelector("output");
  if (status) status.value = input.value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
});

document.addEventListener("submit", (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  if (!form.matches("[data-cart-quantity-form]")) return;
  validateCartQuantities(form);
  if (!form.reportValidity()) event.preventDefault();
});

document.addEventListener("submit", (event) => {
  const form = event.target;
  if (event.defaultPrevented || !(form instanceof HTMLFormElement)) return;

  if (form.querySelector('[data-product-add][aria-busy="true"]')) {
    event.preventDefault();
    return;
  }

  const button = event.submitter;
  if (button instanceof HTMLButtonElement && button.matches("[data-product-add]")) {
    button.setAttribute("aria-busy", "true");
  }
});

window.addEventListener("pageshow", () => {
  for (const button of document.querySelectorAll('[data-product-add][aria-busy="true"]')) {
    button.removeAttribute("aria-busy");
  }
});

// Nonvisual marker for checking that the storefront script ran.
document.documentElement.dataset.themeAssets = "loaded";

const headerBreakpoint = getComputedStyle(document.documentElement).getPropertyValue("--breakpoint-large").trim();
const mobileHeader = window.matchMedia(`(max-width: ${headerBreakpoint})`);
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
/** @type {WeakSet<Element>} */
const initializedHeaders = new WeakSet();

/** @param {HTMLElement} menu */
function initializeHeaderHighlight(menu) {
  const entrySelector = ":scope > a, :scope > .header__shop";
  const activeEntry = menu.querySelector(":scope > a[aria-current='page'], :scope > .header__shop:has(a[aria-current='page'])");
  /** @type {Element | null} */
  let hoveredEntry = null;

  function updateHighlight() {
    const focusedEntry = menu.querySelector(":scope > a:focus-visible, :scope > .header__shop:has(:focus-visible)");
    const entry = hoveredEntry ?? focusedEntry ?? activeEntry;
    const target = entry?.querySelector(".header__shop-toggle") ?? entry;
    menu.toggleAttribute("data-highlight-visible", Boolean(target));
    if (!target) return;

    const bounds = target.getBoundingClientRect();
    const menuBounds = menu.getBoundingClientRect();
    menu.style.setProperty("--highlight-x", `${bounds.left - menuBounds.left - menu.clientLeft}px`);
    menu.style.setProperty("--highlight-y", `${bounds.top - menuBounds.top - menu.clientTop}px`);
    menu.style.setProperty("--highlight-width", `${bounds.width}px`);
    menu.style.setProperty("--highlight-height", `${bounds.height}px`);
    menu.setAttribute("data-highlight-positioned", "");
  }

  menu.addEventListener("pointerover", (event) => {
    if (event.pointerType === "touch" || !(event.target instanceof Element)) return;
    const entry = event.target.closest(".header__shop") ?? event.target.closest("a");
    if (entry?.parentElement !== menu || entry === hoveredEntry) return;
    hoveredEntry = entry;
    updateHighlight();
  });

  menu.addEventListener("pointerleave", () => {
    hoveredEntry = null;
    updateHighlight();
  });
  menu.addEventListener("focusin", updateHighlight);
  menu.addEventListener("focusout", () => queueMicrotask(updateHighlight));

  const observer = new ResizeObserver(updateHighlight);
  observer.observe(menu);
  for (const entry of menu.querySelectorAll(entrySelector)) {
    observer.observe(entry.querySelector(".header__shop-toggle") ?? entry);
  }
  menu.closest(".shopify-section")?.addEventListener("shopify:section:unload", () => observer.disconnect(), { once: true });
  updateHighlight();
  menu.setAttribute("data-highlight-ready", "");
}

/** @param {ParentNode} root */
function initializeHeaderMenus(root) {
  const headers = root instanceof Element && root.matches("[data-site-header]")
    ? [root]
    : root.querySelectorAll("[data-site-header]");
  for (const header of headers) {
    if (initializedHeaders.has(header)) continue;
    initializedHeaders.add(header);

    if (typeof ResizeObserver !== "undefined") {
      for (const menu of header.querySelectorAll("[data-header-highlight]")) {
        if (menu instanceof HTMLElement) initializeHeaderHighlight(menu);
      }
    }

    const mobileMenuEvents = new AbortController();
    header.closest(".shopify-section")?.addEventListener("shopify:section:unload", () => mobileMenuEvents.abort(), { once: true });

    for (const shopMenu of header.querySelectorAll(".header__shop")) {
      if (!(shopMenu instanceof HTMLDetailsElement)) continue;
      const mobileBar = shopMenu.closest(".header__mobile-bar");
      const summary = shopMenu.querySelector("summary");
      const links = shopMenu.querySelector(".header__shop-links");
      /** @type {Animation | undefined} */
      let wipe;

      let expanded = shopMenu.open;

      /**
       * @param {boolean} open
       * @param {boolean} [animate]
       */
      function setShopOpen(open, animate = true) {
        if (expanded === open) return;
        expanded = open;

        if (!animate || reducedMotion.matches || !links?.animate) {
          wipe?.cancel();
          wipe = undefined;
          shopMenu.open = open;
          return;
        }

        if (wipe) {
          wipe.reverse();
          return;
        }

        if (!open) {
          shopMenu.open = false;
          return;
        }

        shopMenu.open = true;
        const keyframes = mobileBar
          ? [{ transform: "translateY(100%)" }, { transform: "translateY(0)" }]
          : [{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0)" }];
        wipe = links.animate(keyframes, { duration: 200, easing: "ease-in-out", fill: "both" });
        wipe.onfinish = () => {
          if (expanded) return;
          // Keep the pane visible until the closing animation ends.
          shopMenu.open = false;
          wipe?.cancel();
          wipe = undefined;
        };
      }

      summary?.addEventListener("click", (event) => {
        event.preventDefault();
        setShopOpen(!expanded);
      });

      shopMenu.addEventListener("keydown", (event) => {
        if (event.key !== "Escape" || !expanded) return;
        event.preventDefault();
        event.stopPropagation();
        summary?.focus();
        setShopOpen(false);
      });

      shopMenu.addEventListener("focusout", (event) => {
        const nextTarget = event.relatedTarget;
        if (nextTarget instanceof Node && shopMenu.contains(nextTarget)) return;
        setShopOpen(false, !(nextTarget instanceof Node && mobileBar?.contains(nextTarget)));
      });

      if (mobileBar) {
        // JS handles exclusive opening so the previous panel can close before the next one opens.
        shopMenu.removeAttribute("name");
        const { signal } = mobileMenuEvents;

        document.addEventListener("pointerdown", (event) => {
          if (!expanded || !(event.target instanceof Node) || shopMenu.contains(event.target)) return;
          setShopOpen(false, !mobileBar.contains(event.target));
        }, { signal });

        document.addEventListener("scroll", () => {
          if (!expanded || !mobileHeader.matches) return;
          if (links?.contains(document.activeElement)) summary?.focus({ preventScroll: true });
          setShopOpen(false);
        }, { passive: true, signal });

        mobileHeader.addEventListener("change", () => {
          if (!mobileHeader.matches) setShopOpen(false, false);
        }, { signal });
      } else {
        shopMenu.addEventListener("pointerenter", (event) => {
          if (event.pointerType !== "touch") setShopOpen(true);
        });

        shopMenu.addEventListener("pointerleave", (event) => {
          if (event.pointerType !== "touch" && !links?.matches(":focus-within")) {
            setShopOpen(false);
          }
        });
      }
    }
  }
}

initializeHeaderMenus(document);
document.addEventListener("shopify:section:load", (event) => {
  if (event.target instanceof Element) initializeHeaderMenus(event.target);
});
