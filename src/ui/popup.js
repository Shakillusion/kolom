(async () => {
  const app = await KolomApp.init();
  const K = window.kolom;
  const $ = (id) => document.getElementById(id);
  let text = "";
  const review = new KolomReview({
    host: $("review"), mode: "popup", replaceLabel: "Replace",
    engine: () => app.engine, cfg: () => app.cfg,
    onReplace: (t) => K.popup.replace(t),
    onCopy: (t) => K.copy(t),
    onRecord: (t, r) => K.record(t, r),
    onRender: () => requestAnimationFrame(fit),
  });
  function fit() {
    const card = $("card");
    const scroll = document.querySelector(".rv-scroll");
    // natural height: everything except the scroll area, plus its content
    const extra = card.offsetHeight - (scroll ? scroll.clientHeight : 0);
    const want = extra + (scroll ? scroll.scrollHeight : 0) + 28;
    K.popup.size(Math.min(640, want));
  }
  function load(t) {
    text = t;
    $("orig").textContent = t.replace(/\s+/g, " ");
    $("src").value = t;
    document.body.classList.remove("editing");
    review.run(t);
  }
  K.popup.onData((d) => load(d.text));
  $("close").onclick = () => K.popup.close();
  $("settings").onclick = () => { K.popup.close(); K.showStudio("settings"); };
  $("edit").onclick = () => { document.body.classList.toggle("editing"); if (document.body.classList.contains("editing")) $("src").focus(); requestAnimationFrame(fit); };
  $("recheck").onclick = () => load($("src").value);
  $("src").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.ctrlKey) { e.preventDefault(); load($("src").value); } });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { K.popup.close(); return; }
    review.keydown(e);
  });
  window.addEventListener("resize", () => {});
})();
