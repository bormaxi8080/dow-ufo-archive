// Apply the preference before the first paint, including on the standalone guide.
(() => {
  const key = "ufo-archive.theme";
  const system = matchMedia("(prefers-color-scheme: dark)");
  const root = document.documentElement;
  const bar = document.querySelector('meta[name="theme-color"]');
  let preference, toggle;

  function apply(value) {
    preference = value === "dark" || value === "light" ? value : null;
    const dark = preference ? preference === "dark" : system.matches;
    root.dataset.theme = dark ? "dark" : "light";
    if (bar) bar.content = dark ? "#101719" : "#f0f5f3";
    if (toggle) {
      const label = dark ? toggle.dataset.light : toggle.dataset.dark;
      toggle.title = label;
      toggle.setAttribute("aria-label", label);
    }
  }

  try { preference = localStorage.getItem(key); } catch { /* Storage may be disabled. */ }
  apply(preference);
  system.addEventListener("change", () => apply(preference));
  window.addEventListener("storage", event => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });
  document.addEventListener("DOMContentLoaded", () => {
    toggle = document.getElementById("theme-toggle");
    if (!toggle) return;
    apply(preference);
    toggle.hidden = false;
    toggle.addEventListener("click", () => {
      apply(root.dataset.theme === "dark" ? "light" : "dark");
      try { localStorage.setItem(key, preference); } catch { /* Keep the current page usable. */ }
    });
  });
})();
