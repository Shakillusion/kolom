// Renders src/ui/logo.svg into resources/icon.ico (multi-size) and resources/tray.png.
const { app, BrowserWindow } = require("electron");
const fs = require("fs");
const path = require("path");
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const svg = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "logo.svg"), "utf8");
  const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
  const win = new BrowserWindow({ show: false, width: 256, height: 256, transparent: true, frame: false, webPreferences: { offscreen: true } });
  const pngs = [];
  for (const s of sizes) {
    win.setContentSize(s, s);
    const html = `<html><body style="margin:0;background:transparent;overflow:hidden">${svg.replace("<svg ", `<svg width="${s}" height="${s}" `)}</body></html>`;
    await win.loadURL("data:text/html;base64," + Buffer.from(html).toString("base64"));
    await new Promise((r) => setTimeout(r, 150));
    const img = await win.webContents.capturePage({ x: 0, y: 0, width: s, height: s });
    pngs.push({ s, buf: img.resize({ width: s, height: s }).toPNG() });
  }
  const out = path.join(__dirname, "..", "resources");
  fs.writeFileSync(path.join(out, "tray.png"), pngs.find((p) => p.s === 32).buf);
  fs.writeFileSync(path.join(out, "icon-256.png"), pngs.find((p) => p.s === 256).buf);
  const head = Buffer.alloc(6); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let offset = 6 + 16 * pngs.length;
  const dirs = [], datas = [];
  for (const p of pngs) {
    const d = Buffer.alloc(16);
    d.writeUInt8(p.s >= 256 ? 0 : p.s, 0); d.writeUInt8(p.s >= 256 ? 0 : p.s, 1);
    d.writeUInt16LE(1, 4); d.writeUInt16LE(32, 6); d.writeUInt32LE(p.buf.length, 8); d.writeUInt32LE(offset, 12);
    offset += p.buf.length; dirs.push(d); datas.push(p.buf);
  }
  fs.writeFileSync(path.join(out, "icon.ico"), Buffer.concat([head, ...dirs, ...datas]));
  console.log("icons written");
  app.quit();
});
