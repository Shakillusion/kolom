"use strict";
const { contextBridge, ipcRenderer } = require("electron");

const on = (ch) => (fn) => {
  const h = (e, ...a) => fn(...a);
  ipcRenderer.on(ch, h);
  return () => ipcRenderer.removeListener(ch, h);
};

contextBridge.exposeInMainWorld("kolom", {
  platform: "windows",
  http: (req) => ipcRenderer.invoke("http", req),
  getSettings: () => ipcRenderer.invoke("cfg:get"),
  saveSettings: (cfg) => ipcRenderer.invoke("cfg:set", cfg),
  onSettings: on("cfg:changed"),
  getJournal: () => ipcRenderer.invoke("journal:get"),
  record: (text, res) => ipcRenderer.invoke("journal:record", text, res),
  setJournal: (d) => ipcRenderer.invoke("journal:set", d),
  onJournal: on("journal:changed"),
  info: () => ipcRenderer.invoke("app:info"),
  openUrl: (u) => ipcRenderer.send("open:url", u),
  copy: (t) => ipcRenderer.send("clipboard:write", t),
  showStudio: (page) => ipcRenderer.send("studio:show", page),
  quit: () => ipcRenderer.send("app:quit"),
  openApps: () => ipcRenderer.invoke("apps:open"),
  popup: {
    onData: on("popup:data"),
    replace: (t) => ipcRenderer.invoke("popup:replace", t),
    close: () => ipcRenderer.send("popup:close"),
    size: (h) => ipcRenderer.send("popup:size", h),
  },
  bar: {
    onData: on("bar:data"),
    apply: (t) => ipcRenderer.invoke("bar:apply", t),
    undo: () => ipcRenderer.invoke("bar:undo"),
    size: (w, h) => ipcRenderer.send("bar:size", w, h),
    close: () => ipcRenderer.send("bar:close"),
    review: () => ipcRenderer.send("bar:review"),
  },
  studio: {
    onPage: on("studio:page"),
    onText: on("studio:text"),
    onCheck: on("studio:check"),
    onHotkeysFailed: on("hotkeys:failed"),
  },
});
