/* Android: the same window.kolom API the Windows preload gives, backed by KolomNative (Java). */
(function () {
  "use strict";
  const N = window.KolomNative;
  if (!N) return;
  let seq = 0;
  const wait = {};
  window.__kolomHttpDone = (id, status, body, err) => {
    const w = wait[id];
    delete wait[id];
    if (!w) return;
    if (err) w.reject(new Error(err)); else w.resolve({ status, body });
  };
  const parse = (s) => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };
  const journalListeners = [];
  window.kolom = {
    platform: "android",
    http: (req) => new Promise((resolve, reject) => { const id = String(++seq); wait[id] = { resolve, reject }; N.http(id, JSON.stringify(req)); }),
    getSettings: async () => parse(N.getSettings()) || {},
    saveSettings: async (c) => { N.saveSettings(JSON.stringify(c)); return { failed: [] }; },
    onSettings: () => () => {},
    getJournal: async () => parse(N.getJournal()),
    record: async (text, res) => {
      const d = window.KolomCore.Journal.load(parse(N.getJournal()));
      window.KolomCore.Journal.record(d, text, res);
      N.setJournal(JSON.stringify(d));
      journalListeners.forEach((f) => f());
    },
    setJournal: async (d) => { N.setJournal(JSON.stringify(d)); },
    onJournal: (f) => { journalListeners.push(f); return () => {}; },
    info: async () => ({ version: N.version(), platform: "android" }),
    openUrl: (u) => N.openUrl(u),
    copy: (t) => N.copy(t),
    paste: () => N.paste(),
    showStudio: () => {},
    quit: () => {},
    isDark: () => N.isDark(),
    kb: {
      k: (op, arg) => N.k(op, arg == null ? "" : String(arg)),
      field: () => parse(N.field()) || {},
      openApp: (page) => N.openApp(page || ""),
      enabled: () => N.keyboardEnabled(),
      active: () => N.keyboardActive(),
      enable: () => N.enableKeyboard(),
      pick: () => N.pickKeyboard(),
    },
    sheet: { openSettings: () => N.openSettings(), text: () => N.initialText(), readOnly: () => N.readOnly(), replace: (t) => N.replace(t), close: () => N.close() },
  };
})();
