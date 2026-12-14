(async () => {
  "use strict";
  const app = await KolomApp.init();
  const K = window.kolom, C = window.KolomCore, I = window.KolomIcons, esc = app.esc;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const isAndroid = K.platform === "android";
  let journal = C.Journal.load(await K.getJournal());
  let current = null;

  const TITLES = { write: "Write", progress: "Progress", practice: "Practice", settings: "Settings" };

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove("show"), 1800);
  }

  function show(page) {
    if (!TITLES[page]) page = "write";
    current = page;
    $$("#nav a").forEach((a) => a.classList.toggle("on", a.dataset.page === page));
    $$(".page").forEach((p) => p.classList.toggle("on", p.id === "page-" + page));
    $("#pageTitle").textContent = "";
    const pg = $("#page-" + page);
    if (pg && page !== "write") pg.scrollTop = 0;
    if (page === "progress") renderProgress();
    if (page === "practice") renderPractice();
    if (page === "settings") renderSettings();
    if (page === "write") setTimeout(() => $("#editor").focus(), 30);
  }
  $$("#nav a").forEach((a) => (a.onclick = () => show(a.dataset.page)));

  /* ---------------- sidebar ---------------- */
  function renderSide() {
    const p = app.engine.primary();
    const ready = !!p;
    const prov = p ? C.PROVIDERS[p.provider].name + (p.model ? " · " + p.model : "") : "Add a free key to start";
    $("#conn").innerHTML = `<span class="dot ${ready ? "green" : "red"}"></span><div><b>${ready ? "Connected" : "No AI key"}</b><small>${esc(prov)}</small></div>`;
    $("#conn").onclick = () => show("settings");
    if (!isAndroid) {
      const hk = app.cfg.hotkeys;
      $("#sideKeys").innerHTML = `<div>Review<span class="k">${app.kbd(hk.popup)}</span></div><div>Quick fix<span class="k">${app.kbd(hk.quick)}</span></div>`;
    }
  }

  /* ---------------- write ---------------- */
  function emptyState(host) {
    const hk = app.cfg.hotkeys;
    const banner = app.engine.ready() ? "" : `<div class="keybanner"><div><b>Add your free AI key</b><span>Kolom needs one to work. It takes a minute.</span></div><button class="btn btn-primary btn-sm" id="goKey">Add key</button></div>`;
    host.innerHTML = banner + `<div class="empty">
      <h3>Try an example</h3>
      <div class="ex" data-ex="i will not came office tomorow becaus i am sick, please inform to manager"><span class="tag red">Mistakes</span><p>i will not came office tomorow becaus i am sick, please inform to manager</p></div>
      <div class="ex" data-ex="ami kal office e jabo na, boss ke bolo plz. porshu theke abar ashbo"><span class="tag violet">Banglish</span><p>ami kal office e jabo na, boss ke bolo plz. porshu theke abar ashbo</p></div>
      <div class="ex" data-ex="ask client for payment, invoice 2 weeks late, polite but clear"><span class="tag green">Rough idea</span><p>ask client for payment, invoice 2 weeks late, polite but clear</p></div>
      ${isAndroid ? `<div class="anywhere"><h4>Use Kolom in any app</h4><p>Best way: switch to <b>Kolom Keyboard</b> (Settings → Kolom Keyboard). Then tap <b>Fix</b>, <b>Tones</b> or <b>Explain</b> above the keys while you type. You can also select text, tap <b>⋮</b>, then <b>Kolom: fix &amp; rewrite</b>.</p></div>` : ""}${isAndroid ? "" : `<div class="anywhere"><h4>Use Kolom in any app</h4><p>Select text in any app (browser, chat, email, Word) and press a shortcut.</p>
        <div class="line">Review every mistake, change the tone<span class="k">${app.kbd(hk.popup)}</span></div>
        <div class="line">Fix instantly, then pick a tone<span class="k">${app.kbd(hk.quick)}</span></div>
        <div class="line">Open this window<span class="k">${app.kbd(hk.studio)}</span></div></div>`}
    </div>`;
    $$(".ex", host).forEach((e) => (e.onclick = () => { $("#editor").value = e.dataset.ex; updateCount(); check(); }));
    const gk = $("#goKey", host);
    if (gk) gk.onclick = () => show("settings");
  }

  $("#page-write").innerHTML = `
    <div class="page-head"><div><h1>Write</h1><p>Write or paste anything: English, Banglish, or a rough idea.</p></div></div>
    <div class="write-grid">
      <div class="editor">
        <textarea id="editor" class="selectable" spellcheck="false" placeholder="Start writing…"></textarea>
        <div class="editor-bar"><span class="count" id="count">0 words</span><span class="grow"></span>
          <button class="btn btn-ghost btn-sm" id="clear">Clear</button>
          ${isAndroid ? `<button class="btn btn-ghost btn-sm" id="pasteBtn">Paste</button>` : ""}
          <button class="btn btn-ghost btn-sm" id="copyAll">${I.copy}Copy</button>
          <button class="btn btn-primary btn-sm" id="checkBtn">Check <kbd>Ctrl</kbd><kbd>↵</kbd></button></div>
      </div>
      <div class="panel"><div id="review"></div></div>
    </div>`;

  const review = new KolomReview({
    host: $("#review"), mode: isAndroid ? "android" : "studio", replaceLabel: "Apply",
    engine: () => app.engine, cfg: () => app.cfg,
    onReplace: (t) => { $("#editor").value = t; updateCount(); toast("Applied to your text"); },
    onCopy: (t) => { K.copy(t); },
    onRecord: (t, r) => K.record(t, r),
    empty: emptyState,
  });

  function updateCount() {
    const v = $("#editor").value.trim();
    const n = v ? v.split(/\s+/).length : 0;
    $("#count").textContent = `${n} word${n === 1 ? "" : "s"} · ${v.length} characters`;
  }
  function check() {
    const v = $("#editor").value;
    if (!v.trim()) { $("#editor").focus(); return; }
    if (!app.engine.ready()) { toast("Add a free AI key first"); show("settings"); return; }
    review.run(v);
  }
  $("#editor").addEventListener("input", updateCount);
  $("#editor").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.ctrlKey) { e.preventDefault(); check(); } });
  $("#checkBtn").onclick = check;
  if ($("#pasteBtn")) $("#pasteBtn").onclick = () => { const t = K.paste ? K.paste() : ""; if (t) { $("#editor").value = t; updateCount(); check(); } else toast("Clipboard is empty"); };
  $("#clear").onclick = () => { $("#editor").value = ""; updateCount(); emptyState($("#review")); review.gen++; review.text = ""; $("#editor").focus(); };
  $("#copyAll").onclick = () => { const v = $("#editor").value; if (v) { K.copy(v); toast("Copied"); } };
  document.addEventListener("keydown", (e) => {
    if (current !== "write" || e.target.closest("textarea, input, select")) return;
    review.keydown(e);
  });

  /* ---------------- progress ---------------- */
  function spark(scores) {
    const W = 560, H = 150, P = 22;
    if (scores.length < 2) return `<div class="zero" style="padding:40px 0">Check a few texts to see your score trend.</div>`;
    const xs = (i) => P + (i * (W - P * 2)) / (scores.length - 1);
    const ys = (v) => H - 18 - (v / 100) * (H - 36);
    const pts = scores.map((v, i) => `${xs(i).toFixed(1)},${ys(v).toFixed(1)}`);
    const grid = [0, 50, 100].map((v) => `<line class="grid" x1="${P}" x2="${W - P}" y1="${ys(v)}" y2="${ys(v)}"/><text x="0" y="${ys(v) + 3.5}">${v}</text>`).join("");
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${grid}
      <path class="area" d="M${pts[0]} L${pts.join(" L")} L${xs(scores.length - 1)},${H - 18} L${xs(0)},${H - 18} Z"/>
      <polyline class="ln" points="${pts.join(" ")}"/></svg>`;
  }

  function renderProgress() {
    const d = journal, J = C.Journal;
    const avg = J.avgScore(d), first = J.firstAvg(d), streak = J.streak(d);
    const delta = avg != null && first != null && d.scores.length >= 12 ? avg - first : null;
    const week = J.weekActivity(d);
    const types = J.typeCounts(d).slice(0, 7);
    const max = types.length ? types[0][1] : 1;
    const head = `<div class="page-head"><div><h1>Progress</h1><p>Every mistake Kolom fixes becomes a lesson. Here is how you are doing.</p></div></div>`;
    if (!d.checks) {
      $("#page-progress").innerHTML = head + `<div class="box zero"><h3>Nothing here yet</h3>Check your first text and your progress will show up here.</div>`;
      return;
    }
    const scoreCls = (s) => (s >= 85 ? "hi" : s >= 60 ? "mid" : "lo");
    $("#page-progress").innerHTML = head + `
      <div class="stats">
        <div class="stat"><div class="lbl">Average score</div><div class="val">${avg ?? "–"}</div><div class="sub">${delta != null ? `<span class="delta ${delta >= 0 ? "up" : "down"}">${delta >= 0 ? "+" : ""}${delta}</span> since you started` : "last 20 checks"}</div></div>
        <div class="stat"><div class="lbl">Mistakes fixed</div><div class="val">${d.mistakes_fixed}</div><div class="sub">in ${d.checks} check${d.checks === 1 ? "" : "s"}</div></div>
        <div class="stat"><div class="lbl">Day streak</div><div class="val">${streak}</div><div class="week">${week.map((w) => `<i class="${w.on ? "on" : ""}" title="${w.day.toDateString()}"></i>`).join("")}</div></div>
        <div class="stat"><div class="lbl">Practice</div><div class="val">${d.practice.right}</div><div class="sub">correct answers · ${d.practice.wrong} missed</div></div>
      </div>
      <div class="grid2">
        <div class="box"><h3>Score trend</h3><div class="cap">Your last ${Math.min(30, d.scores.length)} checks. Higher is better.</div>${spark(d.scores.slice(-30))}</div>
        <div class="box"><h3>Your most common mistakes</h3><div class="cap">Focus on the top one this week.</div>
          <div class="bars">${types.map(([t, n]) => `<div class="barrow"><span class="name">${esc(t.charAt(0).toUpperCase() + t.slice(1))}</span><div class="track"><div class="fill" style="width:${(n / max) * 100}%"></div></div><span class="n">${n}</span></div>`).join("") || `<div class="muted">No mistakes yet.</div>`}</div></div>
      </div>
      ${d.upgrades.length ? `<div class="box" style="margin-top:14px"><h3>Word bank</h3><div class="cap">Better words Kolom suggested to you.</div><div class="wordbank">${d.upgrades.slice(-12).reverse().map((u) => `<div class="wb"><div class="p"><s>${esc(u.basic)}</s>  →  <b>${esc(u.better)}</b></div>${u.example ? `<div class="e">${esc(u.example)}</div>` : ""}</div>`).join("")}</div></div>` : ""}
      <div class="box" style="margin-top:14px"><h3>Recent</h3><div class="cap">Your latest checks.</div><div class="hist">${dedupe(d.history).slice(-8).reverse().map((h) =>
        `<div class="hrow"><span class="sc ${scoreCls(h.score ?? 0)}">${h.score ?? "–"}</span><div><div class="o">${esc(h.original)}</div><div class="c">${esc(h.corrected)}</div></div></div>`).join("")}</div></div>`;
  }
  function dedupe(h) {
    const seen = new Set(), out = [];
    for (let i = h.length - 1; i >= 0; i--) { const k = h[i].original.trim(); if (!seen.has(k)) { seen.add(k); out.unshift(h[i]); } }
    return out;
  }

  /* ---------------- practice ---------------- */
  let pItem = null;
  function renderPractice() {
    const head = `<div class="page-head"><div><h1>Practice</h1><p>Your own past mistakes, as quick exercises. Get each one right twice to master it.</p></div></div>`;
    pItem = C.Journal.nextPractice(journal, pItem);
    if (!pItem) {
      $("#page-practice").innerHTML = head + `<div class="box zero"><h3>No exercises yet</h3>Check some of your writing first. Kolom turns your mistakes into practice.</div>`;
      return;
    }
    const ctx = pItem.context || pItem.wrong;
    const i = ctx.indexOf(pItem.wrong);
    const ctxHTML = i >= 0 ? esc(ctx.slice(0, i)) + `<mark>${esc(pItem.wrong)}</mark>` + esc(ctx.slice(i + pItem.wrong.length)) : `<mark>${esc(ctx)}</mark>`;
    const left = C.Journal.practicePool(journal).length;
    $("#page-practice").innerHTML = head + `<div class="prac"><div class="flash">
      <div class="kind"><span class="dot red"></span>Fix the highlighted part · ${esc(pItem.type || "mistake")}</div>
      <div class="ctx">${ctxHTML}</div>
      <div class="ask-row"><input class="input" id="pAns" placeholder="Type the correct words" spellcheck="false"><button class="btn btn-primary btn-lg" id="pCheck">Check</button><button class="btn btn-ghost btn-lg" id="pSkip">Skip</button></div>
      <div class="result" id="pRes"></div></div>
      <div class="prac-meta"><span><b>${left}</b> to practise</span><span><b>${journal.practice.right}</b> correct</span><span><b>${journal.practice.wrong}</b> missed</span></div></div>`;
    const ans = $("#pAns");
    ans.focus();
    let done = false;
    const go = () => {
      if (done) return renderPractice();
      if (!ans.value.trim()) return ans.focus();
      const good = C.Journal.answer(journal, pItem, ans.value);
      K.setJournal(journal);
      done = true;
      const r = $("#pRes");
      r.className = "result show " + (good ? "good" : "bad");
      r.innerHTML = (good ? "<b>Correct.</b>" : `<b>Not quite.</b> The answer is “${esc(pItem.right)}”.`) + (pItem.why ? `<div class="why">${esc(pItem.why)}</div>` : "");
      $("#pCheck").textContent = "Next";
      $("#pCheck").focus();
    };
    $("#pCheck").onclick = go;
    ans.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
    $("#pSkip").onclick = renderPractice;
  }

  /* ---------------- settings ---------------- */
  let saveTimer = null;
  function saveSoon(msg) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      const r = await app.save();
      renderSide();
      if (r && r.failed && r.failed.length) toast("Shortcut in use by another app: " + r.failed.join(", "));
      else if (msg !== false) toast(msg || "Saved");
    }, 350);
  }

  /* apps where Kolom is off (Windows) */
  const COMMON_APPS = [["Figma", "Figma"], ["Photoshop", "Adobe Photoshop"], ["Illustrator", "Adobe Illustrator"],
    ["AfterFX", "Adobe After Effects"], ["Adobe Premiere Pro", "Adobe Premiere Pro"], ["Code", "Visual Studio Code"]];
  let appPicker = null; // open apps, while the picker is showing
  function renderOffApps() {
    const box = $("#offApps");
    if (!box) return;
    const off = app.cfg.offApps;
    const isOff = (exe) => off.some((a) => a.exe.toLowerCase() === exe.toLowerCase());
    const rows = off.map((a, i) => `<div class="item"><div class="t"><b>${esc(a.name)}</b><span>Kolom is off here · ${esc(a.exe)}.exe</span></div>
      <button class="btn btn-ghost btn-sm" data-on-app="${i}">Turn Kolom back on</button></div>`).join("");
    const quick = COMMON_APPS.filter(([exe]) => !isOff(exe))
      .map(([exe, name]) => `<button class="chip" data-add-app="${esc(exe)}" data-name="${esc(name)}">+ ${esc(name)}</button>`).join("");
    let picker = "";
    if (appPicker) {
      const list = appPicker.filter((a) => !isOff(a.exe));
      picker = `<div class="item" style="display:block"><div class="t" style="margin-bottom:8px"><b>Open apps</b><span>Click an app to turn Kolom off there.</span></div>
        <div class="tone-picks">${list.length ? list.map((a) => `<button class="chip" data-add-app="${esc(a.exe)}" data-name="${esc(a.name)}">${esc(a.name)}</button>`).join("") : `<span class="dim">No other apps are open. Open the app first, then try again.</span>`}</div></div>`;
    }
    box.innerHTML = (rows || `<div class="item"><div class="t"><b>On in every app</b><span>Nothing turned off yet.</span></div></div>`) +
      `<div class="item" style="display:block"><div class="t" style="margin-bottom:8px"><b>Turn off in…</b><span>Pick a common app, or choose from the apps open right now.</span></div>
        <div class="tone-picks">${quick}<button class="chip" data-pick-app>${appPicker ? "Refresh open apps" : "Choose an open app…"}</button></div></div>` + picker;
    $$("[data-on-app]", box).forEach((b) => b.onclick = () => { off.splice(+b.dataset.onApp, 1); saveSoon("Kolom is back on there"); renderOffApps(); });
    $$("[data-add-app]", box).forEach((b) => b.onclick = () => {
      off.push({ exe: b.dataset.addApp, name: b.dataset.name || b.dataset.addApp });
      saveSoon("Kolom is off in " + (b.dataset.name || b.dataset.addApp)); renderOffApps();
    });
    const pick = $("[data-pick-app]", box);
    if (pick) pick.onclick = async () => { pick.textContent = "Looking…"; appPicker = await K.openApps(); renderOffApps(); };
  }

  function slotHTML(s, i) {
    const names = ["Primary key", "Backup key 1", "Backup key 2"];
    const P = C.PROVIDERS[s.provider];
    const ready = C.Engine.slotReady(s);
    const needsBase = s.provider === "ollama" || s.provider === "custom";
    return `<div class="slot" data-slot="${i}">
      <div class="slot-head"><span class="num">${i + 1}</span><b>${names[i]}</b>
        <span class="state">${ready ? `<span class="dot green"></span>${s.model ? esc(s.model) : "Ready"}` : `<span class="dot gray"></span>Not set`}</span></div>
      <div class="slot-grid">
        <select class="input" data-f="provider">${C.PROVIDER_ORDER.map((p) => `<option value="${p}" ${p === s.provider ? "selected" : ""}>${C.PROVIDERS[p].name}  (${C.PROVIDERS[p].note})</option>`).join("")}</select>
        <div class="keyfield"><input class="input" data-f="key" type="password" value="${esc(s.key)}" placeholder="${P.needsKey ? "Paste your API key" : "API key (optional)"}" spellcheck="false" autocomplete="off"><button class="btn btn-ghost btn-sm" data-act="reveal">Show</button></div>
        ${needsBase ? `<input class="input full" data-f="base" value="${esc(s.base || (s.provider === "ollama" ? P.base : ""))}" placeholder="Server address, e.g. http://localhost:11434/v1" spellcheck="false">` : ""}
        <input class="input full" data-f="model" value="${esc(s.model)}" placeholder="Model: leave empty to pick the best free one automatically" spellcheck="false">
      </div>
      <div class="slot-foot"><span class="msg" data-msg></span>
        ${P.keyUrl ? `<a data-url="${P.keyUrl}">Get a free key</a>` : ""}
        <button class="btn btn-secondary btn-sm" data-act="test">Test</button></div></div>`;
  }

  function kbSection(item, sw) {
    const on = K.kb.enabled(), active = K.kb.active();
    const tick = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
    const ok = (t) => `<span class="kb-ok">${tick}${t}</span>`;
    return `<div class="set-sec"><h2>Kolom Keyboard</h2><p>Type in any app with Kolom. Fix, Tones and Explain sit right above the keys.</p><div class="group">
      ${item("1. Turn on Kolom Keyboard", on ? "Done" : "Find Kolom Keyboard in the list and switch it on", on ? ok("On") : `<button class="btn btn-primary btn-sm" data-kb="enable">Turn on</button>`)}
      ${item("2. Make it your keyboard", active ? "Kolom is your keyboard now" : "Pick Kolom Keyboard from the list", active ? ok("In use") : `<button class="btn ${on ? "btn-primary" : "btn-secondary"} btn-sm" data-kb="pick" ${on ? "" : "disabled"}>Choose</button>`)}
      ${item("Capital letter after a full stop", "Starts each sentence with a capital, after . ? ! or a new line", sw("kbAutoCaps"))}
      ${item("Bangla typing (বাংলা)", "Tap 🌐 to switch English ⇄ বাংলা. Type Banglish like \"ami tomake\" and it becomes আমি তোমাকে", sw("kbBangla"))}
      ${item("Enter key sends messages", "Off: Enter adds a new line in chats, and holding Enter sends. On: Enter sends right away", sw("kbEnterSends"))}
      ${item("Word suggestions", "Completes words and fixes spelling above the keys, and learns the words you use", sw("kbSuggest"))}
      ${item("Double space types a full stop", "Tap space twice to end a sentence", sw("kbDoubleSpace"))}
      ${item("Vibrate on key press", "", sw("kbHaptic"))}
      ${item("Sound on key press", "", sw("kbSound"))}
      ${item("Show key preview", "A bigger letter pops up while you press a key", sw("kbPreview"))}
    </div></div>`;
  }

  function renderSettings() {
    const c = app.cfg, hk = c.hotkeys;
    const toneChips = (field) => C.TONES.map(([k, label]) => `<button class="chip ${c[field].includes(k) ? "on" : ""}" data-tone="${k}" data-field="${field}">${label}</button>`).join("");
    const item = (title, sub, control) => `<div class="item"><div class="t"><b>${title}</b>${sub ? `<span>${sub}</span>` : ""}</div>${control}</div>`;
    const sw = (f) => `<label class="switch"><input type="checkbox" data-bool="${f}" ${c[f] ? "checked" : ""}><span></span></label>`;
    const sel = (f, opts) => `<select class="input" data-sel="${f}">${opts.map((o) => `<option ${o === c[f] ? "selected" : ""}>${o}</option>`).join("")}</select>`;
    $("#page-settings").innerHTML = `<div class="set">
      <div class="page-head"><div><h1>Settings</h1><p>Changes save automatically.</p></div></div>
      ${isAndroid && K.kb ? kbSection(item, sw) : ""}
      <div class="set-sec"><h2>AI keys</h2><p>Kolom runs on free AI keys you create yourself (no card needed). Add up to three. If one runs out of free use, Kolom moves to the next.</p>
        <div class="group" id="slots">${c.keys.map(slotHTML).join("")}</div></div>
      ${isAndroid ? "" : `<div class="set-sec"><h2>Shortcuts</h2><p>These work in every app. Click a shortcut, then press the new keys.</p><div class="group">
        ${item("Review", "Underlines every mistake and shows all tones", `<div class="hk" tabindex="0" data-hk="popup">${app.kbd(hk.popup)}</div>`)}
        ${item("Quick fix", "Fixes the text in place, then lets you switch the tone", `<div class="hk" tabindex="0" data-hk="quick">${app.kbd(hk.quick)}</div>`)}
        ${item("Open Kolom", "Show or hide this window", `<div class="hk" tabindex="0" data-hk="studio">${app.kbd(hk.studio)}</div>`)}
      </div></div>
      <div class="set-sec"><h2>Turn Kolom off in apps</h2><p>Kolom works in every app. Turn it off in apps like Figma or Photoshop: there, Kolom's shortcuts stop and the keys go to the app instead.</p>
        <div class="group" id="offApps"></div></div>`}
      <div class="set-sec"><h2>Appearance</h2><p>System follows your ${isAndroid ? "phone's" : "Windows"} light or dark mode.</p><div class="group"><div class="themes">
        ${[["system", "System", "pv-sys"], ["light", "Light", "pv-light"], ["dark", "Dark", "pv-dark"]].map(([v, n, cls]) =>
          `<div class="theme-opt ${c.theme === v ? "on" : ""}" data-theme-opt="${v}"><div class="pv ${cls}">${cls !== "pv-sys" ? `<div class="s"></div><div class="l" style="top:18px;width:45%"></div><div class="l" style="top:34px;width:52%"></div><div class="l" style="top:50px;width:30%"></div>` : ""}</div>${n}</div>`).join("")}
      </div></div></div>
      <div class="set-sec"><h2>Writing</h2><p>How Kolom corrects and explains.</p><div class="group">
        ${item("Explain mistakes in", "Short explanations under each suggestion", sel("explainLang", ["English", "Bangla"]))}
        ${item("Spelling", "colour or color, organise or organize", sel("english", ["American", "British"]))}
      </div></div>
      <div class="set-sec"><h2>Rewrite styles</h2><p>Styles shown in the Review window, in this order.</p><div class="group"><div class="tone-picks">${toneChips("tones")}</div></div></div>
      ${isAndroid ? "" : `<div class="set-sec"><h2>Quick fix tones</h2><p>Tones on the bar that appears after ${app.pretty(hk.quick)}.</p><div class="group"><div class="tone-picks">${toneChips("quickTones")}</div></div></div>`}
      <div class="set-sec"><h2>Behaviour</h2><div class="group">
        ${isAndroid ? "" : item("Check the whole box when nothing is selected", "Selects all the text in the box first", sw("selectAllIfEmpty"))}
        ${isAndroid ? "" : item("Close the review when I click elsewhere", "", sw("closeOnBlur"))}
        ${item("Use backup keys automatically", "When a key hits its free limit", sw("fallback"))}
        ${item("Save free usage", "One AI request per check instead of two. A little slower.", sw("economy"))}
        ${isAndroid ? "" : item("Start Kolom with Windows", "Runs quietly in the tray", sw("startWithWindows"))}
      </div></div>
      <div class="set-sec"><h2>About</h2><div class="about" id="about"></div></div>
    </div>`;

    K.info().then((i) => { $("#about").innerHTML = `Kolom ${esc(i.version)} · free and open. Your text is sent only to the AI service of the key in use. ${isAndroid ? "Keys are stored privately inside this app." : "Keys are stored encrypted on this device."}${isAndroid ? "" : `<br><a id="quitApp">Quit Kolom</a>`}`; const q = $("#quitApp"); if (q) q.onclick = () => K.quit(); });

    // key slots
    $$(".slot").forEach((el) => {
      const i = +el.dataset.slot;
      const s = () => app.cfg.keys[i];
      $$("[data-f]", el).forEach((inp) => {
        inp.addEventListener("change", () => {
          const f = inp.dataset.f;
          s()[f] = inp.value.trim();
          if (f === "provider") { s().model = ""; s().base = ""; if (s().provider === "ollama") s().base = C.PROVIDERS.ollama.base; renderSettings(); }
          if (f === "key" || f === "base") s().model = "";
          saveSoon();
        });
      });
      const rev = $("[data-act=reveal]", el);
      rev.onclick = () => { const k = $("[data-f=key]", el); k.type = k.type === "password" ? "text" : "password"; rev.textContent = k.type === "password" ? "Show" : "Hide"; };
      const link = $("[data-url]", el);
      if (link) link.onclick = () => K.openUrl(link.dataset.url);
      $("[data-act=test]", el).onclick = async () => {
        const msg = $("[data-msg]", el), btn = $("[data-act=test]", el);
        $$("[data-f]", el).forEach((inp) => { if (inp.dataset.f !== "provider") s()[inp.dataset.f] = inp.value.trim(); });
        if (!C.Engine.slotReady(s())) { msg.className = "msg err"; msg.textContent = "Paste a key first."; return; }
        msg.className = "msg"; msg.innerHTML = `<span class="row"><span class="spinner"></span>Testing…</span>`;
        btn.disabled = true;
        try {
          const model = await app.engine.test(s());
          msg.className = "msg ok"; msg.textContent = "Works. Using " + model;
          await app.save(); renderSide();
          setTimeout(() => renderSettings(), 1600);
        } catch (e) { msg.className = "msg err"; msg.textContent = e.message || String(e); }
        btn.disabled = false;
      };
    });

    // toggles / selects
    $$("[data-kb]").forEach((b) => (b.onclick = () => (b.dataset.kb === "enable" ? K.kb.enable() : K.kb.pick())));
    if (!isAndroid) renderOffApps();
    $$("[data-bool]").forEach((inp) => inp.addEventListener("change", () => { app.cfg[inp.dataset.bool] = inp.checked; saveSoon(); }));
    $$("[data-sel]").forEach((inp) => inp.addEventListener("change", () => { app.cfg[inp.dataset.sel] = inp.value; saveSoon(); }));
    $$("[data-theme-opt]").forEach((el) => (el.onclick = () => {
      app.cfg.theme = el.dataset.themeOpt;
      applyThemeAttr();
      $$("[data-theme-opt]").forEach((x) => x.classList.toggle("on", x === el));
      saveSoon(false);
    }));
    $$("[data-tone]").forEach((b) => (b.onclick = () => {
      const f = b.dataset.field, k = b.dataset.tone, arr = app.cfg[f];
      const idx = arr.indexOf(k);
      if (idx >= 0) { if (arr.length > 1) arr.splice(idx, 1); } else arr.push(k);
      b.classList.toggle("on", arr.includes(k));
      saveSoon();
    }));

    // shortcut recorder
    $$("[data-hk]").forEach((el) => {
      const f = el.dataset.hk;
      el.addEventListener("focus", () => { el.classList.add("rec"); el.textContent = "Press keys…"; });
      el.addEventListener("blur", () => { el.classList.remove("rec"); el.innerHTML = app.kbd(app.cfg.hotkeys[f]); });
      el.addEventListener("keydown", (e) => {
        e.preventDefault();
        if (e.key === "Escape") return el.blur();
        const mods = [];
        if (e.ctrlKey) mods.push("Ctrl");
        if (e.altKey) mods.push("Alt");
        if (e.shiftKey) mods.push("Shift");
        if (e.metaKey) mods.push("Win");
        let k = e.code.replace(/^Key/, "").replace(/^Digit/, "");
        if (["Control", "Alt", "Shift", "Meta"].some((m) => e.key === m)) return;
        if (!mods.length && !/^F\d+$/.test(k)) { el.textContent = "Add Ctrl, Alt or Shift"; return; }
        app.cfg.hotkeys[f] = mods.concat([k]).join("+");
        el.blur();
        saveSoon("Shortcut saved");
      });
    });
  }

  function applyThemeAttr() {
    // Windows: Electron's nativeTheme drives prefers-color-scheme; Android: set it here.
    app.applyTheme();
  }

  /* ---------------- wiring ---------------- */
  window.__kolomShow = (p) => show(p);
  window.__kolomResume = () => { if (current === "settings" && K.kb) renderSettings(); };
  app.onCfg = () => { renderSide(); if (current === "settings" && !document.activeElement.closest(".set")) renderSettings(); };
  K.onJournal(async () => { journal = C.Journal.load(await K.getJournal()); if (current === "progress") renderProgress(); });
  if (K.studio) {
    K.studio.onPage((p) => show(p));
    K.studio.onText((t) => { show("write"); $("#editor").value = t; updateCount(); check(); });
    K.studio.onCheck(() => { if (current === "write") check(); });
    K.studio.onHotkeysFailed((f) => toast("These shortcuts are used by another app: " + f.join(", ")));
  }
  applyThemeAttr();
  renderSide();
  const q = new URLSearchParams(location.search).get("page");
  show(q || (app.engine.ready() ? "write" : "settings"));
  if (app.cfg.firstRun) { app.cfg.firstRun = false; app.save(); }
})();
