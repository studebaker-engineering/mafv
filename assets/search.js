const searchDelay = 300;

/** @param {HTMLElement} section */
function initializeSearch(section) {
  const form = section.querySelector("form");
  const input = form?.querySelector('input[name="q"]');
  const type = form?.querySelector('input[name="type"]');
  const submitButton = form?.querySelector('button[type="submit"]');
  const clearLink = form?.querySelector(".search-clear");
  const results = section.querySelector("[data-search-results]");
  const status = section.querySelector("[data-search-status]");
  const sectionId = section.dataset.searchSection;
  if (!form || !(input instanceof HTMLInputElement) || !(submitButton instanceof HTMLButtonElement)) return;
  if (!(type instanceof HTMLInputElement)) return;
  if (!results || !(status instanceof HTMLElement) || !sectionId) return;

  /** @type {number | undefined} */
  let timer;
  /** @type {AbortController | undefined} */
  let request;

  function cancelSearch() {
    window.clearTimeout(timer);
    request?.abort();
    request = undefined;
    results.removeAttribute("aria-busy");
  }

  async function updateResults() {
    const query = input.value.trim();
    const url = new URL(form.action);
    url.search = window.location.search;
    url.searchParams.delete("page");
    url.searchParams.set("type", type.value);

    if (!query) {
      url.searchParams.delete("q");
      window.history.replaceState(window.history.state, "", url);
      results.replaceChildren();
      status.textContent = "";
      return;
    }

    url.searchParams.set("q", query);
    const sectionUrl = new URL(url);
    sectionUrl.searchParams.set("section_id", sectionId);
    const controller = new AbortController();
    request = controller;
    results.setAttribute("aria-busy", "true");

    try {
      const response = await fetch(sectionUrl, { signal: controller.signal });
      if (!response.ok) throw new Error("Search request failed");
      const html = await response.text();
      if (controller.signal.aborted) return;

      const page = new DOMParser().parseFromString(html, "text/html");
      const nextResults = page.querySelector("[data-search-results]");
      if (!nextResults) throw new Error("Search results were missing");

      const styles = page.querySelectorAll("style[data-section-stylesheet]");
      const summary = nextResults.querySelector("[data-search-summary]")?.textContent ?? "";
      window.history.replaceState(window.history.state, "", url);
      results.replaceChildren(...styles, ...nextResults.childNodes);
      status.textContent = summary;
    } catch {
      if (controller.signal.aborted) return;
      status.classList.remove("visually-hidden");
      status.textContent = status.dataset.searchStatus ?? "";
      submitButton.hidden = false;
    } finally {
      if (request === controller) {
        request = undefined;
        results.removeAttribute("aria-busy");
      }
    }
  }

  function scheduleSearch() {
    cancelSearch();
    status.classList.add("visually-hidden");
    status.textContent = "";
    submitButton.hidden = true;
    timer = window.setTimeout(updateResults, searchDelay);
  }

  if (clearLink instanceof HTMLAnchorElement) {
    const syncClearLink = () => {
      clearLink.hidden = input.value.length === 0;
    };

    syncClearLink();
    input.addEventListener("input", syncClearLink);
    clearLink.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      input.value = "";
      input.focus();
      syncClearLink();
      scheduleSearch();
    });
  }

  input.addEventListener("compositionstart", cancelSearch);
  input.addEventListener("compositionend", scheduleSearch);
  input.addEventListener("input", (event) => {
    if (!event.isComposing) scheduleSearch();
  });
  form.addEventListener("submit", (event) => {
    if (!submitButton.hidden) return;
    event.preventDefault();
    scheduleSearch();
  });

  section.closest(".shopify-section")?.addEventListener("shopify:section:unload", cancelSearch, { once: true });
  submitButton.hidden = true;
  if (section.hasAttribute("data-search-needs-update")) updateResults();
}

for (const section of document.querySelectorAll("[data-search-section]")) {
  if (section instanceof HTMLElement) initializeSearch(section);
}
