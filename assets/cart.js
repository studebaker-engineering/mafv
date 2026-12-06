const cartDelay = 300;

/** @param {HTMLInputElement[]} inputs */
function validateCartQuantities(inputs) {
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

/** @param {HTMLElement} section */
function initializeCart(section) {
  const content = section.querySelector("[data-cart-content]");
  const status = section.querySelector("[data-cart-status]");
  const refresh = section.querySelector("[data-cart-refresh]");
  const sectionId = section.dataset.cartSection;
  const updateUrl = section.dataset.cartUpdateUrl;
  if (!(content instanceof HTMLElement) || !(status instanceof HTMLElement)) return;
  if (!(refresh instanceof HTMLAnchorElement) || !sectionId || !updateUrl) return;

  const cartUrl = new URL(refresh.href);
  const sectionUrl = new URL(cartUrl);
  sectionUrl.searchParams.set("section_id", sectionId);

  let timer = 0;
  let updating = false;

  function quantityInputs() {
    return Array.from(content.querySelectorAll("input"))
      .filter((input) => input.hasAttribute("data-cart-line-key"));
  }

  function enhanceControls() {
    for (const button of content.querySelectorAll("button")) {
      if (button.hasAttribute("data-cart-action")) button.hidden = false;
      if (button.name === "update") button.hidden = true;
    }
  }

  /** @param {string} html */
  function replaceCart(html) {
    const page = new DOMParser().parseFromString(html, "text/html");
    const next = page.querySelector("[data-cart-content]");
    if (!next) throw new Error("Cart content was missing");

    const active = document.activeElement;
    const activeLine = active?.closest("[data-cart-line]");
    const inputs = quantityInputs();
    const lineInput = activeLine?.querySelector("input");
    const index = lineInput ? inputs.indexOf(lineInput) : -1;
    const restoreFocus = content.contains(active);

    content.replaceChildren(...next.childNodes);
    enhanceControls();
    for (const count of document.querySelectorAll(".header__cart-count")) {
      count.textContent = next.getAttribute("data-cart-count") ?? "";
    }

    if (!restoreFocus) return;
    const nextInputs = quantityInputs();
    const sameLine = nextInputs.find((input) => input.dataset.cartLineKey === lineInput?.dataset.cartLineKey);
    const action = active?.getAttribute("data-cart-action");
    const nextAction = action ? sameLine?.closest("[data-cart-line]")?.querySelector(`[data-cart-action="${action}"]`) : null;
    const checkout = active?.getAttribute("name") === "checkout" ? content.querySelector('[name="checkout"]') : null;
    const focusTarget = nextAction ?? checkout ?? sameLine ?? nextInputs[Math.min(index, nextInputs.length - 1)]
      ?? section.querySelector(".page-heading");
    if (focusTarget instanceof HTMLElement) focusTarget.focus();
  }

  async function updateCart() {
    const inputs = quantityInputs();
    validateCartQuantities(inputs);
    const form = content.querySelector("form");
    if (!form || updating || !refresh.hidden || !form.reportValidity()) return;

    const updates = Object.fromEntries(inputs
      .filter((input) => input.valueAsNumber !== Number(input.defaultValue))
      .map((input) => [input.dataset.cartLineKey, input.valueAsNumber]));
    if (!Object.keys(updates).length) return;

    updating = true;
    content.setAttribute("aria-busy", "true");
    for (const input of inputs) input.readOnly = true;
    for (const control of content.querySelectorAll('[data-cart-action], [name="checkout"]')) {
      control.setAttribute("aria-disabled", "true");
    }

    let saved = false;
    try {
      const response = await fetch(updateUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ updates, sections: [sectionId], sections_url: cartUrl.pathname }),
      });
      if (!response.ok) throw new Error("Cart update failed");
      saved = true;
      const cart = await response.json();
      replaceCart(cart.sections?.[sectionId] ?? "");
      status.textContent = status.dataset.updateSuccess ?? "";
    } catch {
      try {
        const response = await fetch(sectionUrl, { cache: "no-store" });
        if (!response.ok) throw new Error("Cart refresh failed");
        replaceCart(await response.text());
        status.classList.toggle("visually-hidden", saved);
        status.textContent = (saved ? status.dataset.updateSuccess : status.dataset.updateError) ?? "";
      } catch {
        status.classList.remove("visually-hidden");
        status.textContent = status.dataset.refreshError ?? "";
        refresh.hidden = false;
        if (content.contains(document.activeElement)) refresh.focus();
      }
    } finally {
      updating = false;
      content.removeAttribute("aria-busy");
      if (refresh.hidden) {
        for (const input of quantityInputs()) input.readOnly = false;
        for (const control of content.querySelectorAll('[aria-disabled="true"]')) {
          control.removeAttribute("aria-disabled");
        }
      }
    }
  }

  function scheduleUpdate() {
    window.clearTimeout(timer);
    status.classList.add("visually-hidden");
    status.textContent = "";
    timer = window.setTimeout(updateCart, cartDelay);
  }

  content.addEventListener("input", (event) => {
    if (!(event.target instanceof HTMLInputElement) || !event.target.matches("[data-cart-line-key]")) return;
    validateCartQuantities(quantityInputs());
    scheduleUpdate();
  });

  content.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const control = event.target.closest("[data-cart-action]");
    if (!control) return;
    event.preventDefault();
    if (updating || !refresh.hidden) return;

    const input = control.closest("[data-cart-line]")?.querySelector("input");
    if (!input) return;
    const action = control.getAttribute("data-cart-action");
    const increment = Number(input.dataset.quantityIncrement);
    const minimum = Number(input.dataset.quantityMinimum);
    const value = input.valueAsNumber || 0;
    const otherQuantity = quantityInputs()
      .filter((other) => other !== input && other.dataset.quantityVariant === input.dataset.quantityVariant)
      .reduce((total, other) => total + (other.valueAsNumber || 0), 0);
    if (action === "remove") {
      input.value = "0";
    } else if (action === "decrease") {
      const next = Math.max(0, value - increment);
      input.value = String(next + otherQuantity < minimum ? 0 : next);
    } else {
      input.value = String(Math.max(value + increment, minimum - otherQuantity));
    }
    validateCartQuantities(quantityInputs());
    scheduleUpdate();
  });

  content.addEventListener("submit", (event) => {
    if (!(event.target instanceof HTMLFormElement)) return;
    window.clearTimeout(timer);
    if (updating || !refresh.hidden) {
      event.preventDefault();
      return;
    }
    validateCartQuantities(quantityInputs());
    if (!event.target.reportValidity()) {
      event.preventDefault();
      return;
    }
    if (event.submitter?.getAttribute("name") !== "checkout") {
      event.preventDefault();
      updateCart();
    }
  });

  section.closest(".shopify-section")?.addEventListener("shopify:section:unload", () => {
    window.clearTimeout(timer);
  }, { once: true });

  section.setAttribute("data-cart-enhanced", "");
  enhanceControls();
}

for (const section of document.querySelectorAll("[data-cart-section]")) {
  if (section instanceof HTMLElement) initializeCart(section);
}
