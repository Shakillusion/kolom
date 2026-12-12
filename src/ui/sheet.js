(async () => {
  "use strict";
  const app = await KolomApp.init();
  const K = window.kolom;
  const $ = (id) => document.getElementById(id);
  const text = K.sheet.text() || "";
  const readOnly = K.sheet.readOnly();
  $("orig").textContent = text.replace(/\s+/g, " ");
  $("close").onclick = () => K.sheet.close();
  $("scrim").onclick = () => K.sheet.close();

  if (!app.engine.ready()) {
    $("review").innerHTML = `<div class="note">Kolom needs a free AI key first.<br><br><button class="btn btn-primary" id="openSettings">Add key in Kolom</button></div>`;
    $("openSettings").onclick = () => K.sheet.openSettings();
    return;
  }
  if (!text.trim()) {
    $("review").innerHTML = `<div class="note">Select some text first, then tap Kolom in the menu.</div>`;
    return;
  }
  const lead = text.match(/^\s*/)[0], trail = text.match(/\s*$/)[0];
  const review = new KolomReview({
    host: $("review"), mode: "android", replaceLabel: readOnly ? "Copy" : "Replace",
    engine: () => app.engine, cfg: () => app.cfg,
    onReplace: (t) => {
      if (readOnly) { K.copy(t); setTimeout(() => K.sheet.close(), 400); }
      else K.sheet.replace(lead + t + trail);
    },
    onCopy: (t) => K.copy(t),
    onRecord: (t, r) => K.record(t, r),
  });
  review.run(text);
})();
