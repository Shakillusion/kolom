"use strict";
const { app, BrowserWindow, globalShortcut, Tray, Menu, ipcMain, screen, nativeTheme, safeStorage, shell, nativeImage, clipboard, Notification } = require("electron");
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const Core = require("../shared/core.js");

app.setAppUserModelId("app.kolom.desktop");
if (!process.env.KOLOM_DEMO && !app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

const ROOT = path.join(__dirname, "..", "..");
const UI = path.join(ROOT, "src", "ui");
const RES = app.isPackaged ? process.resourcesPath : path.join(ROOT, "resources");
const DATA = process.env.KOLOM_DATA || path.join(app.getPath("appData"), "KolomApp");
fs.mkdirSync(DATA, { recursive: true });
app.setPath("userData", path.join(DATA, "chromium"));
const SETTINGS = path.join(DATA, "settings.json");
const JOURNAL = path.join(DATA, "journal.json");
const LEGACY = path.join(app.getPath("appData"), "Kolom");

let cfg, journal, tray, studio, popup, bar;
let quitting = false;

/* ---------------- native helper ---------------- */
const helper = {
  proc: null, seq: 0, waiting: new Map(), buf: "",
  start() {
    const exe = path.join(RES, "KolomHelper.exe");
    this.proc = spawn(exe, [], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
    this.proc.stdout.setEncoding("utf8");
    this.proc.stdout.on("data", (d) => {
      this.buf += d;
      let i;
      while ((i = this.buf.indexOf("\n")) >= 0) {
        const line = this.buf.slice(0, i).replace(/\r$/, "");
        this.buf = this.buf.slice(i + 1);
        const [id, st, ...rest] = line.split("\t");
        const w = this.waiting.get(id);
        if (w) { this.waiting.delete(id); st === "ok" ? w.resolve(rest) : w.reject(new Error(rest.join(" "))); }
      }
    });
    this.proc.on("exit", () => {
      for (const w of this.waiting.values()) w.reject(new Error("helper stopped"));
      this.waiting.clear();
      this.proc = null;
      if (!quitting) setTimeout(() => this.start(), 500);
    });
  },
  call(...args) {
    if (!this.proc) this.start();
    const id = String(++this.seq);
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.proc.stdin.write([id, ...args].join("\t") + "\n");
    });
  },
};
const b64 = (s) => Buffer.from(s || "", "utf8").toString("base64");
const unb64 = (s) => Buffer.from(s || "", "base64").toString("utf8");

/* ---------------- settings + journal ---------------- */
function readJSON(p) { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch (e) { return null; } }
function writeJSON(p, data) {
  const tmp = p + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 1), "utf8");
  fs.renameSync(tmp, p);
}
const enc = (s) => (s && safeStorage.isEncryptionAvailable() ? "ss:" + safeStorage.encryptString(s).toString("base64") : s || "");
const dec = (s) => {
  if (!s) return "";
  if (s.startsWith("ss:")) { try { return safeStorage.decryptString(Buffer.from(s.slice(3), "base64")); } catch (e) { return ""; } }
  return s;
};

function loadSettings() {
  const raw = readJSON(SETTINGS);
  if (!raw) return null;
  raw.keys = (raw.keys || []).map((k) => Object.assign({}, k, { key: dec(k.key) }));
  return Core.normalizeSettings(raw);
}

function saveSettings() {
  const out = JSON.parse(JSON.stringify(cfg));
  out.keys = out.keys.map((k) => Object.assign({}, k, { key: enc(k.key) }));
  writeJSON(SETTINGS, out);
}

async function migrateLegacy() {
  // Kolom 1.x (Python) kept settings in %APPDATA%\Kolom with DPAPI-encrypted keys.
  const old = readJSON(path.join(LEGACY, "settings.json"));
  const s = Core.normalizeSettings({});
  if (old) {
    const unprotect = async (v) => {
      if (!v) return "";
      try { const [out] = await helper.call("unprotect", v.replace(/^dpapi:/, "")); return unb64(out); } catch (e) { return ""; }
    };
    let slots = [];
    if (Array.isArray(old.keys)) slots = old.keys;
    else if (old.providers) {
      const order = [old.provider].concat(Core.PROVIDER_ORDER.filter((p) => p !== old.provider));
      slots = order.filter((p) => old.providers[p] && (old.providers[p].key_enc || (p !== old.provider ? false : true)))
        .map((p) => Object.assign({ provider: p }, old.providers[p]));
    }
    const keys = [];
    for (const sl of slots.slice(0, 3)) {
      keys.push({ provider: sl.provider || "groq", key: (await unprotect(sl.key_enc)) || sl.key || "", model: sl.model || "", base: sl.base || "" });
    }
    if (keys.length) {
      const fill = ["groq", "gemini", "openrouter"].filter((p) => !keys.some((k) => k.provider === p));
      while (keys.length < 3) keys.push(Core.blankSlot(fill.shift() || "groq"));
      s.keys = keys;
    }
    if (old.explain_lang) s.explainLang = old.explain_lang;
    if (old.english) s.english = old.english;
    if (Array.isArray(old.tones)) s.tones = old.tones.filter((t) => Core.TONE_MAP[t]);
    if (typeof old.economy === "boolean") s.economy = old.economy;
    if (typeof old.fallback === "boolean") s.fallback = old.fallback;
    s.firstRun = !keys.some((k) => k.key);
  }
  const oldJ = readJSON(path.join(LEGACY, "journal.json"));
  if (oldJ && !fs.existsSync(JOURNAL)) writeJSON(JOURNAL, oldJ);
  return Core.normalizeSettings(s);
}

/* ---------------- theme ---------------- */
const THEME_BG = { light: "#ffffff", dark: "#0c0d10" };
const isDark = () => nativeTheme.shouldUseDarkColors;
function applyTheme() {
  nativeTheme.themeSource = cfg.theme || "system";
  const bg = isDark() ? THEME_BG.dark : THEME_BG.light;
  if (studio && !studio.isDestroyed()) {
    studio.setBackgroundColor(isDark() ? "#0c0d10" : "#fbfbfc");
    try { studio.setTitleBarOverlay({ color: "#00000000", symbolColor: isDark() ? "#a7a9b1" : "#50535c", height: 44 }); } catch (e) { /* ignore */ }
  }
  return bg;
}
nativeTheme.on("updated", () => { if (cfg) applyTheme(); });

/* ---------------- hotkeys ---------------- */
function toAccel(h) {
  return (h || "").split("+").map((p) => p.trim()).filter(Boolean).map((p) => {
    const l = p.toLowerCase();
    if (l === "ctrl" || l === "control") return "Ctrl";
    if (l === "win" || l === "windows" || l === "super") return "Super";
    return p.length === 1 ? p.toUpperCase() : p.charAt(0).toUpperCase() + p.slice(1);
  }).join("+");
}

function registerHotkeys() {
  globalShortcut.unregisterAll();
  const failed = [];
  const reg = (h, fn) => { try { if (!globalShortcut.register(toAccel(h), fn)) failed.push(h); } catch (e) { failed.push(h); } };
  reg(cfg.hotkeys.popup, onPopupKey);
  reg(cfg.hotkeys.quick, onQuickKey);
  reg(cfg.hotkeys.studio, () => (studio && studio.isVisible() && studio.isFocused() ? studio.hide() : showStudio()));
  return failed;
}

/* ---------------- apps where Kolom is off ---------------- */
// Windows gives a global shortcut to whoever registered it, so while Figma (say) is in front,
// Kolom lets go of its shortcuts entirely and the app gets its own keys back.
let pausedIn = "";
const offApp = (exe) => (cfg.offApps || []).find((a) => a.exe.toLowerCase() === String(exe || "").toLowerCase());
const OWN_OR_SYSTEM = /^(kolom|electron|TextInputHost|ApplicationFrameHost|ShellExperienceHost|SearchHost|SearchApp|StartMenuExperienceHost|LockApp)$/i;

function applyHotkeys() {
  if (process.env.KOLOM_DEMO) return [];
  if (pausedIn && offApp(pausedIn)) { globalShortcut.unregisterAll(); return []; }
  pausedIn = "";
  return registerHotkeys();
}

let watchBusy = false;
async function watchApps() {
  if (watchBusy || !cfg || process.env.KOLOM_DEMO) return;
  if (!cfg.offApps.length) { if (pausedIn) { pausedIn = ""; registerHotkeys(); updateTray(); } return; }
  watchBusy = true;
  try {
    const [exe] = await helper.call("fgapp");
    if (!exe || OWN_OR_SYSTEM.test(exe)) return; // Kolom's own windows and the taskbar keep the current state
    if (offApp(exe)) {
      if (pausedIn !== exe) { pausedIn = exe; globalShortcut.unregisterAll(); updateTray(); }
    } else if (pausedIn) { pausedIn = ""; registerHotkeys(); updateTray(); }
  } catch (e) { /* helper busy or restarting */ } finally { watchBusy = false; }
}

ipcMain.handle("apps:open", async () => {
  try {
    const [list] = await helper.call("apps");
    return unb64(list).split("\n").filter(Boolean).map((l) => {
      const [exe, desc] = l.split("\t");
      const d = (desc || "").trim();
      return { exe, name: d && !/^electron$/i.test(d) ? d : exe }; // many apps built on Electron only say "Electron"
    }).filter((a) => a.exe && !OWN_OR_SYSTEM.test(a.exe) && !/^explorer$/i.test(a.exe));
  } catch (e) { return []; }
});

/* ---------------- windows ---------------- */
function webPrefs() {
  return { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, backgroundThrottling: false };
}

function guard(win) {
  if (process.env.KOLOM_DEMO) win.webContents.on("console-message", (e) => console.log("RENDERER", e.message || (e && e.params && e.params.message)));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
}

function showStudio(page) {
  if (!studio || studio.isDestroyed()) {
    const wa = screen.getPrimaryDisplay().workAreaSize;
    studio = new BrowserWindow({
      width: Math.min(1200, wa.width - 60), height: Math.min(800, wa.height - 60), minWidth: 900, minHeight: 600,
      show: false, title: "Kolom", icon: path.join(RES, "icon.ico"), backgroundColor: isDark() ? "#0c0d10" : "#fbfbfc",
      titleBarStyle: "hidden", titleBarOverlay: { color: "#00000000", symbolColor: isDark() ? "#a7a9b1" : "#50535c", height: 44 },
      webPreferences: webPrefs(),
    });
    guard(studio);
    studio.removeMenu();
    studio.loadFile(path.join(UI, "studio.html"), { query: page ? { page } : {} });
    studio.once("ready-to-show", () => { studio.show(); studio.focus(); });
    studio.on("close", (e) => { if (!quitting) { e.preventDefault(); studio.hide(); } });
    return;
  }
  if (page) studio.webContents.send("studio:page", page);
  if (studio.isMinimized()) studio.restore();
  studio.show();
  studio.focus();
}

function createPopup() {
  popup = new BrowserWindow({
    width: 456, height: 600, show: false, frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false,
    alwaysOnTop: true, skipTaskbar: true, hasShadow: false, backgroundColor: "#00000000", webPreferences: webPrefs(),
  });
  popup.setAlwaysOnTop(true, "pop-up-menu");
  guard(popup);
  popup.loadFile(path.join(UI, "popup.html"));
  popup.on("blur", () => {
    if (popup.isVisible() && cfg.closeOnBlur && !popup.webContents.isDevToolsOpened()) popup.hide();
  });
  popup.on("closed", () => { popup = null; });
}

function createBar() {
  bar = new BrowserWindow({
    width: 640, height: 60, show: false, frame: false, transparent: true, resizable: false, focusable: false,
    alwaysOnTop: true, skipTaskbar: true, hasShadow: false, backgroundColor: "#00000000", webPreferences: webPrefs(),
  });
  bar.setAlwaysOnTop(true, "screen-saver");
  guard(bar);
  bar.loadFile(path.join(UI, "bar.html"));
  bar.on("closed", () => { bar = null; });
}

/* place a window of size (w,h) next to the caret (physical px from the helper) */
function placeNear(win, w, h, px, py, gap) {
  const fromMouse = py < 0;
  const phys = { x: px, y: fromMouse ? -py - 1 : py };
  const p = screen.screenToDipPoint(phys);
  const wa = screen.getDisplayNearestPoint(p).workArea;
  let x = Math.round(p.x - (fromMouse ? w / 2 : 24));
  let y = Math.round(p.y + gap);
  if (y + h > wa.y + wa.height) y = Math.round(p.y - h - gap - 22);
  x = Math.max(wa.x + 8, Math.min(x, wa.x + wa.width - w - 8));
  y = Math.max(wa.y + 8, Math.min(y, wa.y + wa.height - h - 8));
  win.setBounds({ x, y, width: w, height: h });
}

/* ---------------- hotkey actions ---------------- */
let target = null; // { hwnd, all, original, inserted, lead, trail }

function mouseCap() {
  const p = screen.dipToScreenPoint(screen.getCursorScreenPoint());
  return { x: p.x, y: -p.y - 1 };
}

async function capture() {
  const [hwnd, x, y, all, text] = await helper.call("capture", cfg.selectAllIfEmpty ? "1" : "0");
  return { hwnd, x: +x, y: +y, all: all === "1", text: unb64(text) };
}

const ownWindow = () => BrowserWindow.getFocusedWindow() != null;

async function onPopupKey() {
  if (popup && popup.isVisible()) { popup.hide(); return; }
  if (ownWindow() && studio && studio.isFocused()) { studio.webContents.send("studio:check"); return; }
  let cap;
  try { cap = await capture(); } catch (e) { flashBar(mouseCap(), "Couldn't read the text: " + e.message); return; }
  if (!cap.text.trim()) { flashBar(cap, "Select some text first, then press " + cfg.hotkeys.popup + "."); return; }
  if (cap.text.length > 8000) { showStudio("write"); studio.webContents.send("studio:text", cap.text); return; }
  target = { hwnd: cap.hwnd, all: cap.all, original: cap.text, inserted: null,
    lead: cap.text.match(/^\s*/)[0], trail: cap.text.match(/\s*$/)[0] };
  if (bar && bar.isVisible()) bar.hide();
  if (!popup) createPopup();
  const show = () => {
    placeNear(popup, 456, 600, cap.x, cap.y, 10);
    popup.webContents.send("popup:data", { text: cap.text });
    popup.show();
    popup.focus();
  };
  if (popup.webContents.isLoading()) popup.webContents.once("did-finish-load", show); else show();
}

async function onQuickKey() {
  if (ownWindow()) return;
  let cap;
  try { cap = await capture(); } catch (e) { flashBar(mouseCap(), "Couldn't read the text: " + e.message); return; }
  if (!cap.text.trim()) { flashBar(cap, "Select some text first, then press " + cfg.hotkeys.quick + "."); return; }
  const lead = cap.text.match(/^\s*/)[0], trail = cap.text.match(/\s*$/)[0];
  target = { hwnd: cap.hwnd, all: cap.all, original: cap.text, inserted: null, lead, trail, x: cap.x, y: cap.y };
  showBar(cap, { mode: "quick", text: cap.text });
}

function showBar(cap, payload) {
  if (popup && popup.isVisible()) popup.hide();
  if (!bar) createBar();
  const show = () => {
    placeNear(bar, 640, 60, cap.x, cap.y, 12);
    bar.webContents.send("bar:data", payload);
    bar.showInactive();
    if (process.env.KOLOM_DEMO) setTimeout(() => console.log("BARSTATE", JSON.stringify({ visible: bar.isVisible(), bounds: bar.getBounds(), opacity: bar.getOpacity(), onTop: bar.isAlwaysOnTop(), work: screen.getDisplayMatching(bar.getBounds()).workArea })), 3000);
  };
  if (bar.webContents.isLoading()) bar.webContents.once("did-finish-load", show); else show();
}

function flashBar(cap, message) { showBar(cap, { mode: "message", message }); }

const caretSteps = (s) => Array.from((s || "").replace(/\r\n/g, "\n")).length;

async function insert(text) {
  if (!target) return false;
  if (target.demo) { target.inserted = text; return true; }
  const full = (target.lead || "") + text + (target.trail || "");
  try {
    if (target.inserted == null) await helper.call("paste", target.hwnd, b64(full));
    else await helper.call("replace", target.hwnd, target.all ? "all" : String(caretSteps(target.inserted)), b64(full));
    target.inserted = full;
    return true;
  } catch (e) { return false; }
}

/* ---------------- IPC ---------------- */
function broadcast(ch, ...a) { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(ch, ...a); }

ipcMain.handle("cfg:get", () => cfg);
ipcMain.handle("cfg:set", (e, next) => {
  const prevTheme = cfg.theme;
  cfg = Core.normalizeSettings(next);
  saveSettings();
  const failed = applyHotkeys();
  if (cfg.theme !== prevTheme) applyTheme();
  app.setLoginItemSettings({ openAtLogin: !!cfg.startWithWindows, path: process.execPath, args: app.isPackaged ? ["--hidden"] : [path.resolve(ROOT), "--hidden"] });
  for (const w of BrowserWindow.getAllWindows()) if (w.webContents !== e.sender && !w.isDestroyed()) w.webContents.send("cfg:changed", cfg);
  updateTray();
  return { failed };
});
ipcMain.handle("journal:get", () => journal);
ipcMain.handle("journal:record", (e, text, res) => {
  Core.Journal.record(journal, text, res);
  writeJSON(JOURNAL, journal);
  broadcast("journal:changed");
  return true;
});
ipcMain.handle("journal:set", (e, data) => { journal = Core.Journal.load(data); writeJSON(JOURNAL, journal); return true; });

ipcMain.handle("http", async (e, req) => {
  if (!/^https?:\/\//.test(req.url)) throw new Error("bad url");
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), req.timeout || 90000);
  try {
    const r = await fetch(req.url, { method: req.method, headers: Object.assign({ "User-Agent": "Kolom/2.0" }, req.headers), body: req.body, signal: ctl.signal });
    return { status: r.status, body: await r.text() };
  } catch (err) {
    throw new Error(err.name === "AbortError" ? "timeout" : String(err.message || err));
  } finally { clearTimeout(timer); }
});

ipcMain.on("popup:close", () => { if (popup) popup.hide(); });
ipcMain.on("popup:size", (e, h) => {
  if (!popup || !popup.isVisible()) return;
  const b = popup.getBounds();
  const nh = Math.max(220, Math.min(640, Math.round(h)));
  if (Math.abs(b.height - nh) > 2) popup.setBounds({ x: b.x, y: b.y, width: b.width, height: nh });
});

ipcMain.handle("bar:apply", (e, text) => insert(text));
ipcMain.handle("bar:undo", () => insert(target ? target.original.trim() : ""));
ipcMain.on("bar:size", (e, w, h) => {
  if (!bar) return;
  const b = bar.getBounds();
  const wa = screen.getDisplayMatching(b).workArea;
  const width = Math.min(Math.round(w), wa.width - 16);
  const x = Math.max(wa.x + 8, Math.min(b.x, wa.x + wa.width - width - 8));
  bar.setBounds({ x, y: b.y, width, height: Math.round(h) });
});
ipcMain.on("bar:close", () => { if (bar) bar.hide(); });
ipcMain.on("bar:review", () => {
  if (bar) bar.hide();
  if (!target) return;
  const text = target.inserted ? target.inserted : target.original;
  if (!popup) createPopup();
  const show = () => {
    const b = bar ? bar.getBounds() : { x: 200, y: 200 };
    const p = screen.dipToScreenPoint({ x: b.x + 24, y: b.y });
    placeNear(popup, 456, 600, p.x, p.y, 0);
    // what is in the app now is the inserted text; replacing should select it again
    popup.webContents.send("popup:data", { text: target.original });
    popup.show();
    popup.focus();
  };
  if (popup.webContents.isLoading()) popup.webContents.once("did-finish-load", show); else show();
  target.fromBar = !!target.inserted;
});

ipcMain.on("studio:show", (e, page) => showStudio(page));
ipcMain.on("open:url", (e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });
ipcMain.on("clipboard:write", (e, t) => clipboard.writeText(t || ""));
ipcMain.handle("app:info", () => ({ version: app.getVersion(), dataDir: DATA, platform: "windows" }));
ipcMain.on("app:quit", () => { quitting = true; app.quit(); });

/* when the popup was opened from the quick bar, Replace overwrites what Kolom pasted */
ipcMain.handle("popup:replace", async (e, text) => {
  if (popup) popup.hide();
  if (!target) return false;
  if (!target.fromBar) target.inserted = null;
  target.fromBar = false;
  return insert(text);
});

/* ---------------- tray ---------------- */
function updateTray() {
  if (!tray) return;
  const pretty = (h) => h.split("+").map((p) => (p.length === 1 ? p.toUpperCase() : p.charAt(0).toUpperCase() + p.slice(1))).join("+");
  const off = pausedIn && offApp(pausedIn);
  tray.setToolTip(off ? `Kolom is off in ${off.name}` : `Kolom\n${pretty(cfg.hotkeys.popup)}  Review\n${pretty(cfg.hotkeys.quick)}  Quick fix`);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Open Kolom", click: () => showStudio("write") },
    { label: "Progress", click: () => showStudio("progress") },
    { label: "Settings", click: () => showStudio("settings") },
    { type: "separator" },
    { label: "Quit Kolom", click: () => { quitting = true; app.quit(); } },
  ]));
}

/* ---------------- start ---------------- */
app.on("second-instance", () => showStudio());
app.on("window-all-closed", (e) => { /* keep running in the tray */ });
app.on("before-quit", () => { quitting = true; });
app.on("will-quit", () => { globalShortcut.unregisterAll(); if (helper.proc) helper.proc.kill(); });

app.whenReady().then(async () => {
  helper.start();
  cfg = loadSettings();
  if (!cfg) { cfg = await migrateLegacy(); saveSettings(); }
  journal = Core.Journal.load(readJSON(JOURNAL));
  applyTheme();
  if (app.isPackaged && !process.env.KOLOM_DEMO) app.setLoginItemSettings({ openAtLogin: !!cfg.startWithWindows, path: process.execPath, args: ["--hidden"] });
  tray = new Tray(nativeImage.createFromPath(path.join(RES, "tray.png")));
  tray.on("click", () => showStudio());
  updateTray();
  const failed = process.env.KOLOM_DEMO ? [] : registerHotkeys();
  createPopup();
  createBar();
  setInterval(watchApps, 500);
  const hidden = process.argv.includes("--hidden");
  const ready = cfg.keys.some(Core.Engine.slotReady);
  if (!hidden || !ready || cfg.firstRun) showStudio(ready ? "write" : "settings");
  else if (Notification.isSupported()) {
    new Notification({ title: "Kolom is ready", body: `Select text anywhere and press ${cfg.hotkeys.popup}.`, silent: true }).show();
  }
  if (process.env.KOLOM_DEMO) runDemo(process.env.KOLOM_DEMO);
  if (failed.length && studio) studio.webContents.once("did-finish-load", () => studio.webContents.send("hotkeys:failed", failed));
});

/* demo mode for screenshots and testing: never touches other apps */
function runDemo(what) {
  const text = process.env.KOLOM_DEMO_TEXT || "i will not came office tomorow becaus i am sick, please inform to manager";
  const at = { x: 300, y: 160 };
  const phys = screen.dipToScreenPoint(at);
  target = { demo: true, hwnd: "0", all: false, original: text, inserted: null, lead: "", trail: "" };
  setTimeout(() => {
    if (what === "popup") {
      const show = () => { placeNear(popup, 456, 600, phys.x, phys.y, 10); popup.webContents.send("popup:data", { text }); popup.showInactive(); };
      if (popup.webContents.isLoading()) popup.webContents.once("did-finish-load", show); else show();
    } else if (what === "bar") showBar({ x: phys.x, y: phys.y }, { mode: "quick", text });
    else if (what.startsWith("studio:")) showStudio(what.slice(7));
  }, 600);
  const dir = process.env.KOLOM_SHOT_DIR;
  if (!dir) return;
  const win = () => (what === "popup" ? popup : what === "bar" ? bar : studio);
  const steps = (process.env.KOLOM_DEMO_STEPS || "").split("|||").filter(Boolean);
  let n = 0;
  const shoot = async () => {
    const w = win();
    const img = await w.webContents.capturePage();
    fs.writeFileSync(path.join(dir, `${what.replace(":", "-")}-${n}.png`), img.toPNG());
    if (n < steps.length) {
      await w.webContents.executeJavaScript(steps[n]).then((r) => r !== undefined && console.log("STEP", JSON.stringify(r))).catch((e) => console.log("step error", e.message));
      n++;
      setTimeout(shoot, 1500);
    } else { quitting = true; app.quit(); }
  };
  setTimeout(shoot, +(process.env.KOLOM_SHOT_DELAY || 4000));
}
