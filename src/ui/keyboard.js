/* Kolom Keyboard: a full keyboard with Kolom's fixes and tones built into the toolbar. */
(async () => {
  "use strict";
  const app = await KolomApp.init();
  const K = window.kolom, C = window.KolomCore, KB = K.kb, esc = app.esc;
  const $ = (id) => document.getElementById(id);

  const SVG = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
  const IC = {
    shift: SVG('<path d="M12 4 4 12h4.5v7h7v-7H20z"/>'),
    del: SVG('<path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z"/><path d="m17 9-5 6M12 9l5 6"/>'),
    enter: SVG('<path d="M20 5v6a3 3 0 0 1-3 3H5"/><path d="m9 10-4 4 4 4"/>'),
    search: SVG('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>'),
    send: SVG('<path d="M4 12 20 4l-5 16-3.5-6.5z"/><path d="M11.5 13.5 20 4"/>'),
    go: SVG('<path d="M5 12h14M13 6l6 6-6 6"/>'),
    done: SVG('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
    globe: SVG('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5s1.1-5.9 3.6-8.5z"/>'),
    emoji: SVG('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.2c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2"/><path d="M9 9.6h.01M15 9.6h.01" stroke-width="2.6"/>'),
    italic: SVG('<path d="M10 4.5h8M6 19.5h8M14.5 4.5l-5 15"/>'),
    mic: SVG('<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>'),
    check: SVG('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
    tones: SVG('<path d="M4 7h10M4 12h16M4 17h7"/><circle cx="17" cy="7" r="2"/><circle cx="14" cy="17" r="2"/>'),
    explain: SVG('<path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V17h5.2v-1.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/><path d="M9.6 20.5h4.8"/>'),
    paste: SVG('<rect x="6" y="4.5" width="12" height="16" rx="2"/><path d="M9.5 4.5V3.8c0-.4.3-.8.8-.8h3.4c.5 0 .8.4.8.8v.7"/>'),
    down: SVG('<path d="m6 9 6 6 6-6"/>'),
    undo: SVG('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
    expand: SVG('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>'),
    x: SVG('<path d="M18 6 6 18M6 6l12 12"/>'),
    lock: SVG('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>'),
  };

  /* ---------------- layouts ---------------- */
  // Each key: plain char, or "name:label" for function keys. "q|1" = q with long-press 1.
  const L = {
    abc: [
      ["q|1", "w|2", "e|3", "r|4", "t|5", "y|6", "u|7", "i|8", "o|9", "p|0"],
      ["a|@", "s|#", "d|&", "f|*", "g|-", "h|!", "j|?", "k|(", "l|)"],
      ["@shift", "z|\"", "x", "c", "v", "b|'", "n|:", "m|/", "@del"],
      ["@sym", "@globe", ",", "@space", ".", "@emoji", "@enter"],
    ],
    sym: [
      ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
      ["@", "#", "$", "_", "&", "-", "+", "(", ")", "/"],
      ["@more", "*", "\"", "'", ":", ";", "!", "?", "@del"],
      ["@abc", "@globe", ",", "@space", ".", "@emoji", "@enter"],
    ],
    more: [
      ["~", "`", "|", "•", "√", "π", "÷", "×", "¶", "∆"],
      ["£", "€", "¥", "৳", "^", "°", "=", "{", "}", "\\"],
      ["@sym", "%", "©", "®", "™", "✓", "[", "]", "@del"],
      ["@abc", "@globe", "<", "@space", ">", "@emoji", "@enter"],
    ],
  };

  let layout = "abc", shift = 0, lastShiftTap = 0, manualShift = false;
  let field = { action: "enter", password: false, numbers: false, caps: true };
  let typed = ""; // last two characters typed, for double-space → ". "

  // In message boxes Enter adds a new line (hold it to send), unless "Enter sends" is on in Settings.
  // Telegram & co. send on a plain Enter key press, so in multi-line boxes Kolom types a real line break instead.
  const enterNewLine = () => !!(field.multiline && !(app.cfg && app.cfg.kbEnterSends));
  function enterIcon() { return enterNewLine() ? IC.enter : IC[field.action] || IC.enter; }

  function keyHTML(spec, ri) {
    if (spec[0] === "@" && spec.length > 1) {
      const n = spec.slice(1);
      const f = {
        shift: [`k f shift w15 ${shift === 1 ? "on" : shift === 2 ? "lock" : ""}`, IC.shift],
        del: ["k f del w15", IC.del],
        sym: ["k f w15", "?123"], abc: ["k f w15", "ABC"], more: ["k f w15", "=\\<"],
        globe: ["k f", IC.globe],
        emoji: ["k f", IC.emoji],
        space: ["k space", `<span class="arr">◀</span>${bnOn() ? "বাংলা" : "English"}<span class="arr">▶</span>`],
        enter: ["k f enter w15", enterIcon()],
      }[n];
      return `<div class="${f[0]}" data-k="${n}"><span class="kc">${f[1]}</span></div>`;
    }
    if (spec === "." && layout === "abc" && bnOn()) spec = "।|.";
    const [ch, alt] = spec.length > 1 && spec.includes("|") ? spec.split("|") : [spec, ""];
    const letter = /^[a-z]$/.test(ch);
    return `<div class="k ${letter ? "l" : ""}" data-c="${esc(ch)}" ${alt ? `data-alt="${esc(alt)}"` : ""}><span class="kc">${alt ? `<span class="hint">${esc(alt)}</span>` : ""}${esc(ch)}</span></div>`;
  }


  const EMO = [
    ["🕘", "Recent", ""],
    ["😀", "Smileys", "😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😗 ☺️ 😚 😙 🥲 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 🤥 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🤧 🥵 🥶 🥴 😵 🤯 🤠 🥳 🥸 😎 🤓 🧐 😕 😟 🙁 ☹️ 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 ☠️ 💩 🤡 👹 👺 👻 👽 👾 🤖 😺 😸 😹 😻 😼 😽 🙀 😿 😾 🙈 🙉 🙊"],
    ["👋", "People", "👋 🤚 🖐️ ✋ 🖖 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 🖕 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 👐 🤲 🤝 🙏 ✍️ 💅 🤳 💪 🦾 🦵 🦶 👂 👃 🧠 🫀 🫁 🦷 🦴 👀 👁️ 👅 👄 💋 👶 🧒 👦 👧 🧑 👱 👨 🧔 👩 🧓 👴 👵 🙍 🙎 🙅 🙆 💁 🙋 🧏 🙇 🤦 🤷 👮 🕵️ 💂 👷 🤴 👸 👳 👲 🧕 🤵 👰 🤰 🤱 👼 🎅 🤶 🦸 🦹 🧙 🧚 🧛 🧜 🧝 🧞 🧟 💆 💇 🚶 🧍 🧎 🏃 💃 🕺 👯 🧖 🧗 🏇 ⛷️ 🏂 🏌️ 🏄 🚣 🏊 ⛹️ 🏋️ 🚴 🚵 🤸 🤼 🤽 🤾 🤹 🧘 🛀 🛌 👭 👫 👬 💏 💑 👪"],
    ["❤️", "Hearts", "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 ♥️ 💌 💋 💯 💢 💥 💫 💦 💨 🕳️ 💬 👁️‍🗨️ 🗨️ 🗯️ 💭 💤 ✨ 🌟 ⭐ 🔥 🎉 🎊 🎈 🎁 🏆 🥇 🥈 🥉 🏅 🎖️"],
    ["🐶", "Animals", "🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🐤 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🐛 🦋 🐌 🐞 🐜 🦟 🦗 🕷️ 🦂 🐢 🐍 🦎 🦖 🦕 🐙 🦑 🦐 🦞 🦀 🐡 🐠 🐟 🐬 🐳 🐋 🦈 🐊 🐅 🐆 🦓 🦍 🦧 🐘 🦛 🦏 🐪 🐫 🦒 🦘 🐃 🐂 🐄 🐎 🐖 🐏 🐑 🦙 🐐 🦌 🐕 🐩 🐈 🐓 🦃 🦚 🦜 🦢 🦩 🕊️ 🐇 🦝 🦨 🦡 🦦 🦥 🐁 🐀 🐿️ 🦔 🌵 🎄 🌲 🌳 🌴 🌱 🌿 ☘️ 🍀 🎍 🎋 🍃 🍂 🍁 🍄 🌾 💐 🌷 🌹 🥀 🌺 🌸 🌼 🌻 🌞 🌝 🌛 🌜 🌚 🌕 🌙 🌎 🌍 🌏 🪐 💫 ⭐ 🌟 ✨ ⚡ ☄️ 💥 🔥 🌪️ 🌈 ☀️ 🌤️ ⛅ 🌥️ ☁️ 🌦️ 🌧️ ⛈️ 🌩️ 🌨️ ❄️ ☃️ ⛄ 🌬️ 💨 💧 💦 ☔ ☂️ 🌊 🌫️"],
    ["🍔", "Food", "🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍈 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🍆 🥑 🥦 🥬 🥒 🌶️ 🫑 🌽 🥕 🧄 🧅 🥔 🍠 🥐 🥯 🍞 🥖 🥨 🧀 🥚 🍳 🧈 🥞 🧇 🥓 🥩 🍗 🍖 🌭 🍔 🍟 🍕 🥪 🥙 🧆 🌮 🌯 🥗 🥘 🥫 🍝 🍜 🍲 🍛 🍣 🍱 🥟 🦪 🍤 🍙 🍚 🍘 🍥 🥠 🥮 🍢 🍡 🍧 🍨 🍦 🥧 🧁 🍰 🎂 🍮 🍭 🍬 🍫 🍿 🍩 🍪 🌰 🥜 🍯 🥛 🍼 ☕ 🍵 🧃 🥤 🧋 🍶 🍺 🍻 🥂 🍷 🥃 🍸 🍹 🧉 🍾 🧊 🥄 🍴 🍽️ 🥣 🥡 🥢 🧂"],
    ["⚽", "Activity", "⚽ 🏀 🏈 ⚾ 🥎 🎾 🏐 🏉 🥏 🎱 🪀 🏓 🏸 🏒 🏑 🥍 🏏 🥅 ⛳ 🪁 🏹 🎣 🤿 🥊 🥋 🎽 🛹 🛼 🛷 ⛸️ 🥌 🎿 🎯 🎮 🕹️ 🎰 🎲 🧩 ♟️ 🎭 🎨 🧵 🧶 🎼 🎤 🎧 🎷 🎸 🎹 🎺 🎻 🥁 🎬 🎫 🎟️ 🎪 🚗 🚕 🚙 🚌 🚎 🏎️ 🚓 🚑 🚒 🚐 🚚 🚛 🚜 🛵 🏍️ 🚲 🛴 🚨 🚔 🚍 🚘 🚖 🚡 🚠 🚟 🚃 🚋 🚞 🚝 🚄 🚅 🚈 🚂 🚆 🚇 🚊 🚉 ✈️ 🛫 🛬 🛩️ 💺 🛰️ 🚀 🛸 🚁 🛶 ⛵ 🚤 🛥️ 🛳️ ⛴️ 🚢 ⚓ ⛽ 🚧 🚦 🚥 🗺️ 🗿 🗽 🗼 🏰 🏯 🏟️ 🎡 🎢 🎠 ⛲ ⛱️ 🏖️ 🏝️ 🏜️ 🌋 ⛰️ 🏔️ 🗻 🏕️ ⛺ 🏠 🏡 🏘️ 🏚️ 🏗️ 🏭 🏢 🏬 🏣 🏤 🏥 🏦 🏨 🏪 🏫 🏩 💒 🏛️ ⛪ 🕌 🕍 🛕 🕋 ⛩️"],
    ["💡", "Objects", "⌚ 📱 📲 💻 ⌨️ 🖥️ 🖨️ 🖱️ 💽 💾 💿 📀 📷 📸 📹 🎥 📞 ☎️ 📟 📠 📺 📻 🎙️ ⏱️ ⏰ 🕰️ ⌛ ⏳ 📡 🔋 🔌 💡 🔦 🕯️ 🧯 💸 💵 💴 💶 💷 💰 💳 💎 ⚖️ 🧰 🔧 🔨 ⚒️ 🛠️ ⛏️ 🔩 ⚙️ 🧱 ⛓️ 🧲 🔫 💣 🧨 🔪 🗡️ ⚔️ 🛡️ 🚬 ⚰️ 🏺 🔮 📿 🧿 💈 ⚗️ 🔭 🔬 🩹 🩺 💊 💉 🧬 🦠 🧫 🧪 🌡️ 🧹 🧺 🧻 🚽 🚰 🚿 🛁 🧼 🧽 🧴 🛎️ 🔑 🗝️ 🚪 🪑 🛋️ 🛏️ 🧸 🖼️ 🛍️ 🛒 🎁 🎈 🎏 🎀 🎊 🎉 🎎 🏮 🎐 🧧 ✉️ 📩 📨 📧 💌 📥 📤 📦 🏷️ 📪 📫 📬 📭 📮 📯 📜 📃 📄 📑 🧾 📊 📈 📉 🗒️ 🗓️ 📆 📅 🗑️ 📇 🗃️ 🗳️ 🗄️ 📋 📁 📂 🗂️ 🗞️ 📰 📓 📔 📒 📕 📗 📘 📙 📚 📖 🔖 🧷 🔗 📎 🖇️ 📐 📏 🧮 📌 📍 ✂️ 🖊️ 🖋️ ✒️ 🖌️ 🖍️ 📝 ✏️ 🔍 🔎 🔏 🔐 🔒 🔓"],
    ["✅", "Symbols", "✅ ☑️ ✔️ ❌ ❎ ➕ ➖ ➗ ✖️ ♾️ ‼️ ⁉️ ❓ ❔ ❕ ❗ 〰️ 💱 💲 ⚕️ ♻️ ⚜️ 🔱 📛 🔰 ⭕ 🛑 ⛔ 📵 🚫 🔞 🚭 🆗 🆕 🆓 🆙 🆒 🆘 🔝 🔜 🔛 🔚 🔙 ⬆️ ↗️ ➡️ ↘️ ⬇️ ↙️ ⬅️ ↖️ ↕️ ↔️ ↩️ ↪️ ⤴️ ⤵️ 🔃 🔄 🔀 🔁 🔂 ▶️ ⏩ ⏭️ ⏯️ ◀️ ⏪ ⏮️ 🔼 ⏫ 🔽 ⏬ ⏸️ ⏹️ ⏺️ 🎦 🔅 🔆 📶 📳 📴 ♀️ ♂️ ⚧️ 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🟤 🟥 🟧 🟨 🟩 🟦 🟪 ⬛ ⬜ 🟫 🔶 🔷 🔸 🔹 🔺 🔻 💠 🔘 🔳 🔲 🕐 🕑 🕒 🕓 🕔 🕕 🕖 🕗 🕘 🕙 🕚 🕛 ☮️ ✝️ ☪️ 🕉️ ☸️ ✡️ 🔯 🕎 ☯️ ☦️ 🛐 ⛎ ♈ ♉ ♊ ♋ ♌ ♍ ♎ ♏ ♐ ♑ ♒ ♓ 🆔 ⚛️ 🉑 ☢️ ☣️ 🔔 🔕 🎵 🎶 💹 🏧 🚾 ♿ 🅿️ 🚻 🚼 #️⃣ *️⃣ 0️⃣ 1️⃣ 2️⃣ 3️⃣ 4️⃣ 5️⃣ 6️⃣ 7️⃣ 8️⃣ 9️⃣ 🔟"],
    ["🏳️", "Flags", "🇧🇩 🇮🇳 🇵🇰 🇳🇵 🇱🇰 🇸🇦 🇦🇪 🇶🇦 🇰🇼 🇴🇲 🇲🇾 🇸🇬 🇮🇩 🇹🇷 🇬🇧 🇺🇸 🇨🇦 🇦🇺 🇳🇿 🇮🇪 🇩🇪 🇫🇷 🇮🇹 🇪🇸 🇵🇹 🇳🇱 🇧🇪 🇨🇭 🇸🇪 🇳🇴 🇩🇰 🇫🇮 🇵🇱 🇷🇺 🇺🇦 🇯🇵 🇰🇷 🇨🇳 🇹🇭 🇻🇳 🇵🇭 🇧🇷 🇦🇷 🇲🇽 🇨🇴 🇿🇦 🇪🇬 🇳🇬 🇰🇪 🏳️ 🏴 🏁 🚩 🏳️‍🌈 🇺🇳"],
  ];
  let emoCat = 1;
  const recent = () => { try { return JSON.parse(localStorage.getItem("kolomEmoji") || "[]"); } catch (e) { return []; } };
  function addRecent(e) {
    const r = recent().filter((x) => x !== e);
    r.unshift(e);
    try { localStorage.setItem("kolomEmoji", JSON.stringify(r.slice(0, 40))); } catch (err) { /* full */ }
  }
  function emojiHTML() {
    if (emoCat === 0 && !recent().length) emoCat = 1;
    const list = emoCat === 0 ? recent() : EMO[emoCat][2].split(" ").filter(Boolean);
    return `<div class="emo"><div class="emo-name">${EMO[emoCat][1]}</div><div class="emo-grid">${list.map((e) => `<button class="e" data-e="${e}">${e}</button>`).join("")}</div>
      <div class="emo-bar"><div class="k f w15" data-k="abc"><span class="kc">ABC</span></div>
      <div class="emo-tabs">${EMO.map((c, i) => `<button class="et ${i === emoCat ? "on" : ""}" data-cat="${i}">${c[0]}</button>`).join("")}</div>
      <div class="k f w15 del" data-k="del"><span class="kc">${IC.del}</span></div></div></div>`;
  }

  let panelSwitchedAt = 0, lastLayout = "";
  function renderKeys() {
    if (layout !== lastLayout) { panelSwitchedAt = Date.now(); lastLayout = layout; }
    if (layout === "emoji") { $("keys").className = "emoji"; $("keys").innerHTML = emojiHTML(); return; }
    const rows = L[layout];
    $("keys").className = layout === "abc" && shift ? "upper" : "";
    $("keys").innerHTML = rows.map((r, i) => `<div class="row ${layout === "abc" && i === 1 ? "indent" : ""}">${r.map((s) => keyHTML(s, i)).join("")}</div>`).join("");
  }


  /* ---------------- Bangla phonetic typing ---------------- */
  const BNG = window.KolomBangla;
  let lang = localStorage.getItem("kolomLang") === "bn" ? "bn" : "en", bnBuf = "", bnSug = null;
  const bnOn = () => !!(BNG && app.cfg && app.cfg.kbBangla && lang === "bn" && !field.password && !field.numbers);
  function bnShow() {
    if (!bnBuf) { bnSug = null; KB.k("compose", ""); KB.k("finish"); toolbar(); return; }
    bnSug = BNG.suggest(bnBuf);
    KB.k("compose", bnSug.live); // the dictionary's best word goes in on space
    toolbar();
  }
  function bnType(ch) { bnBuf += ch; bnShow(); }
  function bnDel() { bnBuf = bnBuf.slice(0, -1); bnShow(); }
  function bnCommit(w) {
    if (!bnBuf) return;
    w = w || (bnSug ? bnSug.def : BNG.translit(bnBuf));
    KB.k("compose", w); KB.k("finish");
    BNG.learn(w);
    bnBuf = ""; bnSug = null; typed = w.slice(-1);
    toolbar();
  }
  window.__kbBnReset = () => { if (bnBuf) { bnBuf = ""; bnSug = null; toolbar(); } };
  function setLang(l) {
    bnCommit();
    lang = l; localStorage.setItem("kolomLang", l);
    if (bnOn()) setShift(0, false);
    renderKeys(); toolbar();
  }

  /* ---------------- typing ---------------- */
  // Italic: Unicode sans-serif italic letters, so it shows as italic in any app.
  let italic = false, hasSel = false;
  const ITAL = (c) => {
    const x = c.codePointAt(0);
    if (x >= 97 && x <= 122) return String.fromCodePoint(0x1d622 + x - 97);
    if (x >= 65 && x <= 90) return String.fromCodePoint(0x1d608 + x - 65);
    return c;
  };
  const PLAIN = (c) => {
    const x = c.codePointAt(0);
    if (x >= 0x1d622 && x <= 0x1d63b) return String.fromCharCode(97 + x - 0x1d622);
    if (x >= 0x1d608 && x <= 0x1d621) return String.fromCharCode(65 + x - 0x1d608);
    return c;
  };
  const isItal = (c) => { const x = c.codePointAt(0); return x >= 0x1d608 && x <= 0x1d63b; };

  function commit(t) {
    if (italic) t = Array.from(t).map(ITAL).join("");
    KB.k("text", t);
    typed = (typed + t).slice(-2);
  }

  function setShift(v, manual) {
    manualShift = !!manual;
    if (shift === v) return;
    shift = v;
    if (layout !== "abc") return;
    const keys = $("keys");
    keys.classList.toggle("upper", shift > 0);
    const sk = keys.querySelector(".k.shift");
    if (sk) { sk.classList.toggle("on", shift === 1); sk.classList.toggle("lock", shift === 2); }
  }

  window.__kbCaps = (caps, sel, sentence, word) => {
    hasSel = !!sel;
    if (typeof wordChanged === "function") wordChanged(sel || bnOn() ? "" : word || "");
    if (shift === 2 || manualShift || layout !== "abc" || bnOn()) return;
    setShift(app.cfg.kbAutoCaps && sentence ? 1 : 0, false);
  };

  function press(el) {
    closeStrip();
    const c = el.dataset.c;
    if ((el.dataset.k === "space" || el.dataset.k === "enter" || (c != null && !/[\p{L}']/u.test(c))) && curWord) learn(curWord);
    if (c != null && bnOn() && layout === "abc" && /^[a-z]$/.test(c)) {
      bnType(shift ? c.toUpperCase() : c);
      if (shift === 1) setShift(0, false);
      return;
    }
    if (bnBuf && (c != null || el.dataset.k === "space" || el.dataset.k === "enter")) bnCommit();
    if (c != null) {
      if (layout === "abc" && /^[a-z]$/.test(c) && shift) {
        commit(c.toUpperCase());
        if (shift === 1) setShift(0, false);
      } else commit(c);
      return;
    }
    switch (el.dataset.k) {
      case "space":
        if (app.cfg.kbDoubleSpace && typed.length === 2 && typed[1] === " " && /[\p{L}\p{M}\p{N}]/u.test(typed[0])) { const p = bnOn() ? "। " : ". "; KB.k("period", p); typed = p; }
        else commit(" ");
        break;
      case "del": if (bnBuf) bnDel(); else KB.k("del"); typed = ""; break;
      case "enter": KB.k("enter", enterNewLine() ? "newline" : ""); typed = ""; break;
      case "shift": {
        const now = Date.now();
        if (shift === 1 && now - lastShiftTap < 350) setShift(2, true);
        else setShift(shift ? 0 : 1, true);
        lastShiftTap = now;
        break;
      }
      case "sym": layout = "sym"; renderKeys(); break;
      case "more": layout = "more"; renderKeys(); break;
      case "abc": layout = "abc"; renderKeys(); break;
      case "emoji": layout = "emoji"; emoCat = 0; renderKeys(); break; // always open on Recent (falls back to Smileys when empty)
      case "globe": if (BNG && app.cfg.kbBangla) setLang(lang === "bn" ? "en" : "bn"); else KB.k("switch"); break;
      default: break;
    }
  }

  // Pointer handling: haptic + preview on touch, commit on release, long-press for the small symbol.
  let act = null;
  function feedback(el) {
    const h = app.cfg.kbHaptic, s = app.cfg.kbSound;
    if (!h && !s) return;
    const k = el && el.dataset ? el.dataset.k : "";
    const kind = k === "del" ? "del" : k === "space" ? "space" : k === "enter" ? "enter" : "key";
    KB.k("tap", (h ? "h" : "") + (s ? "s" : "") + ":" + kind);
  }

  function bubble(el, text, alt) {
    if (!app.cfg.kbPreview && !alt) return;
    const b = $("bubble"), r = el.getBoundingClientRect(), kr = $("kb").getBoundingClientRect();
    b.textContent = text;
    b.className = alt ? "alt" : "";
    b.hidden = false;
    const w = Math.max(44, r.width + 8);
    b.style.minWidth = w + "px";
    b.style.left = Math.max(2, Math.min(kr.width - w - 2, r.left - kr.left + r.width / 2 - w / 2)) + "px";
    b.style.top = Math.max(0, r.top - kr.top - 64) + "px";
  }
  function endPress() {
    if (!act) return;
    clearTimeout(act.timer); clearInterval(act.rep);
    act.el.classList.remove("down");
    $("bubble").hidden = true;
    act = null;
  }

  $("keys").addEventListener("pointerdown", (e) => {
    const el = e.target.closest(".k");
    if (!el) return;
    e.preventDefault();
    if (act) {
      const p = act;
      if (!p.long && !p.moved && p.el.dataset.c != null) press(p.el);
      endPress();
    }
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* not a live pointer */ }
    el.classList.add("down");
    feedback(el);
    act = { el, id: e.pointerId, x: e.clientX, long: false, moved: 0 };
    const c = el.dataset.c, alt = el.dataset.alt, k = el.dataset.k;
    if (c != null) {
      if (/^[a-z]$/.test(c) && shift && layout === "abc") bubble(el, c.toUpperCase());
      else bubble(el, c);
      if (alt) act.timer = setTimeout(() => { act.long = true; bubble(el, alt, true); }, 380);
    } else if (k === "del") {
      press(el);
      act.long = true;
      let n = 0;
      act.timer = setTimeout(() => { act.rep = setInterval(() => { n++; if (bnBuf) bnDel(); else KB.k(n > 14 ? "delword" : "del"); }, 60); }, 380);
    } else if (k === "enter" && enterNewLine()) { // hold Enter to send
      act.timer = setTimeout(() => { if (act) { act.long = true; feedback(el); bnCommit(); KB.k("enter"); typed = ""; } }, 500);
    } else if (k === "space" || k === "globe") {
      act.timer = setTimeout(() => { if (act && !act.moved) { act.long = true; KB.k("picker"); } }, 600);
    }
  });

  window.addEventListener("pointermove", (e) => {
    if (!act || act.el.dataset.k !== "space") return;
    const dx = e.clientX - act.x;
    if (Math.abs(dx) >= 14) { // slide on the space bar to move the cursor
      act.moved++;
      clearTimeout(act.timer);
      KB.k(dx > 0 ? "right" : "left");
      act.x = e.clientX;
      typed = "";
    }
  });

  window.addEventListener("pointerup", (e) => {
    if (!act || act.id !== e.pointerId) return;
    const a = act;
    if (a.long && a.el.dataset.alt) { closeStrip(); bnCommit(); commit(a.el.dataset.alt); }
    else if (!a.long && !a.moved) press(a.el);
    endPress();
  });
  window.addEventListener("pointercancel", (e) => { if (act && act.id === e.pointerId) endPress(); });
  $("keys").addEventListener("click", (e) => {
    // After a key switches the panel, Android still sends a "click" for that same touch, which would land on
    // whatever is now under the finger (e.g. the Objects tab right where the emoji key was). Ignore it.
    if (Date.now() - panelSwitchedAt < 450) return;
    const em = e.target.closest(".e"), cat = e.target.closest(".et");
    if (em) { feedback(null); closeStrip(); commit(em.dataset.e); addRecent(em.dataset.e); }
    else if (cat) { emoCat = +cat.dataset.cat; renderKeys(); }
  });

  /* ---------------- Kolom toolbar ---------------- */
  let st = null, gen = 0; // quick-fix state while the strip is showing


  /* ---------------- word suggestions ---------------- */
  const DICT = new Map();
  (window.KOLOM_WORDS || []).forEach((w, i) => { if (!DICT.has(w)) DICT.set(w, i); });
  let curWord = "", spellRes = null, showTools = false;
  let learned = (() => { try { return JSON.parse(localStorage.getItem("kolomLearned") || "{}"); } catch (e) { return {}; } })();

  function learn(w) {
    if (!app.cfg.kbSuggest || !field.suggest) return;
    w = (w || "").toLowerCase();
    if (w.length < 2 || w.length > 30 || !/^[\p{L}']+$/u.test(w)) return;
    learned[w] = (learned[w] || 0) + 1;
    const keys = Object.keys(learned);
    if (keys.length > 3000) { keys.sort((a, b) => learned[a] - learned[b]).slice(0, 500).forEach((k) => delete learned[k]); }
    try { localStorage.setItem("kolomLearned", JSON.stringify(learned)); } catch (e) { /* storage full */ }
  }

  const known = (w) => DICT.has(w) || (learned[w] || 0) >= 2;
  const score = (w) => (learned[w] || 0) * 400 + (DICT.has(w) ? 4000 - DICT.get(w) : 0);

  // Small typing distance (swaps count as one), capped at 3.
  function dist(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 3;
    const d = [];
    for (let i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (let j = 0; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      let rowMin = 9;
      for (let j = 1; j <= b.length; j++) {
        const c = a[i - 1] === b[j - 1] ? 0 : 1;
        let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2][j - 2] + 1);
        d[i][j] = v;
        if (v < rowMin) rowMin = v;
      }
      if (rowMin > 2) return 3;
    }
    return d[a.length][b.length];
  }

  function matchCase(w, typedWord) {
    if (/^i('|$)/.test(w)) w = "I" + w.slice(1);
    if (typedWord.length > 1 && typedWord === typedWord.toUpperCase() && typedWord !== typedWord.toLowerCase()) return w.toUpperCase();
    if (typedWord[0] && typedWord[0] !== typedWord[0].toLowerCase()) return w[0].toUpperCase() + w.slice(1);
    return w;
  }

  function suggestions() {
    const t = curWord, low = t.toLowerCase();
    const isKnown = known(low) || (spellRes && spellRes.word === t && spellRes.inDict);
    const out = [];
    const add = (w) => { w = w.toLowerCase(); if (w && w !== low && !out.includes(w)) out.push(w); };
    // A word still being typed gets completions first; spelling corrections only when nothing completes it.
    const comp = [];
    for (const w of DICT.keys()) if (w.length > low.length && w.startsWith(low)) comp.push(w);
    for (const w of Object.keys(learned)) if (w.length > low.length && w.startsWith(low) && !DICT.has(w)) comp.push(w);
    comp.sort((x, y) => score(y) - score(x));
    if (!isKnown && comp.length && low.length >= 2) comp.slice(0, 2).forEach(add);
    if (!isKnown && low.length >= 2) {
      if (spellRes && spellRes.word === t) spellRes.list.forEach(add);
      const near = [];
      const pool = new Set([...DICT.keys(), ...Object.keys(learned).filter((w) => learned[w] >= 2)]);
      for (const w of pool) {
        if (Math.abs(w.length - low.length) > 2) continue;
        const d = dist(low, w);
        if (d <= (low.length <= 4 ? 1 : 2)) near.push([w, d]);
      }
      near.sort((a, b) => a[1] - b[1] || score(b[0]) - score(a[0])).slice(0, 4).forEach(([w]) => add(w));
    }
    comp.slice(0, 4).forEach(add);
    return { isKnown, list: out.slice(0, 2).map((w) => matchCase(w, t)) };
  }

  function suggestBar() {
    if (bnOn() && bnBuf && bnSug) {
      const L2 = bnSug.list, cell = (w, cls) => w ? `<button class="sgw ${cls}" data-a="bnpick" data-w="${esc(w)}">${esc(w)}</button>` : `<span class="sgw"></span>`;
      $("top").innerHTML = `<button class="tb-logo" data-a="tools" aria-label="Kolom tools"><img src="logo.svg" alt=""></button>
        <div class="sg-row bn">${[cell(L2[1], ""), cell(L2[0], "best"), cell(L2[2], "")].join('<span class="sg-div"></span>')}</div>`;
      return true;
    }
    if (!app.cfg.kbSuggest || !field.suggest || field.password || showTools || !curWord) return false;
    const s = suggestions();
    const typedCell = `<button class="sgw ${s.isKnown ? "" : "lit"}" data-a="pick" data-w="${esc(curWord)}">${s.isKnown ? esc(curWord) : "“" + esc(curWord) + "”"}</button>`;
    const cells = s.list.length
      ? [typedCell, `<button class="sgw best" data-a="pick" data-w="${esc(s.list[0])}">${esc(s.list[0])}</button>`,
        s.list[1] ? `<button class="sgw" data-a="pick" data-w="${esc(s.list[1])}">${esc(s.list[1])}</button>` : `<span class="sgw"></span>`]
      : [`<span class="sgw"></span>`, typedCell, `<span class="sgw"></span>`];
    $("top").innerHTML = `<button class="tb-logo" data-a="tools" aria-label="Kolom tools"><img src="logo.svg" alt=""></button>
      <div class="sg-row">${cells.join('<span class="sg-div"></span>')}</div>`;
    return true;
  }

  // Java sends the word before the cursor with each change; the phone's spell checker answers here.
  function wordChanged(w) {
    if (w === curWord) return;
    if (!w || (curWord && !w.startsWith(curWord.slice(0, 1)))) showTools = false;
    curWord = w || "";
    if (!st && !review) toolbar();
    if (app.cfg.kbSuggest && field.suggest && curWord.length >= 2) KB.k("spell", curWord);
  }
  window.__kbSpell = (word, inDict, list) => {
    if (word !== curWord) return;
    spellRes = { word, inDict: !!inDict, list: Array.isArray(list) ? list : [] };
    if (!st && !review) toolbar();
  };

  function toolbar() {
    st = null;
    if (suggestBar()) return;
    if (field.password) {
      $("top").innerHTML = `<button class="tb-logo" data-a="app"><img src="logo.svg" alt="Kolom"></button>
        <span class="tb-note">${IC.lock}Kolom's writing help is off in password boxes</span>
        <button class="tb-btn icon" data-a="hide">${IC.down}</button>`;
      return;
    }
    $("top").innerHTML = `<button class="tb-logo" data-a="app" aria-label="Open Kolom"><img src="logo.svg" alt=""></button>
      <button class="tb-btn main" data-a="fix">${IC.check}Fix</button>
      <button class="tb-btn" data-a="tones">${IC.tones}Tones</button>
      <button class="tb-btn" data-a="explain">${IC.explain}Explain</button>
      <span class="tb-gap"></span>
      <button class="tb-btn icon ${italic ? "on" : ""}" data-a="italic" aria-label="Italic">${IC.italic}</button>
      <button class="tb-btn icon" data-a="voice" aria-label="Voice typing">${IC.mic}</button>`;
  }

  function strip() {
    let h = "";
    if (st.phase === "voice") {
      const lang = st.lang === "bn-BD" ? "বাংলা" : "English";
      h = `<span class="vdot ${st.on ? "on" : ""}"></span><span class="vtext">${st.partial ? esc(st.partial) : st.on ? "Listening… speak now" : "Starting the microphone…"}</span>
        <button class="tb-btn vlang" data-a="vlang">${lang}</button>`;
      $("top").innerHTML = h + `<button class="tb-btn icon" data-a="vstop" aria-label="Stop">${IC.x}</button>`;
      return;
    }
    if (st.phase === "msg") {
      h = `<span class="st-status err" style="color:var(--kb-text)">${esc(st.msg)}</span>${st.btn ? `<button class="tb-btn main" data-a="${st.btn[0]}">${esc(st.btn[1])}</button>` : ""}`;
    } else if (st.phase === "fixing") {
      h = `<span class="st-status"><span class="spin"></span>Fixing…</span><span class="tb-gap"></span>`;
    } else if (st.phase === "error") {
      h = `<span class="st-status err">${esc(st.error)}</span><button class="tb-btn" data-a="retry">Retry</button>`;
    } else {
      const r = st.res, n = r.mistakes.length;
      const label = st.applied && st.applied !== "fix" ? C.TONE_MAP[st.applied].label
        : r.language && r.language !== "english" ? "Translated" : n ? `${n} fix${n === 1 ? "" : "es"}` : "Looks good";
      h = `<span class="st-status"><span class="ok">${IC.check}</span>${esc(label)}</span><div class="st-tones">`;
      for (const k of st.tones) {
        const v = st.variants[k];
        h += `<button class="tone ${st.applied === k ? "on" : v ? "" : st.verr ? "retry" : "loading"} ${st.busy === k ? "loading" : ""}" data-a="tone" data-key="${k}">${esc(C.TONE_MAP[k].label)}</button>`;
      }
      h += `</div><button class="tb-btn icon" data-a="undo" aria-label="Undo">${IC.undo}</button><button class="tb-btn icon" data-a="more" aria-label="Explain">${IC.expand}</button>`;
    }
    $("top").innerHTML = h + `<button class="tb-btn icon" data-a="close" aria-label="Close">${IC.x}</button>`;
  }

  function closeStrip() { if (st) { if (st.phase === "voice") KB.k("voiceStop"); gen++; toolbar(); } }

  /* ---------------- voice typing ---------------- */
  function startVoice(lang) {
    st = { phase: "voice", lang: lang || localStorage.getItem("kolomVoiceLang") || "en-US", on: false, partial: "" };
    localStorage.setItem("kolomVoiceLang", st.lang);
    strip();
    KB.k("voice", st.lang);
  }
  // Java reports: ready, partial <text>, done, perm, none, error <message>
  window.__kbVoice = (ev, text) => {
    if (!st || st.phase !== "voice") return;
    if (ev === "ready") { st.on = true; strip(); }
    else if (ev === "partial") { st.partial = text || ""; strip(); }
    else if (ev === "done") { gen++; toolbar(); typed = ""; }
    else if (ev === "perm") message("Kolom needs your microphone for voice typing", ["askmic", "Allow"]);
    else if (ev === "none") message("Voice typing isn't available on this phone. Install or update the Google app.");
    else message(text || "Voice typing stopped", ["voice", "Try again"]);
  };

  function message(msg, btn) { st = { phase: "msg", msg, btn }; strip(); }

  function needKey() {
    if (app.engine.ready()) return false;
    message("Add your free AI key first", ["settings", "Open Kolom"]);
    return true;
  }

  function readText() {
    const text = K.sheet.text() || "";
    if (!text.trim()) { message("Type something first, then tap Fix"); return null; }
    if (text.length > 6000) { message("That's long. Open Kolom and paste it on the Write page.", ["app", "Open Kolom"]); return null; }
    return text;
  }

  function wrap(text) { return { lead: text.match(/^\s*/)[0], trail: text.match(/\s*$/)[0] }; }

  async function quickFix(text) {
    const g = ++gen;
    st = Object.assign({ phase: "fixing", text, variants: {}, applied: null, first: true }, wrap(text));
    st.tones = app.cfg.quickTones.length ? app.cfg.quickTones : app.cfg.tones.slice(0, 7);
    strip();
    const loadTones = (keys) => app.engine.variants(text, keys)
      .then((v) => { if (g === gen && st) { Object.assign(st.variants, v); st.verr = st.tones.some((k) => !st.variants[k]); strip(); } })
      .catch(() => { if (g === gen && st) { st.verr = true; strip(); } });
    loadTones(st.tones).then(() => { if (g === gen && st && st.verr) setTimeout(() => { if (g === gen && st && st.verr) loadTones(st.tones.filter((k) => !st.variants[k])); }, 15000); });
    try {
      const res = await app.engine.check(text);
      if (g !== gen) return;
      st.res = res; st.phase = "done";
      K.record(text, res);
      if (res.corrected.trim() !== text.trim()) put(res.corrected, "fix");
      else { st.applied = "fix"; strip(); }
    } catch (e) {
      if (g !== gen) return;
      st.phase = "error"; st.error = e.message || String(e); strip();
    }
  }

  // Replaces the checked text in the box. The first time uses the selection or whole box; later swaps replace Kolom's own text.
  function put(text, key) {
    const full = st.lead + text.trim() + st.trail;
    if (st.first) { K.sheet.replace(full); st.first = false; } else KB.k("again", full);
    st.applied = key;
    strip();
  }

  $("top").addEventListener("click", (e) => {
    const b = e.target.closest("[data-a]");
    if (!b) return;
    feedback(null);
    const a = b.dataset.a;
    if (bnBuf && a !== "bnpick") bnCommit();
    switch (a) {
      case "bnpick": bnCommit(b.dataset.w); commit(" "); break;
      case "app": KB.openApp("write"); break;
      case "settings": KB.openApp("settings"); break;
      case "hide": KB.k("hide"); break;
      case "paste": KB.k("paste"); typed = ""; break;
      case "close": closeStrip(); break;
      case "pick": { const w = b.dataset.w; KB.k("pick", w); learn(w); typed = w.slice(-1) + " "; curWord = ""; spellRes = null; toolbar(); break; }
      case "tools": showTools = true; toolbar(); break;
      case "voice": startVoice(); break;
      case "vstop": closeStrip(); break;
      case "vlang": KB.k("voiceStop"); startVoice(st.lang === "bn-BD" ? "en-US" : "bn-BD"); break;
      case "askmic": KB.k("askmic"); closeStrip(); break;
      case "italic": {
        if (hasSel) {
          const t = K.sheet.text() || "";
          const chars = Array.from(t);
          const out = chars.some(isItal) ? chars.map(PLAIN).join("") : chars.map(ITAL).join("");
          if (t) K.sheet.replace(out);
        } else {
          italic = !italic;
          toolbar();
        }
        break;
      }
      case "fix": { if (needKey()) break; const t = readText(); if (t) quickFix(t); break; }
      case "tones": case "explain": {
        if (needKey()) break;
        const t = readText();
        if (t) openPanel(a === "tones" ? "tone" : "fix", t, null);
        break;
      }
      case "retry": if (st && st.text) quickFix(st.text); break;
      case "tone": {
        const k = b.dataset.key, v = st.variants[k];
        if (v && st.applied !== k) put(v, k);
        else if (!v && st.verr && !st.busy) { // fetch just this tone
          const g = gen, s0 = st;
          st.busy = k; strip();
          app.engine.variants(s0.text, [k]).then((one) => {
            if (g !== gen || st !== s0) return;
            st.busy = null;
            if (one[k]) { st.variants[k] = one[k]; put(one[k], k); } else strip();
          }).catch(() => { if (g === gen && st === s0) { st.busy = null; strip(); } });
        }
        break;
      }
      case "undo":
        if (!st.res) break;
        if (st.applied === "fix" || st.applied === null) {
          if (st.applied === "fix" && !st.first) { KB.k("again", st.text); st.applied = null; strip(); }
        } else put(st.res.corrected, "fix");
        break;
      case "more": openPanel("fix", st.text, st); break;
      default: break;
    }
  });

  /* ---------------- panel: every mistake explained, or all tones ---------------- */
  let review = null, panelFrom = null;
  function openPanel(tab, text, fromStrip) {
    panelFrom = fromStrip ? Object.assign({}, fromStrip) : Object.assign({ first: true }, wrap(text));
    gen++;
    $("keys").hidden = true; $("top").hidden = true; $("panel").hidden = false;
    $("pTitle").textContent = tab === "tone" ? "Rewrite in a different tone" : "Your mistakes, explained";
    const h = Math.max(320, Math.min(560, Math.round(window.screen.height * 0.66)));
    $("panel").style.height = h + "px";
    KB.k("height", h + "," + window.innerWidth);
    review = new KolomReview({
      host: $("review"), mode: "android", replaceLabel: "Replace",
      engine: () => app.engine, cfg: () => app.cfg,
      onReplace: (t) => {
        const full = panelFrom.lead + t.trim() + panelFrom.trail;
        if (panelFrom.first) K.sheet.replace(full); else KB.k("again", full);
        closePanel();
      },
      onCopy: (t) => K.copy(t),
      onRecord: (t, r) => { if (!fromStrip) K.record(t, r); },
    });
    review.run(text, tab);
  }

  function closePanel() {
    review = null;
    $("review").innerHTML = "";
    $("panel").hidden = true; $("keys").hidden = false; $("top").hidden = false;
    toolbar();
    fitHeight();
  }
  $("pBack").onclick = closePanel;

  function fitHeight() {
    requestAnimationFrame(() => KB.k("height", Math.ceil($("kb").getBoundingClientRect().height) + "," + window.innerWidth));
  }

  /* ---------------- start / stop ---------------- */
  window.__kbStart = async (f) => {
    field = Object.assign({ action: "enter", password: false, numbers: false, caps: false }, f || {});
    app.cfg = C.normalizeSettings(await K.getSettings());
    app.engine.cfg = app.cfg;
    app.applyTheme();
    typed = ""; manualShift = false;
    curWord = field.word || ""; spellRes = null; showTools = false;
    layout = field.numbers ? "sym" : "abc";
    bnBuf = ""; bnSug = null;
    shift = app.cfg.kbAutoCaps && field.sentence && layout === "abc" && !bnOn() ? 1 : 0;
    if (review) closePanel(); else toolbar();
    renderKeys();
    fitHeight();
  };
  window.__kbEnd = () => { if (bnBuf) { KB.k("finish"); bnBuf = ""; bnSug = null; } endPress(); if (st && st.phase === "voice") KB.k("voiceStop"); gen++; st = null; if (review) closePanel(); };

  const f0 = KB.field();
  window.__kbStart(f0);
})();
