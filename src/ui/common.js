/* Shared page glue: settings cache + engine for every Kolom page. */
(function () {
  "use strict";
  const C = window.KolomCore;
  const K = window.kolom;
  const app = {
    cfg: null,
    engine: null,
    async init() {
      this.cfg = C.normalizeSettings(await K.getSettings());
      this.engine = new C.Engine(this.cfg, (r) => K.http(r), () => K.saveSettings(this.cfg));
      this.applyTheme();
      K.onSettings((c) => { this.cfg = C.normalizeSettings(c); this.engine.cfg = this.cfg; if (this.onCfg) this.onCfg(this.cfg); });
      return this;
    },
    applyTheme() {
      // Windows: Electron's nativeTheme drives prefers-color-scheme. Android: decide here.
      if (!K.isDark) return;
      const t = this.cfg.theme === "system" ? (K.isDark() ? "dark" : "light") : this.cfg.theme;
      document.documentElement.dataset.theme = t;
    },
    async save() { this.engine.cfg = this.cfg; return K.saveSettings(this.cfg); },
    pretty(h) {
      return (h || "").split("+").map((p) => p.trim()).filter(Boolean)
        .map((p) => (p.length === 1 ? p.toUpperCase() : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())).join(" + ");
    },
    kbd(h) { return (h || "").split("+").map((p) => p.trim()).filter(Boolean).map((p) => `<kbd>${p.length === 1 ? p.toUpperCase() : p.charAt(0).toUpperCase() + p.slice(1)}</kbd>`).join(""); },
    esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); },
  };
  window.KolomApp = app;
})();
