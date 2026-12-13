(async () => {
  const app = await KolomApp.init();
  const K = window.kolom, C = window.KolomCore, I = window.KolomIcons, esc = app.esc;
  const $ = (id) => document.getElementById(id);
  let st = {}, gen = 0, hideTimer = null, hovering = false;

  const LOGO = `<img class="logo" src="logo.svg" alt="">`;
  const X = `<button class="icon-btn" data-act="close" title="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>`;
  const EXPAND = `<button class="icon-btn" data-act="review" title="Open full review: every mistake explained"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/></svg></button>`;

  function fit() {
    requestAnimationFrame(() => {
      const r = $("wrap").getBoundingClientRect();
      K.bar.size(Math.ceil(r.width) + 24, Math.ceil(r.height) + 24);
    });
  }

  function scheduleHide(ms) {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (hovering) return scheduleHide(2000);
      $("bar").classList.add("out");
      setTimeout(() => K.bar.close(), 260);
    }, ms);
  }

  function render() {
    const b = $("bar");
    b.classList.remove("out");
    let h = LOGO;
    if (st.mode === "message") {
      h += `<div class="status">${esc(st.message)}</div>` + X;
    } else if (st.phase === "fixing") {
      // Full bar right away: the tones are there (still loading) while the fix is on its way.
      h += `<div class="status"><span class="spinner"></span><span class="dim">Fixing…</span></div><div class="sep"></div><div class="tones">`;
      for (const k of st.tones) h += `<button class="tone ${st.variants[k] ? "" : "loading"}" data-act="wait" data-key="${k}">${esc(C.TONE_MAP[k].label)}</button>`;
      h += `</div><div class="sep"></div>` + EXPAND + X;
    } else if (st.phase === "error") {
      h += `<div class="status err">${esc(st.error)}</div><button class="btn btn-ghost btn-sm" data-act="retry">Retry</button>` + X;
    } else {
      const r = st.res, n = r.mistakes.length;
      const label = r.language && r.language !== "english" ? "Translated" : n ? `${n} fix${n === 1 ? "" : "es"}` : "Looks good";
      h += `<div class="status"><span class="ok">${I.check}</span>${st.note ? `<span class="dim">${esc(st.note)}</span>` : st.applied && st.applied !== "fix" ? esc(C.TONE_MAP[st.applied] ? C.TONE_MAP[st.applied].label : "") : label}</div><div class="sep"></div><div class="tones">`;
      for (const k of st.tones) {
        // Tones always stay on the bar. If they couldn't load (free limit for the minute), a click fetches just that one.
        const v = st.variants[k], cls = st.applied === k ? "on" : v ? "" : st.verr ? "retry" : "loading";
        h += `<button class="tone ${cls} ${st.busy === k ? "busy" : ""}" data-act="tone" data-key="${k}" ${!v && st.verr ? 'title="Click to write this tone"' : ""}>${esc(C.TONE_MAP[k].label)}</button>`;
      }
      h += `</div><div class="sep"></div>`;
      h += `<button class="icon-btn" data-act="undo" title="${st.applied === "fix" ? "Undo: put your original text back" : "Back to the corrected text"}">${I.undo}</button>` + EXPAND + X;
    }
    b.innerHTML = h;
    fit();
  }

  async function apply(text, key) {
    st.busy = key; render();
    const ok = await K.bar.apply(text);
    st.busy = null;
    if (ok) st.applied = key;
    render();
    scheduleHide(12000);
  }

  async function run(text) {
    const g = ++gen;
    st = { mode: "quick", phase: "fixing", text, tones: app.cfg.quickTones.length ? app.cfg.quickTones : app.cfg.tones.slice(0, 7), variants: {}, applied: null };
    render();
    clearTimeout(hideTimer);
    const eng = app.engine;
    const loadTones = (keys) => eng.variants(text, keys)
      .then((v) => { if (g === gen) { Object.assign(st.variants, v); st.verr = st.tones.some((k) => !st.variants[k]); render(); } })
      .catch(() => { if (g === gen) { st.verr = true; render(); } });
    // One automatic retry a little later: the per-minute free limit is usually clear by then.
    loadTones(st.tones).then(() => { if (g === gen && st.verr) setTimeout(() => { if (g === gen && st.verr) loadTones(st.tones.filter((k) => !st.variants[k])); }, 15000); });
    try {
      const res = await eng.check(text);
      if (g !== gen) return;
      st.res = res; st.phase = "done";
      K.record(text, res);
      if (res.corrected.trim() !== text.trim()) await apply(res.corrected, "fix");
      else { st.applied = "fix"; render(); scheduleHide(12000); }
    } catch (e) {
      if (g !== gen) return;
      st.phase = "error"; st.error = e.message || String(e);
      render();
      scheduleHide(9000);
    }
  }

  $("bar").addEventListener("click", async (e) => {
    const t = e.target.closest("[data-act]");
    if (!t) return;
    const act = t.dataset.act;
    if (act === "close") { K.bar.close(); }
    else if (act === "review") { K.bar.review(); }
    else if (act === "retry") { run(st.text); }
    else if (act === "undo") {
      if (st.applied === "fix" || !st.res) { await K.bar.undo(); st.applied = null; render(); }
      else apply(st.res.corrected, "fix");
    } else if (act === "tone") {
      const k = t.dataset.key, v = st.variants[k];
      if (v && st.applied !== k) { hidePreview(); apply(v, k); }
      else if (!v && st.verr && !st.busy) {
        const g = gen;
        st.busy = k; st.note = ""; render();
        try {
          const one = await app.engine.variants(st.text, [k]);
          if (g !== gen) return;
          st.busy = null;
          if (one[k]) { st.variants[k] = one[k]; hidePreview(); apply(one[k], k); return; }
          st.note = "No version came back. Try again.";
        } catch (err) {
          if (g !== gen) return;
          st.busy = null; st.note = err.message || "Couldn't write this tone. Try again.";
        }
        render(); scheduleHide(12000);
      }
    }
  });

  function hidePreview() { $("preview").classList.remove("show"); fit(); }
  $("bar").addEventListener("mouseover", (e) => {
    const t = e.target.closest(".tone");
    if (!t) return;
    const k = t.dataset.key, v = st.variants[k];
    $("pvName").textContent = C.TONE_MAP[k].label + " · " + C.TONE_MAP[k].hint;
    $("pvText").textContent = v || (st.verr ? "Your free AI limit was busy. Click to write this tone now." : "Writing this version…");
    $("preview").classList.add("show");
    fit();
  });
  $("bar").addEventListener("mouseleave", hidePreview);
  document.addEventListener("mouseenter", () => { hovering = true; });
  document.addEventListener("mouseleave", () => { hovering = false; });

  K.bar.onData((d) => {
    hidePreview();
    if (d.mode === "message") { st = { mode: "message", message: d.message }; render(); scheduleHide(2600); }
    else run(d.text);
  });
})();
