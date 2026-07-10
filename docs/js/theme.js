/*
  Theme system: dark / light / system, persisted to localStorage.
  System mode listens to prefers-color-scheme live, so if the OS theme
  flips while the tab is open, the UI follows without a reload.
*/

const Theme = {
  STORAGE_KEY: "pulse_theme", // "dark" | "light" | "system"

  init() {
    const saved = localStorage.getItem(this.STORAGE_KEY) || "system";
    this.apply(saved);

    window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => {
      if (this.getPreference() === "system") this.apply("system");
    });
  },

  getPreference() {
    return localStorage.getItem(this.STORAGE_KEY) || "system";
  },

  apply(mode) {
    localStorage.setItem(this.STORAGE_KEY, mode);
    const resolved = mode === "system"
      ? (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")
      : mode;

    document.documentElement.setAttribute("data-theme", resolved);
    document.querySelectorAll("[data-theme-option]").forEach(el => {
      el.classList.toggle("active", el.dataset.themeOption === mode);
    });
  },

  set(mode) { this.apply(mode); },
};

Theme.init();