/** @param {HTMLElement} section */
function initializeVariantSelection(section) {
  const sectionId = section.dataset.productVariantSection;
  if (!sectionId) return;

  const lifecycle = new AbortController();
  let renderedUrl = new URL(window.location.href);
  /** @type {AbortController | undefined} */
  let request;

  /**
   * @param {URL} url
   * @param {boolean} pushHistory
   */
  async function updateVariant(url, pushHistory) {
    request?.abort();
    const controller = new AbortController();
    request = controller;

    const addButton = section.querySelector("[data-product-add]");
    section.setAttribute("aria-busy", "true");
    addButton?.setAttribute("aria-disabled", "true");

    const sectionUrl = new URL(url);
    sectionUrl.searchParams.set("section_id", sectionId);

    try {
      const response = await fetch(sectionUrl, { signal: controller.signal, cache: "no-store" });
      if (!response.ok) throw new Error("Product section request failed");
      const html = await response.text();
      if (controller.signal.aborted) return;

      const page = new DOMParser().parseFromString(html, "text/html");
      const next = page.querySelector("[data-product-variant-section]");
      if (next?.getAttribute("data-product-variant-section") !== sectionId || !next.querySelector("[data-product-add]")) {
        throw new Error("Product controls were missing");
      }

      const restoreFocus = section.contains(document.activeElement);
      if (pushHistory && url.href !== window.location.href) {
        window.history.pushState(window.history.state, "", url);
      }
      section.replaceChildren(...next.childNodes);
      renderedUrl = url;

      if (restoreFocus) {
        const focusTarget = section.querySelector('button[name="variant"][aria-current="true"]:enabled')
          ?? section.querySelector("[data-product-variants]");
        if (focusTarget instanceof HTMLElement) focusTarget.focus({ preventScroll: true });
      }
    } catch {
      if (!controller.signal.aborted) {
        if (pushHistory) window.location.assign(url);
        else window.location.reload();
      }
    } finally {
      if (request === controller) {
        request = undefined;
        section.removeAttribute("aria-busy");
        addButton?.removeAttribute("aria-disabled");
      }
    }
  }

  section.addEventListener("submit", (event) => {
    const form = event.target;
    const button = event.submitter;
    if (event.defaultPrevented || !(form instanceof HTMLFormElement) || !form.hasAttribute("data-product-variants")) return;
    if (!(button instanceof HTMLButtonElement) || button.name !== "variant") return;

    event.preventDefault();
    const url = new URL(form.action);
    url.search = "";
    for (const [name, value] of new FormData(form, button)) {
      if (typeof value === "string") url.searchParams.append(name, value);
    }
    updateVariant(url, true);
  }, { signal: lifecycle.signal });

  window.addEventListener("popstate", () => {
    const url = new URL(window.location.href);
    if (request || url.pathname !== renderedUrl.pathname || url.search !== renderedUrl.search) {
      updateVariant(url, false);
    }
  }, { signal: lifecycle.signal });

  section.closest(".shopify-section")?.addEventListener("shopify:section:unload", () => {
    lifecycle.abort();
    request?.abort();
  }, { once: true });
}

for (const section of document.querySelectorAll("[data-product-variant-section]")) {
  if (section instanceof HTMLElement) initializeVariantSelection(section);
}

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
  if (event.defaultPrevented || !(form instanceof HTMLFormElement)) return;

  if (form.querySelector('[data-product-add]:is([aria-busy="true"], [aria-disabled="true"])')) {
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

// Reveal the stepper buttons only after the product handlers are registered.
document.documentElement.dataset.themeAssets = "loaded";
