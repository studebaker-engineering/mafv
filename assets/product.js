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

// Reveal the stepper buttons only after the product handlers are registered.
document.documentElement.dataset.themeAssets = "loaded";
