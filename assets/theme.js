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

document.addEventListener("submit", (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  if (!form.matches("[data-cart-quantity-form]")) return;
  validateCartQuantities(form);
  if (!form.reportValidity()) event.preventDefault();
});

// Nonvisual marker for checking that the storefront script ran.
document.documentElement.dataset.themeAssets = "loaded";

const mobileHeader = window.matchMedia("(max-width: 56rem)");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
/** @type {WeakSet<Element>} */
const initializedHeaders = new WeakSet();

/** @param {ParentNode} root */
function initializeHeaderMenus(root) {
  const headers = root instanceof Element && root.matches("[data-site-header]")
    ? [root]
    : root.querySelectorAll("[data-site-header]");
  for (const header of headers) {
    if (initializedHeaders.has(header)) continue;
    initializedHeaders.add(header);

    for (const shopMenu of header.querySelectorAll(".header__shop")) {
      if (!(shopMenu instanceof HTMLDetailsElement)) continue;
      const summary = shopMenu.querySelector("summary");
      const links = shopMenu.querySelector(".header__shop-links");
      /** @type {Animation | undefined} */
      let wipe;

      let expanded = shopMenu.open;

      /** @param {boolean} open */
      function setShopOpen(open) {
        if (expanded === open) return;
        expanded = open;

        if (reducedMotion.matches || !links?.animate) {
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

        wipe = links.animate(
          [{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0)" }],
          { duration: 200, easing: "ease-in-out", fill: "both" },
        );
        shopMenu.open = true;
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
        if (!(event.relatedTarget instanceof Node) || !shopMenu.contains(event.relatedTarget)) {
          setShopOpen(false);
        }
      });

      shopMenu.addEventListener("pointerenter", (event) => {
        if (event.pointerType !== "touch") setShopOpen(true);
      });

      shopMenu.addEventListener("pointerleave", (event) => {
        if (event.pointerType !== "touch" && !links?.matches(":focus-within")) {
          setShopOpen(false);
        }
      });
    }

    const toggle = header.querySelector("[data-header-menu-toggle]");
    const drawer = header.querySelector("dialog");
    const fallbackLink = header.querySelector(".header__menu:not(.header__menu--desktop) summary, .header__menu:not(.header__menu--desktop) a");
    const desktopLink = header.querySelector(".header__menu--desktop summary")
      ?? header.querySelector(".header__menu a");
    if (!(toggle instanceof HTMLButtonElement) || !drawer) continue;
    if (typeof drawer.showModal !== "function") continue;

    toggle.addEventListener("click", () => {
      if (!mobileHeader.matches || drawer.open) return;

      try {
        drawer.showModal();
      } catch {
        header.removeAttribute("data-menu-ready");
        toggle.hidden = true;
        if (fallbackLink instanceof HTMLElement) fallbackLink.focus();
      }
    });

    drawer.addEventListener("close", () => {
      if (drawer.open) return;
      const returnTarget = mobileHeader.matches ? toggle : desktopLink;
      if (returnTarget instanceof HTMLElement) returnTarget.focus({ preventScroll: true });
    });

    toggle.hidden = false;
    header.setAttribute("data-menu-ready", "");
  }
}

initializeHeaderMenus(document);
document.addEventListener("shopify:section:load", (event) => {
  if (event.target instanceof Element) initializeHeaderMenus(event.target);
});

if (typeof HTMLDialogElement !== "undefined") {
  mobileHeader.addEventListener("change", () => {
    if (mobileHeader.matches) return;
    for (const drawer of document.querySelectorAll(".header__drawer[open]")) {
      if (drawer instanceof HTMLDialogElement) drawer.close();
    }
  });
}
