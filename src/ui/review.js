/* Kolom review component: Fix (Grammarly-style underlines + suggestion cards)
   and Rewrite (one card per tone). Shared by the popup, Studio and Android. */
(function () {
  "use strict";
  const C = window.KolomCore;

  const ICON = {
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    checkAll: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>',
    bulb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z"/></svg>',
    chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
  };
  window.KolomIcons = ICON;

  const LANG_NOTE = { banglish: "Translated from Banglish", bangla: "Translated from Bangla", mixed: "Translated to English" };
  const GROUP_OF = { "word choice": "clarity", "word order": "clarity", translation: "translation" };
  const GROUPS = { correctness: ["Correctness", "red"], clarity: ["Clarity", "blue"], translation: ["Translation", "violet"] };
  const groupOf = (t) => GROUP_OF[(t || "").toLowerCase()] || "correctness";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const cap = (s) => (s || "").charAt(0).toUpperCase() + (s || "").slice(1);

  function errorText(e) {
    if (!e) return "";
    return e.message || String(e);
  }

  function ring(score) {
    const r = 10, c = 2 * Math.PI * r, off = c * (1 - (score || 0) / 100);
    const col = score >= 85 ? "var(--green)" : score >= 60 ? "var(--amber)" : "var(--red)";
    return `<svg class="ring" viewBox="0 0 26 26"><circle class="bgc" cx="13" cy="13" r="${r}"/><circle class="fg" cx="13" cy="13" r="${r}" stroke="${col}" stroke-dasharray="${c}" stroke-dashoffset="${off}"/></svg>`;
  }

  class Review {
    constructor(opts) {
      this.o = Object.assign({ mode: "popup", replaceLabel: "Replace" }, opts);
      this.host = opts.host;
      this.gen = 0;
      this.reset();
      this.host.innerHTML = "";
      this.host.classList.add("rv");
      this.host.addEventListener("click", (e) => this.onClick(e));
      this.host.addEventListener("mouseover", (e) => this.onHover(e, true));
      this.host.addEventListener("mouseout", (e) => this.onHover(e, false));
      if (this.o.empty) this.o.empty(this.host);
    }

    reset() {
      this.text = "";
      this.res = null;
      this.err = null;
      this.issues = [];
      this.interactive = false;
      this.variants = {};
      this.verr = {};
      this.customs = [];
      this.tab = "fix";
      this.selTone = null;
    }

    get engine() { return this.o.engine(); }
    get cfg() { return this.o.cfg(); }
    tones() { return (this.o.tones ? this.o.tones() : this.cfg.tones).filter((t) => C.TONE_MAP[t]); }

    /* ---------------- run ---------------- */
    run(text, startTab) {
      text = (text || "").trim();
      if (!text) return;
      const g = ++this.gen;
      this.reset();
      this.text = text;
      this.tab = startTab || "fix";
      this.toneKeys = this.tones();
      this.selTone = this.toneKeys[0] || null;
      this.render();
      const eng = this.engine;
      const alive = () => g === this.gen;
      const tones = this.toneKeys;
      if (this.cfg.economy) {
        eng.combined(text, tones).then((r) => { if (alive()) { this.onCheck(r); this.onVariants(r.variants || {}); } })
          .catch((e) => { if (alive()) { this.err = e; tones.forEach((k) => (this.verr[k] = e)); this.render(); } });
      } else {
        eng.check(text).then((r) => alive() && this.onCheck(r)).catch((e) => { if (alive()) { this.err = e; this.render(); } });
        if (tones.length) eng.variants(text, tones).then((v) => alive() && this.onVariants(v))
          .catch((e) => { if (alive()) { tones.forEach((k) => { if (!this.variants[k]) this.verr[k] = e; }); this.render(); } });
      }
    }

    regenerate(key) {
      const g = this.gen, text = this.text;
      this.toneKeys.forEach((k) => { delete this.variants[k]; delete this.verr[k]; });
      this.render();
      this.engine.variants(text, this.toneKeys, 1.0).then((v) => g === this.gen && this.onVariants(v))
        .catch((e) => { if (g === this.gen) { this.toneKeys.forEach((k) => (this.verr[k] = e)); this.render(); } });
    }

    ask(q) {
      q = (q || "").trim();
      if (!q || !this.text) return;
      const g = this.gen, key = "custom" + this.customs.length;
      const label = q.length <= 24 ? cap(q) : cap(q.slice(0, 22)) + "…";
      this.customs.unshift({ key, label, prompt: q, text: null, err: null });
      this.tab = "tone";
      this.selTone = key;
      this.render();
      this.engine.custom(this.text, q).then((t) => {
        if (g !== this.gen) return;
        const c = this.customs.find((x) => x.key === key);
        if (c) c.text = t;
        this.render();
      }).catch((e) => {
        if (g !== this.gen) return;
        const c = this.customs.find((x) => x.key === key);
        if (c) c.err = e;
        this.render();
      });
    }

    onCheck(res) {
      this.res = res;
      this.locate();
      this.render();
      if (this.o.onRecord) try { this.o.onRecord(this.text, res); } catch (e) { /* ignore */ }
    }

    onVariants(v) {
      for (const k of this.toneKeys) {
        if (v[k]) this.variants[k] = v[k];
        else if (!this.variants[k]) this.verr[k] = new Error("No version came back. Try again.");
      }
      this.render();
    }

    /* ---------------- issues model ---------------- */
    locate() {
      const orig = this.text, spans = [];
      const translated = !!LANG_NOTE[this.res.language];
      let pos = 0;
      this.issues = this.res.mistakes.map((m, n) => {
        const it = { m, n, state: "pending", start: null, end: null, group: groupOf(m.type), open: translated };
        const w = m.wrong;
        if (w && !translated) {
          let i = orig.indexOf(w, pos);
          if (i < 0) i = orig.indexOf(w);
          if (i < 0) {
            const lo = orig.toLowerCase().indexOf(w.toLowerCase());
            if (lo >= 0 && orig.substr(lo, w.length).toLowerCase() === w.toLowerCase()) i = lo;
          }
          if (i >= 0 && spans.every(([a, b]) => i >= b || i + w.length <= a)) {
            it.start = i; it.end = i + w.length;
            spans.push([i, i + w.length]);
            pos = i + w.length;
          }
        }
        return it;
      });
      this.interactive = !translated && this.issues.some((it) => it.start != null);
      const first = this.located().find((it) => it.state === "pending");
      this.active = first ? first.n : null;
    }

    located() { return this.issues.filter((it) => it.start != null).sort((a, b) => a.start - b.start); }
    pending() { return this.located().filter((it) => it.state === "pending"); }

    compose(final) {
      const out = [];
      let cur = 0;
      for (const it of this.located()) {
        out.push([this.text.slice(cur, it.start), null]);
        const wrong = this.text.slice(it.start, it.end);
        if (it.state === "dismissed") out.push([wrong, null]);
        else if (it.state === "accepted" || final) out.push([it.m.right, it.state === "accepted" ? "acc" : null, it]);
        else out.push([wrong, "u", it]);
        cur = it.end;
      }
      out.push([this.text.slice(cur), null]);
      return out;
    }

    corrected() {
      if (!this.res) return null;
      if (!this.interactive || !this.issues.some((it) => it.state === "dismissed")) return this.res.corrected;
      return this.compose(true).map((s) => s[0]).join("");
    }

    toneValue(key) {
      if (!key) return null;
      if (key.startsWith("custom")) { const c = this.customs.find((x) => x.key === key); return c && c.text; }
      return this.variants[key] || null;
    }

    value() { return this.tab === "fix" ? this.corrected() : this.toneValue(this.selTone); }

    setState(n, state) {
      const it = this.issues.find((x) => x.n === n);
      if (!it) return;
      it.state = state;
      if (state !== "pending") {
        const p = this.pending();
        const next = p.find((o) => o.start > it.start) || p[0];
        this.active = next ? next.n : null;
      } else this.active = n;
      this.render();
    }

    acceptAll() {
      this.pending().forEach((it) => (it.state = "accepted"));
      this.active = null;
      this.render();
    }

    /* ---------------- events ---------------- */
    onClick(e) {
      const t = e.target.closest("[data-act]");
      if (!t || !this.host.contains(t)) return;
      const act = t.dataset.act, n = t.dataset.n != null ? +t.dataset.n : null;
      switch (act) {
        case "tab": this.tab = t.dataset.tab; this.render(); break;
        case "open": {
          const it = this.issues.find((x) => x.n === n);
          if (it && it.state === "pending") { this.active = this.active === n && t.classList.contains("sg-top") ? null : n; this.render(); this.scrollToCard(n); }
          else if (it && !this.interactive) { it.open = !it.open; this.render(); }
          break;
        }
        case "accept": this.setState(n, "accepted"); break;
        case "dismiss": this.setState(n, "dismissed"); break;
        case "undo": this.setState(n, "pending"); break;
        case "acceptAll": this.acceptAll(); break;
        case "replace": this.replace(); break;
        case "copy": this.copy(t); break;
        case "tone": if (this.selTone !== t.dataset.key) { this.selTone = t.dataset.key; this.render(); } break;
        case "useTone": this.selTone = t.dataset.key; this.replace(); break;
        case "copyTone": this.copy(t, this.toneValue(t.dataset.key)); break;
        case "regen": this.regenerate(); break;
        case "retry": this.run(this.text, this.tab); break;
        case "ask": { const i = this.host.querySelector(".ask input"); this.ask(i.value); break; }
      }
    }

    onHover(e, on) {
      const el = e.target.closest("[data-hl]");
      if (!el) return;
      const n = el.dataset.hl;
      this.host.querySelectorAll(`[data-hl="${n}"]`).forEach((x) => x.classList.toggle("hl", on));
    }

    scrollToCard(n) {
      const card = this.host.querySelector(`.sg[data-hl="${n}"]`);
      if (card) card.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }

    replace() {
      const v = this.value();
      if (v && this.o.onReplace) this.o.onReplace(v, this.tab === "fix" ? "fix" : this.selTone);
    }

    copy(btn, val) {
      val = val || this.value();
      if (!val) return;
      if (this.o.onCopy) this.o.onCopy(val); else navigator.clipboard.writeText(val);
      if (btn) {
        const old = btn.innerHTML;
        btn.innerHTML = ICON.check + "Copied";
        setTimeout(() => { if (btn.isConnected) btn.innerHTML = old; }, 1200);
      }
    }

    /* keyboard: returns true when handled */
    keydown(e) {
      const inField = e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA");
      if (inField) {
        if (e.key === "Enter" && e.target.closest(".ask")) { e.preventDefault(); this.ask(e.target.value); return true; }
        return false;
      }
      if (!this.text) return false;
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); this.replace(); return true; }
      if (e.key === "Tab") { e.preventDefault(); this.tab = this.tab === "fix" ? "tone" : "fix"; this.render(); return true; }
      if (this.tab === "fix" && this.interactive) {
        const p = this.pending();
        const idx = p.findIndex((it) => it.n === this.active);
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          if (!p.length) return true;
          const ni = e.key === "ArrowDown" ? (idx + 1) % p.length : (idx - 1 + p.length) % p.length;
          this.active = p[ni].n; this.render(); this.scrollToCard(this.active);
          return true;
        }
        if ((e.key === "a" || e.key === "A") && this.active != null) { this.setState(this.active, "accepted"); return true; }
        if ((e.key === "d" || e.key === "D" || e.key === "Delete") && this.active != null) { this.setState(this.active, "dismissed"); return true; }
      }
      if (this.tab === "tone") {
        const keys = this.allToneKeys();
        const idx = keys.indexOf(this.selTone);
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          const ni = e.key === "ArrowDown" ? Math.min(keys.length - 1, idx + 1) : Math.max(0, idx - 1);
          this.selTone = keys[ni]; this.render();
          const card = this.host.querySelector(`.tn[data-key="${this.selTone}"]`);
          if (card) card.scrollIntoView({ block: "nearest", behavior: "smooth" });
          return true;
        }
      }
      if (/^[1-9]$/.test(e.key)) {
        const keys = this.allToneKeys(), k = keys[+e.key - 1];
        if (k) { this.tab = "tone"; this.selTone = k; this.render(); if (this.toneValue(k)) this.replace(); }
        return true;
      }
      return false;
    }

    allToneKeys() { return this.customs.map((c) => c.key).concat(this.toneKeys); }

    /* ---------------- render ---------------- */
    render() {
      const scrollEl = this.host.querySelector(".rv-scroll");
      const keep = scrollEl ? scrollEl.scrollTop : 0;
      const askEl = this.host.querySelector(".ask input");
      const askVal = askEl ? askEl.value : "";
      const askFocus = askEl && document.activeElement === askEl;
      this.host.innerHTML = this.headHTML() + `<div class="rv-scroll">${this.tab === "fix" ? this.fixHTML() : this.toneHTML()}</div>` + this.footHTML();
      const s2 = this.host.querySelector(".rv-scroll");
      if (s2) s2.scrollTop = keep;
      const a2 = this.host.querySelector(".ask input");
      if (a2) { a2.value = askVal; if (askFocus) a2.focus(); }
      if (this.o.onRender) this.o.onRender();
    }

    headHTML() {
      const r = this.res, lang = r && r.language;
      let status;
      if (this.err) status = `<span class="dot red"></span><span>Couldn't check this text</span>`;
      else if (!r) status = `<span class="spinner"></span><span class="dim">Checking your writing…</span>`;
      else if (LANG_NOTE[lang]) status = `<span class="rv-pill violet">${LANG_NOTE[lang]}</span>`;
      else if (!r.mistakes.length) status = `<span class="rv-pill green">Looks great</span>`;
      else {
        const left = this.interactive ? this.pending().length : r.mistakes.length;
        status = left ? `<span>${left} suggestion${left === 1 ? "" : "s"}</span>` : `<span class="rv-pill green">All done</span>`;
      }
      const score = r && r.score != null ? `<div class="rv-score" title="How correct and natural your original text was">${ring(r.score)}<span>Score <b>${r.score}</b></span></div>` : "";
      const left = r ? (this.interactive ? this.pending().length : 0) : null;
      const badge = left == null ? "" : `<span class="badge ${left ? "" : "zero"}">${left ? left : "✓"}</span>`;
      const tabs = `<div class="seg" role="tablist">
        <button data-act="tab" data-tab="fix" class="${this.tab === "fix" ? "on" : ""}">Fix ${badge}</button>
        <button data-act="tab" data-tab="tone" class="${this.tab === "tone" ? "on" : ""}">Rewrite</button></div>`;
      return `<div class="rv-head"><div class="rv-status">${status}</div>${score}</div><div class="row" style="margin-bottom:12px">${tabs}</div>`;
    }

    fixHTML() {
      if (this.err) return `<div class="rv-error">${esc(errorText(this.err))}<br><button class="btn btn-secondary btn-sm" data-act="retry">${ICON.refresh}Try again</button></div>`;
      const r = this.res;
      if (!r) {
        return `<div class="rv-doc"><div class="rv-text small rv-empty-line">${esc(this.text)}</div></div>
          <div class="rv-section">Suggestions</div>${[0, 1, 2].map(() => `<div class="sg" style="padding:12px"><div class="skeleton" style="width:${50 + Math.random() * 35}%"></div></div>`).join("")}`;
      }
      let html = "";
      if (this.interactive) {
        const segs = this.compose(false).map(([t, kind, it]) => {
          if (!kind) return esc(t);
          if (kind === "acc") return `<span class="acc">${esc(t)}</span>`;
          return `<span class="u u-${it.group}${it.n === this.active ? " active" : ""}" data-act="open" data-n="${it.n}" data-hl="${it.n}">${esc(t)}</span>`;
        }).join("");
        html += `<div class="rv-doc"><div class="rv-text">${segs}</div></div>`;
      } else {
        html += `<div class="rv-doc"><div class="rv-text">${esc(r.corrected)}</div></div>`;
      }

      if (r.mistakes.length) {
        const translated = !!LANG_NOTE[r.language];
        const title = this.interactive ? "Suggestions" : translated ? "How it translates" : "What changed";
        const all = this.interactive && this.pending().length > 1
          ? `<button class="btn btn-ghost btn-sm right" data-act="acceptAll">${ICON.checkAll}Accept all</button>` : "";
        html += `<div class="rv-section">${title}<span class="count">${this.issues.length}</span>${all}</div>`;
        const order = this.interactive ? this.located().concat(this.issues.filter((i) => i.start == null)) : this.issues;
        html += order.map((it) => this.cardHTML(it)).join("");
      } else {
        html += `<div class="rv-section"></div><div class="rv-allgood">${ICON.check}<span>No mistakes found. Nice writing.</span></div>`;
      }
      if (r.tip) html += `<div class="rv-section">Tip</div><div class="rv-tip"><h5>${ICON.bulb}For next time</h5><p>${esc(r.tip)}</p></div>`;
      if (r.upgrades && r.upgrades.length) {
        html += `<div class="rv-section">Better words</div><div class="rv-words">` + r.upgrades.map((u) =>
          `<div class="rv-word"><div class="pair"><span class="b">${esc(u.basic)}</span><span class="muted">  →  </span><span class="g">${esc(u.better)}</span></div>${u.example ? `<div class="ex">${esc(u.example)}</div>` : ""}</div>`).join("") + `</div>`;
      }
      return html;
    }

    cardHTML(it) {
      const m = it.m, [gname, color] = GROUPS[it.group];
      const kind = cap(m.type);
      const cat = kind && kind.toLowerCase() !== gname.toLowerCase() ? `${gname} · ${kind}` : gname;
      const actionable = this.interactive && it.start != null;
      const open = actionable ? it.state === "pending" && it.n === this.active : !!it.open;
      const live = actionable && it.state === "pending";
      const done = it.state !== "pending";
      const change = !m.wrong ? `<span class="muted">Add</span> <span class="r">${esc(m.right)}</span>`
        : !m.right ? `<span class="w">${esc(m.wrong)}</span> <span class="muted">remove</span>`
          : `<span class="w">${esc(m.wrong)}</span><span class="arrow">→</span><span class="r">${esc(m.right)}</span>`;
      let right = "";
      if (it.state === "accepted") right = `<span class="sg-state ok">Accepted</span>`;
      else if (it.state === "dismissed") right = `<button class="btn btn-ghost btn-sm" data-act="undo" data-n="${it.n}">${ICON.undo}Undo</button>`;
      else if (actionable && !open) right = `<span class="sg-cat">${esc(gname)}</span>`;
      else if (!actionable && !open) right = `<span class="sg-cat">${esc(kind || gname)}</span>`;
      const body = `<div class="sg-body">
        <div class="sg-change">${m.wrong ? `<span class="w">${esc(m.wrong)}</span>` : ""}${m.right ? `<span class="r" ${live ? `data-act="accept" data-n="${it.n}" title="Accept"` : ""}>${esc(m.right)}</span>` : `<span class="muted">remove</span>`}</div>
        ${m.why ? `<div class="sg-why">${esc(m.why)}</div>` : ""}
        ${live ? `<div class="sg-actions">
          <button class="btn btn-accept btn-sm" data-act="accept" data-n="${it.n}">${ICON.check}Accept</button>
          <button class="btn btn-ghost btn-sm" data-act="dismiss" data-n="${it.n}">${ICON.trash}Dismiss</button>
          ${this.o.mode !== "android" ? `<span class="hint"><kbd>A</kbd><kbd>D</kbd><kbd>↑</kbd><kbd>↓</kbd></span>` : ""}</div>` : ""}
      </div>`;
      return `<div class="sg ${open ? "open" : ""} ${done ? "done" : ""}" data-hl="${it.n}">
        <div class="sg-top" ${done ? "" : `data-act="open" data-n="${it.n}"`}><span class="dot ${done ? "gray" : color}"></span>${open ? `<div class="sg-sum sg-open-cat">${esc(cat)}</div>` : `<div class="sg-sum">${change}</div>`}${right}</div>${body}</div>`;
    }

    toneHTML() {
      const ask = `<div class="ask">${ICON.spark.replace("<svg", '<svg class="lead"')}<input placeholder="Ask for a change: shorter, more formal, add a sorry…" spellcheck="false"><button class="icon-btn" data-act="ask" title="Ask">${ICON.send}</button></div><div style="height:10px"></div>`;
      const cards = [];
      let num = 1;
      for (const c of this.customs) cards.push(this.toneCard(c.key, c.label, c.prompt, c.text, c.err, num++));
      for (const k of this.toneKeys) cards.push(this.toneCard(k, C.TONE_MAP[k].label, C.TONE_MAP[k].hint, this.variants[k], this.verr[k], num++));
      if (!cards.length) cards.push(`<div class="muted" style="padding:10px">Turn on some styles in Settings → Writing.</div>`);
      return ask + cards.join("");
    }

    toneCard(key, name, hint, text, err, num) {
      const sel = key === this.selTone;
      let body;
      if (err && !text) body = `<div class="tn-err">${esc(errorText(err))}</div>`;
      else if (text == null) body = `<div class="skeleton" style="width:92%"></div><div class="skeleton" style="width:68%"></div>`;
      else body = `<div class="tn-text">${esc(text)}</div>`;
      const numHint = num <= 9 && this.o.mode !== "android" ? `<kbd class="tn-num">${num}</kbd>` : "";
      return `<div class="tn ${sel ? "sel" : ""}" data-act="tone" data-key="${key}">
        <div class="tn-top"><span class="tn-name">${esc(name)}</span><span class="tn-hint">${esc(hint)}</span>${numHint}</div>
        ${body}
        <div class="tn-actions">
          <button class="btn btn-primary btn-sm" data-act="useTone" data-key="${key}" ${text ? "" : "disabled"}>${esc(this.o.replaceLabel)} ${this.o.mode !== "android" ? "<kbd>↵</kbd>" : ""}</button>
          <button class="btn btn-ghost btn-sm" data-act="copyTone" data-key="${key}" ${text ? "" : "disabled"}>${ICON.copy}Copy</button>
          ${key.startsWith("custom") ? "" : `<button class="btn btn-ghost btn-sm" data-act="regen" style="margin-left:auto">${ICON.refresh}New versions</button>`}
        </div></div>`;
    }

    footHTML() {
      if (this.tab === "tone") return "";
      const v = this.value();
      const pend = this.interactive ? this.pending().length : 0;
      const label = this.interactive && pend ? `${esc(this.o.replaceLabel)} with all fixes` : esc(this.o.replaceLabel);
      const kb = this.o.mode !== "android" ? " <kbd>↵</kbd>" : "";
      return `<div class="rv-foot"><div class="rv-actions">
        <button class="btn btn-primary btn-lg grow" data-act="replace" ${v ? "" : "disabled"}>${label}${kb}</button>
        <button class="btn btn-secondary btn-lg" data-act="copy" ${v ? "" : "disabled"}>${ICON.copy}Copy</button></div></div>`;
    }
  }

  window.KolomReview = Review;
})();
