/* Kolom's Bangla phonetic typing: Banglish letters in, Bangla script out, plus Bangla word suggestions.
   Written for Kolom; the letter scheme follows the common phonetic convention Bangla typists know. */
(function () {
  "use strict";

  // Consonants (case matters: T ট / t ত, D ড / d দ, N ণ / n ন, Sh ষ / sh শ, R ড়).
  const CONS = {
    kkh: "ক্ষ", kSh: "ক্ষ", gg: "জ্ঞ",
    kh: "খ", gh: "ঘ", Ng: "ঙ", ch: "ছ", jh: "ঝ", NG: "ঞ", Th: "ঠ", Dh: "ঢ", th: "থ", dh: "ধ", ph: "ফ", bh: "ভ",
    sh: "শ", Sh: "ষ", Rh: "ঢ়",
    k: "ক", q: "ক", g: "গ", c: "চ", j: "জ", T: "ট", D: "ড", N: "ণ", t: "ত", d: "দ", n: "ন", p: "প", f: "ফ",
    b: "ব", v: "ভ", m: "ম", z: "য", r: "র", l: "ল", S: "শ", s: "স", h: "হ", R: "ড়", x: "ক্স",
    K: "ক", G: "গ", C: "চ", J: "জ", P: "প", B: "ব", V: "ভ", M: "ম", L: "ল", H: "হ", F: "ফ", Q: "ক", X: "ক্স", Z: "য",
  };
  // Vowels: [on their own, as a sign after a consonant].
  const VOW = {
    rri: ["ঋ", "ৃ"], OI: ["ঐ", "ৈ"], OU: ["ঔ", "ৌ"], oo: ["উ", "ু"], ee: ["ঈ", "ী"],
    a: ["আ", "া"], A: ["আ", "া"], i: ["ই", "ি"], I: ["ঈ", "ী"], u: ["উ", "ু"], U: ["ঊ", "ূ"],
    e: ["এ", "ে"], E: ["এ", "ে"], O: ["ও", "ো"], o: ["অ", ""],
  };
  const CONS_KEYS = Object.keys(CONS).sort((a, b) => b.length - a.length);
  const VOW_KEYS = Object.keys(VOW).sort((a, b) => b.length - a.length);

  // Consonant pairs that join into one conjunct when typed together.
  const JOIN = new Set(["k t", "n d", "n dh", "n t", "n th", "n D", "N D", "N T", "n T", "m p", "m b", "m bh", "s t", "s th",
    "s k", "s p", "s m", "s n", "Sh T", "Sh Th", "Sh N", "sh ch", "c ch", "j jh", "l p", "p t", "t m", "d m", "d bh",
    "b d", "g dh", "k S", "n j", "n c", "n ch", "N Th", "t th", "d dh", "p p", "Ng k", "Ng g"]);
  const DOUBLE = new Set(["k", "g", "c", "j", "T", "D", "t", "d", "n", "m", "l", "p", "b", "s", "N", "f"]);
  // r-fola / l-fola after these.
  const RFOLA = new Set(["k", "g", "gh", "t", "th", "d", "dh", "p", "ph", "f", "b", "bh", "v", "s", "sh", "S", "Sh", "T", "D", "j", "kh"]);

  function tokens(s) {
    const out = [];
    let i = 0;
    while (i < s.length) {
      if (s.startsWith("ng", i) && !s.startsWith("ngh", i)) { out.push({ t: "ng", r: "ng" }); i += 2; continue; }
      let hit = null;
      for (const k of VOW_KEYS) if (s.startsWith(k, i)) { hit = { t: "v", r: k }; break; }
      if (!hit) for (const k of CONS_KEYS) if (s.startsWith(k, i)) { hit = { t: "c", r: k }; break; }
      if (!hit) {
        const ch = s[i];
        if (ch === "y" || ch === "Y") hit = { t: "y", r: ch };
        else if (ch === "w" || ch === "W") hit = { t: "w", r: ch };
        else if (ch === "^") hit = { t: "^", r: ch };
        else hit = { t: "x", r: ch };
      }
      out.push(hit);
      i += hit.r.length;
    }
    return out;
  }

  /** Banglish → Bangla, e.g. "ami tomake bhalobashi" → "আমি তমাকে ভালবাশি" (suggestions then fix spelling). */
  function translit(s) {
    if (s === "o") return "ও";
    const tk = tokens(s);
    let out = "", prev = "start", prevR = "", cluster = 0, clusterAtStart = false;
    const cons = (bn, r) => {
      let join = false;
      if (prev === "c") {
        if (prevR === r && DOUBLE.has(r)) join = true;
        else if (JOIN.has(prevR + " " + r)) join = true;
        else if ((r === "r" || r === "l") && RFOLA.has(prevR) && (clusterAtStart || cluster >= 2 || r === "r")) join = true;
      }
      if (join) { out += "্" + bn; cluster++; }
      else { out += bn; clusterAtStart = prev === "start"; cluster = 1; }
      prev = "c"; prevR = r;
    };
    for (let k = 0; k < tk.length; k++) {
      const x = tk[k], next = tk[k + 1];
      if (x.t === "ng") {
        if (next && next.t === "v") cons("ঙ", "Ng");
        else { out += "ং"; prev = "v"; prevR = ""; }
      } else if (x.t === "c") {
        cons(CONS[x.r], x.r);
      } else if (x.t === "y") {
        if (prev === "c") { out += "্য"; prev = "c"; prevR = "y"; }
        else { out += "য়"; prev = "c"; prevR = "y"; cluster = 1; }
      } else if (x.t === "w") {
        if (prev === "c") { out += "্ব"; prevR = "w"; }
        else { out += "ও"; prev = "v"; }
      } else if (x.t === "v") {
        const [ind, sign] = VOW[x.r];
        if (prev === "c") {
          if (x.r === "o") out += next ? "" : "ো";
          else out += sign;
        } else {
          out += x.r === "o" ? (prev === "start" ? "অ" : "ও") : ind;
        }
        prev = "v"; prevR = "";
      } else if (x.t === "^") {
        out += "ঁ";
      } else {
        out += x.r; prev = "start"; prevR = "";
      }
    }
    return out;
  }

  // A rough sound key for comparing spellings: same key = same word typed two ways.
  const SK = {
    "ক": "k", "খ": "kh", "গ": "g", "ঘ": "gh", "ঙ": "ng", "চ": "c", "ছ": "ch", "জ": "j", "ঝ": "jh", "ঞ": "n", "ট": "t", "ঠ": "th",
    "ড": "d", "ঢ": "dh", "ণ": "n", "ত": "t", "থ": "th", "দ": "d", "ধ": "dh", "ন": "n", "প": "p", "ফ": "f", "ব": "b", "ভ": "bh",
    "ম": "m", "য": "j", "র": "r", "ল": "l", "শ": "s", "ষ": "s", "স": "s", "হ": "h", "ড়": "r", "ঢ়": "r", "য়": "y", "ৎ": "t",
    "ং": "ng", "ঃ": "", "ঁ": "",
    "অ": "o", "আ": "a", "ই": "i", "ঈ": "i", "উ": "u", "ঊ": "u", "ঋ": "ri", "এ": "e", "ঐ": "oi", "ও": "o", "ঔ": "ou",
    "া": "a", "ি": "i", "ী": "i", "ু": "u", "ূ": "u", "ৃ": "ri", "ে": "e", "ৈ": "oi", "ো": "o", "ৌ": "ou",
  };
  const SIGNS = new Set(["া", "ি", "ী", "ু", "ূ", "ৃ", "ে", "ৈ", "ো", "ৌ", "্", "়"]);
  const isCons = (c) => c >= "ক" && c <= "হ" || c === "ড়" || c === "ঢ়" || c === "য়";

  function key(bn) {
    const chars = Array.from(bn.normalize("NFC"));
    let out = "";
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i], nx = chars[i + 1];
      if (c === "়") { // nukta: ড় ঢ় য়
        if (out.endsWith("dh")) out = out.slice(0, -2) + "r"; else if (out.endsWith("d")) out = out.slice(0, -1) + "r"; else if (out.endsWith("j")) out = out.slice(0, -1) + "y";
        continue;
      }
      if (c === "্") { if (nx === "য" || nx === "ব") i++; continue; } // য-fola / ব-fola just double the sound
      out += SK[c] != null ? SK[c] : "";
      // the unwritten "o" between two consonants
      if (isCons(c) && nx && !SIGNS.has(nx) && isCons(nx)) out += "o";
    }
    return out;
  }
  const loose = (k) => k.replace(/[houy]/g, "").replace(/ng/g, "n").replace(/(.)\1/g, "$1");

  // Common Bangla words, most used first.
  const WORDS = `
আমি তুমি আপনি সে তার তোমার আমার আপনার আমরা তোমরা তারা ওরা আমাদের তোমাদের তাদের আপনাদের এই ওই সেই কি কী কে কেন কেমন কোথায় কখন কবে কত কোন কোনো
না হ্যাঁ হা আর ও এবং কিন্তু তবে তাই যদি তাহলে যে যা যখন তখন এখন আজ কাল আগামীকাল পরশু গতকাল সকাল দুপুর বিকাল বিকেল সন্ধ্যা রাত সময় দিন মাস বছর সপ্তাহ
আছি আছো আছেন আছে আছে ছিলাম ছিলে ছিল ছিলেন থাকবো থাকবে থাকি থাকো থাকে হবে হবো হয় হলো হয়েছে হয়েছিল হচ্ছে হতে হলে হয়ে
করি করো করেন করে করবো করবে করবেন করছি করছো করছে করছেন করেছি করেছো করেছে করেছেন করলাম করলে করেছিলাম করতে কর করা করার
যাই যাও যান যায় যাবো যাবে যাবেন যাচ্ছি যাচ্ছো যাচ্ছে গেছি গেছো গেছে গেলাম গেলে যেতে যাওয়া যাওয়ার
আসি আসো আসেন আসে আসবো আসবে আসবেন আসছি আসছো আসছে এসেছি এসেছো এসেছে এলাম এসো আসতে আসা
খাই খাও খান খায় খাবো খাবে খাবেন খাচ্ছি খেয়েছি খেয়েছো খেয়েছে খেলাম খেতে খাওয়া খাবার
দেই দাও দেন দেয় দেবো দিবো দেবে দিবে দিচ্ছি দিয়েছি দিয়েছো দিয়েছে দিলাম দিতে দেওয়া দিয়ে দাও
নেই নাও নেন নেয় নেবো নিবো নেবে নিবে নিচ্ছি নিয়েছি নিয়েছে নিলাম নিতে নেওয়া নিয়ে
বলি বলো বলেন বলে বলবো বলবে বলছি বলছো বলছে বলেছি বলেছো বলেছে বললাম বললে বলতে বলা বলার
দেখি দেখো দেখেন দেখে দেখবো দেখবে দেখছি দেখেছি দেখেছো দেখলাম দেখতে দেখা
জানি জানো জানেন জানে জানবো জানতাম জানতে জানা জানাবো জানাও জানাবেন
পারি পারো পারেন পারে পারবো পারবে পারবেন পারছি পারলাম পারতে পারি না
চাই চাও চান চায় চাইবো চাইছি চেয়েছি চাইলে চাইতে
লাগে লাগবে লাগছে লেগেছে লাগলো
ভালো ভাল খারাপ সুন্দর অনেক একটু কম বেশি সব সবাই সবকিছু কিছু কিছুই কেউ কোথাও সবসময় কখনো আবার এখনই এখানে ওখানে সেখানে যেখানে
বড় ছোট নতুন পুরনো পুরাতন গরম ঠান্ডা সহজ কঠিন দ্রুত তাড়াতাড়ি আস্তে ধীরে সত্যি সত্য মিথ্যা ঠিক ভুল আসলে হয়তো অবশ্যই নিশ্চয়ই শুধু মাত্র এমন তেমন
ভালোবাসি ভালোবাসা ভালবাসি ভালবাসা প্রেম বন্ধু বন্ধুরা মা বাবা আম্মু আব্বু ভাই বোন ভাইয়া আপু দাদা দিদি নানা নানী দাদী চাচা চাচী মামা মামী খালা খালু ফুফু স্বামী স্ত্রী বউ ছেলে মেয়ে বাচ্চা শিশু মানুষ লোক
ধন্যবাদ দুঃখিত সালাম আসসালামু আলাইকুম শুভ সকাল রাত্রি স্বাগতম অভিনন্দন শুভেচ্ছা দোয়া মাফ ক্ষমা প্লিজ দয়া
বাড়ি বাসা ঘর অফিস স্কুল কলেজ বিশ্ববিদ্যালয় ক্লাস পরীক্ষা পড়া পড়াশোনা লেখা বই খাতা কলম শিক্ষক ছাত্র ছাত্রী হাসপাতাল ডাক্তার ওষুধ জ্বর অসুখ অসুস্থ সুস্থ ব্যথা
কাজ চাকরি টাকা পয়সা দাম বেতন ব্যবসা দোকান বাজার কেনা বেচা টাকা বিল খরচ
খাবার ভাত মাছ মাংস ডাল রুটি চা পানি জল দুধ ডিম সবজি ফল আম কলা মিষ্টি নাস্তা দুপুরের রাতের
গাড়ি বাস রিকশা ট্রেন রাস্তা জ্যাম পথ শহর গ্রাম দেশ বাংলাদেশ ঢাকা চট্টগ্রাম সিলেট খুলনা রাজশাহী বরিশাল রংপুর ময়মনসিংহ
ফোন মোবাইল কল মেসেজ নম্বর ইন্টারনেট ছবি ভিডিও গান সিনেমা খেলা ক্রিকেট ফুটবল
মন হৃদয় চোখ মুখ হাত পা মাথা শরীর জীবন স্বপ্ন আশা ভয় রাগ খুশি দুঃখ কষ্ট আনন্দ হাসি কান্না ইচ্ছা মনে ভাবি ভাবছি ভাবো চিন্তা
বৃষ্টি রোদ আকাশ চাঁদ সূর্য তারা ফুল গাছ নদী সমুদ্র পাহাড় বাতাস শীত গ্রীষ্ম বর্ষা
এক দুই তিন চার পাঁচ ছয় সাত আট নয় দশ একটা দুইটা প্রথম দ্বিতীয় শেষ
শুক্রবার শনিবার রবিবার সোমবার মঙ্গলবার বুধবার বৃহস্পতিবার ঈদ পূজা ছুটি জন্মদিন বিয়ে দাওয়াত
কেমন আছো কেমন আছেন ভালো আছি কি করো কি করছো কোথায় আছো খেয়েছো ঘুম ঘুমাবো ঘুমাও উঠেছি উঠো
সাথে সঙ্গে জন্য কাছে থেকে পর্যন্ত মধ্যে ভিতরে বাইরে উপরে নিচে সামনে পেছনে পাশে আগে পরে দিকে মতো মত নিয়ে দিয়ে ছাড়া ছাড়াও
একা একসাথে তাড়া দেরি দেরিতে অপেক্ষা খবর কথা কথাবলা গল্প প্রশ্ন উত্তর সমস্যা সমাধান উপায় দরকার প্রয়োজন জরুরি গুরুত্বপূর্ণ সম্ভব অসম্ভব
বুঝি বুঝো বুঝেছি বুঝলাম বুঝতে বুঝিনি শিখি শিখছি শিখতে মনে রাখো ভুলে গেছি ভুলবো
হাসো কাঁদো কাঁদছি ঘুরতে বেড়াতে খেলতে পড়তে লিখতে শুনতে শুনি শুনো শুনেছি শুনলাম শোনো ডাকো ডাকি ফিরে ফিরবো ফিরছি অপেক্ষা থামো চলো চল চলেন চলবে চলছে
আমাকে তোমাকে তাকে ওকে আপনাকে আমাদেরকে তোমার তোর তুই তোকে কোরো কোরো না একটা একটি দুটো তো তোমায় আমায় মনে হয় জানিনা জানি না পারবো না হবে না নাকি নয় নেই ঠিক আছে আচ্ছা আরে ওহ হুম হুমম ইনশাআল্লাহ আলহামদুলিল্লাহ মাশাআল্লাহ সুবহানাল্লাহ খোদা হাফেজ আল্লাহ
`.trim().split(/\s+/);

  const DICT = [];
  const seen = new Set();
  WORDS.forEach((w, i) => { if (!seen.has(w)) { seen.add(w); const k = key(w); DICT.push({ w, k, l: loose(k), r: i }); } });

  function learnedList() { try { return JSON.parse(localStorage.getItem("kolomLearnedBn") || "{}"); } catch (e) { return {}; } }
  let learnedBn = learnedList();
  function learn(w) {
    if (!/^[ঀ-৿]+$/.test(w) || w.length < 2) return;
    learnedBn[w] = (learnedBn[w] || 0) + 1;
    try { localStorage.setItem("kolomLearnedBn", JSON.stringify(learnedBn)); } catch (e) { /* full */ }
  }

  /** What the bar shows for a Banglish word: default (what space types) and other choices. */
  function suggest(roman) {
    const tr = translit(roman);
    const k = key(tr), l = loose(k);
    const pool = DICT.slice();
    for (const w of Object.keys(learnedBn)) if (!seen.has(w)) { const kk = key(w); pool.push({ w, k: kk, l: loose(kk), r: 900 }); }
    const sc = (e) => (learnedBn[e.w] || 0) * 300 + (2000 - e.r);
    const exact = pool.filter((e) => e.k === k).sort((a, b) => sc(b) - sc(a));
    const near = pool.filter((e) => e.k !== k && e.l === l).sort((a, b) => sc(b) - sc(a));
    const comp = l.length >= 2 ? pool.filter((e) => e.l.length > l.length && e.l.startsWith(l)).sort((a, b) => sc(b) - sc(a)) : [];
    const def = exact.length ? exact[0].w : roman.length >= 3 && near.length ? near[0].w : tr;
    const list = [];
    [def, ...exact.map((e) => e.w), ...near.map((e) => e.w), tr, ...comp.map((e) => e.w)].forEach((w) => { if (w && !list.includes(w)) list.push(w); });
    return { def, live: exact.length ? exact[0].w : tr, list: list.slice(0, 4) };
  }

  const DIGITS = "০১২৩৪৫৬৭৮৯";
  window.KolomBangla = { translit, suggest, learn, key, digit: (d) => DIGITS[+d] || d };
})();
