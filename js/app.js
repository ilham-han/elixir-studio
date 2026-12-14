/* Elixir Studio — aplikasi statis, data di localStorage. Tanpa server, tanpa AI. */
(function () {
  "use strict";

  var STORE_KEY = "elixir-studio-v1";
  var DATA_VERSION = 1;
  var MIN_SHOTS = 8, MAX_SHOTS = 12, TOTAL_SEC = 60, MAX_CLIP_SEC = 8;

  var PHASES = {
    hook: { label: "Hook", cls: "ph-hook" },
    story: { label: "Cerita utama", cls: "ph-story" },
    elixir: { label: "Momen Elixir", cls: "ph-elixir" },
    closing: { label: "Penutup", cls: "ph-closing" }
  };

  var CAMERAS = {
    hook: ["Extreme close-up, fast push-in", "Close-up on the key object, rack focus to face"],
    story: ["Wide establishing shot, slow dolly", "Medium shot, eye level", "Over-the-shoulder shot", "Close-up on facial reaction", "Low angle medium shot, slow tracking", "Two-shot, handheld subtle movement"],
    elixir: ["Macro close-up of the perfume bottle, slow motion mist spray", "Close-up of face as the scent is noticed, slow push-in"],
    closing: ["Medium shot, slow pull back", "Wide shot, crane up, final frame holds"]
  };

  var MINOR_KEYWORDS = ["masa kecil", "waktu kecil", "saat kecil", "ketika kecil", "sewaktu kecil", "gadis kecil", "putri kecil", "anak-anak", "anak kecil", "bocah", "balita", "bayi", "remaja", "belia", "sd", "smp", "sma", "child", "kid", "teen", "teenager", "little girl", "young girl"];
  var MINOR_AGE_RE = /\b(usia|umur|berusia|berumur)\s*([1-9]|1[0-7])\s*(tahun|th)\b|\b([1-9]|1[0-7])[- ]?(year|yo\b)/i;

  var AUDIT_ITEMS = [
    { id: "anchor", title: "Jangkar emosional sebelum krisis", hint: "Penonton sudah diberi alasan untuk peduli pada tokoh (momen hangat atau kecil) sebelum masalah datang." },
    { id: "show", title: "Show, bukan tell", hint: "Perasaan terlihat dari aksi dan ekspresi, bukan diucapkan lewat narasi atau caption." },
    { id: "motive", title: "Motif antagonis jelas", hint: "Penonton paham kenapa antagonis bertindak, walau tidak setuju." },
    { id: "foreshadow", title: "Foreshadowing terbayar", hint: "Petunjuk yang ditanam sudah dibayar di episode ini, atau dicatat kapan akan dibayar." },
    { id: "continuity", title: "Kontinuitas", hint: "Wajah, baju, lokasi, properti dan botol parfum sama di semua shot dan dengan episode sebelumnya." },
    { id: "qc", title: "QC audio dan bahasa", hint: "Volume dan sinkron suara rapi, ejaan caption benar, tidak ada teks atau huruf acak buatan AI di video." }
  ];

  // ---------- State ----------
  var state = load();
  var ui = { tab: "episodes", epId: state.episodes[0] ? state.episodes[0].id : null, checkerEpId: "all" };
  var saveTimer = null;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid(prefix) { return (prefix || "id") + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var data = JSON.parse(raw);
        var err = validate(data);
        if (!err) return normalize(data);
        console.warn("Data tersimpan tidak valid:", err);
      }
    } catch (e) { console.warn(e); }
    return normalize(clone(window.ELIXIR_SAMPLE));
  }

  function normalize(d) {
    var s = window.ELIXIR_SAMPLE.settings;
    d.settings = Object.assign({}, s, d.settings || {});
    if (!Array.isArray(d.settings.bannedWords)) d.settings.bannedWords = s.bannedWords.slice();
    d.variants = d.variants || [];
    d.characters = d.characters || [];
    d.locations = d.locations || [];
    d.episodes = d.episodes || [];
    d.meta = d.meta || {};
    d.episodes.forEach(function (ep) {
      ep.castIds = ep.castIds || [];
      ep.shots = ep.shots || [];
      ep.audit = ep.audit || {};
      ["hook", "story", "elixir", "closing", "narration", "caption", "auditNotes"].forEach(function (k) { if (typeof ep[k] !== "string") ep[k] = ""; });
      ep.shotCount = clampInt(ep.shotCount, MIN_SHOTS, MAX_SHOTS, 8);
      ep.shots.forEach(function (sh) {
        sh.castIds = sh.castIds || [];
        ["action", "camera", "text", "phase", "locationId"].forEach(function (k) { if (typeof sh[k] !== "string") sh[k] = sh[k] == null ? "" : String(sh[k]); });
        sh.duration = clampInt(sh.duration, 1, MAX_CLIP_SEC, 6);
        sh.minor = !!sh.minor;
      });
    });
    d.version = DATA_VERSION;
    return d;
  }

  function validate(d) {
    if (!d || typeof d !== "object") return "Bukan objek JSON.";
    if (d.app && d.app !== "elixir-studio") return "File ini bukan cadangan Elixir Studio.";
    if (typeof d.version !== "number" || d.version > DATA_VERSION) return "Versi data tidak dikenal.";
    if (!Array.isArray(d.episodes) || !Array.isArray(d.characters)) return "Bagian episodes atau characters tidak ada.";
    return null;
  }

  function save() {
    setSaveState("Menyimpan…");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify(state));
        setSaveState("Tersimpan di browser");
      } catch (e) {
        setSaveState("Gagal menyimpan!");
        toast("Gagal menyimpan ke browser (penyimpanan penuh atau diblokir). Ekspor JSON sekarang.");
      }
    }, 300);
  }

  function setSaveState(t) { document.getElementById("saveState").textContent = t; }

  // ---------- Helpers ----------
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function clampInt(v, min, max, dflt) {
    var n = parseInt(v, 10);
    if (isNaN(n)) return dflt;
    return Math.max(min, Math.min(max, n));
  }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function getEp(id) { return byId(state.episodes, id); }
  function fmtTime(sec) { var m = Math.floor(sec / 60), s = sec % 60; return m + ":" + (s < 10 ? "0" : "") + s; }
  function splitSentences(t) {
    var m = (t || "").replace(/\s+/g, " ").trim().match(/[^.!?…]+[.!?…]*["'”’)]*/g) || [];
    return m.map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function ageNum(c) { var n = parseInt(c && c.age, 10); return isNaN(n) ? null : n; }
  function isMinorChar(c) { var a = ageNum(c); return a !== null && a < 18; }

  var toastTimer;
  function toast(msg) {
    var el = document.getElementById("toast");
    el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
  }

  function copyText(text, btn) {
    function done() {
      if (btn) {
        var old = btn.innerHTML;
        btn.classList.add("copied"); btn.textContent = "✓ Tersalin";
        setTimeout(function () { btn.classList.remove("copied"); btn.innerHTML = old; }, 1500);
      } else toast("Tersalin");
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text) ? done() : toast("Gagal menyalin"); });
    } else {
      fallbackCopy(text) ? done() : toast("Gagal menyalin");
    }
  }
  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    var ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(ta); return ok;
  }

  // ---------- Shot builder ----------
  function splitSeconds(total, parts) {
    var base = Math.floor(total / parts), rem = total - base * parts, out = [];
    for (var i = 0; i < parts; i++) out.push(base + (i < rem ? 1 : 0));
    return out;
  }

  function phasePlan(n) {
    var hook = n >= 11 ? 2 : 1;
    var closing = n >= 10 ? 2 : 1;
    var elixir = 2;
    var story = n - hook - closing - elixir;
    var hookSec = hook === 1 ? 6 : 8;
    var closingSec = closing === 1 ? 8 : 10;
    var elixirSec = 14;
    var storySec = TOTAL_SEC - hookSec - closingSec - elixirSec;
    return [
      { phase: "hook", count: hook, sec: hookSec },
      { phase: "story", count: story, sec: storySec },
      { phase: "elixir", count: elixir, sec: elixirSec },
      { phase: "closing", count: closing, sec: closingSec }
    ];
  }

  function detectMinorText(text) {
    var t = " " + (text || "").toLowerCase() + " ";
    var found = MINOR_KEYWORDS.filter(function (k) {
      return new RegExp("(^|[^a-z0-9])" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^a-z0-9]|$)").test(t);
    });
    var m = t.match(MINOR_AGE_RE);
    if (m) found.push(m[0].trim());
    return found;
  }

  function buildShots(ep) {
    var n = clampInt(ep.shotCount, MIN_SHOTS, MAX_SHOTS, 8);
    var shots = [];
    phasePlan(n).forEach(function (p) {
      var secs = splitSeconds(p.sec, p.count);
      var sentences = splitSentences(ep[p.phase]);
      for (var j = 0; j < p.count; j++) {
        var action;
        if (!sentences.length) {
          action = "[Isi aksi untuk bagian " + PHASES[p.phase].label + "]";
        } else {
          var a = Math.floor(j * sentences.length / p.count);
          var b = Math.floor((j + 1) * sentences.length / p.count);
          action = b > a ? sentences.slice(a, b).join(" ") : "Lanjutan: " + sentences[Math.min(a, sentences.length - 1)];
        }
        var cams = CAMERAS[p.phase];
        var cast = ep.castIds.slice();
        var minor = cast.some(function (id) { return isMinorChar(byId(state.characters, id)); }) || detectMinorText(action).length > 0;
        shots.push({
          id: uid("shot"),
          phase: p.phase,
          duration: secs[j],
          action: action,
          camera: cams[j % cams.length],
          castIds: cast,
          locationId: ep.locationId || "",
          text: "",
          minor: minor
        });
      }
    });
    if (shots.length && ep.caption) shots[shots.length - 1].text = ep.caption;
    return shots;
  }

  function shotStarts(ep) {
    var t = 0;
    return ep.shots.map(function (s) { var st = t; t += s.duration; return st; });
  }
  function totalDuration(ep) { return ep.shots.reduce(function (a, s) { return a + s.duration; }, 0); }

  function buildPrompt(ep, sh) {
    var S = state.settings;
    var id = S.promptLang === "id";
    var L = id
      ? { style: "GAYA", format: "FORMAT", loc: "LOKASI", chars: "TOKOH", face: "wajah", outfit: "pakaian", product: "PRODUK", action: "AKSI", camera: "KAMERA", audio: "AUDIO", avoid: "HINDARI", sec: "detik, satu shot tanpa potongan", missing: "[belum diisi]", minorChar: "digambar sebagai ilustrasi buku cerita", audioMinor: "hanya narasi voice-over; tokoh tidak berbicara.", bottle: "botol parfum", years: "tahun" }
      : { style: "STYLE", format: "FORMAT", loc: "LOCATION", chars: "CHARACTERS", face: "face", outfit: "outfit", product: "PRODUCT", action: "ACTION", camera: "CAMERA", audio: "AUDIO", avoid: "AVOID", sec: "seconds, one continuous shot", missing: "[not filled in]", minorChar: "depicted as a storybook illustration", audioMinor: "voice-over narration only; characters do not speak.", bottle: "perfume bottle", years: "years old" };
    var lines = [];
    lines.push(L.style + ": " + (sh.minor ? S.storybookStyle : S.style));
    lines.push(L.format + ": " + S.aspect + ", " + sh.duration + " " + L.sec + ".");
    var loc = byId(state.locations, sh.locationId);
    if (loc) lines.push(L.loc + ": " + loc.name + " — " + (loc.desc || L.missing));
    var chars = sh.castIds.map(function (cid) { return byId(state.characters, cid); }).filter(Boolean);
    if (chars.length) {
      lines.push(L.chars + ":");
      chars.forEach(function (c) {
        var age = ageNum(c) !== null ? " (" + c.age + " " + L.years + ")" : "";
        var extra = sh.minor && isMinorChar(c) ? "; " + L.minorChar : "";
        lines.push("- " + c.name + age + ": " + L.face + ": " + (c.face || L.missing) + "; " + L.outfit + ": " + (c.outfit || L.missing) + extra + ".");
      });
    }
    var mentionsBrand = (sh.action || "").toLowerCase().indexOf((S.brand || "").toLowerCase()) >= 0;
    if (sh.phase === "elixir" || mentionsBrand) {
      var lead = byId(state.characters, ep.leadId);
      var v = lead && byId(state.variants, lead.variantId);
      lines.push(L.product + ": " + S.brand + (v ? " " + v.name : "") + " " + L.bottle + " — " + ((v && v.bottle) || L.missing));
    }
    lines.push(L.action + ": " + (sh.action || L.missing));
    lines.push(L.camera + ": " + (sh.camera || L.missing));
    if (sh.minor) lines.push(L.audio + ": " + L.audioMinor);
    if (S.negative) lines.push(L.avoid + ": " + S.negative);
    return lines.join("\n");
  }

  function shotGaps(sh) {
    var gaps = [];
    var loc = byId(state.locations, sh.locationId);
    if (!loc) gaps.push("lokasi");
    else if (!loc.desc) gaps.push("deskripsi " + loc.name);
    sh.castIds.forEach(function (cid) {
      var c = byId(state.characters, cid);
      if (c && (!c.face || !c.outfit)) gaps.push("wajah/baju " + c.name);
    });
    return gaps;
  }

  // ---------- Checker ----------
  function findBanned(text) {
    var hits = [];
    var lower = (text || "").toLowerCase();
    var forms = [];
    state.settings.bannedWords.forEach(function (w) {
      var word = w.trim().toLowerCase();
      if (!word) return;
      forms.push(word);
      // Peluluhan imbuhan meN-/peN-: sembuh → (me)nyembuh(kan), sehat → (me)nyehat(kan), tenang → (me)nenang(kan), kuat → (me)nguat(kan), pulih → (me)mulih(kan).
      if (word.indexOf(" ") < 0 && word.length >= 4) {
        var c = word[0], rest = word.slice(1);
        if (c === "s" && "aiueo".indexOf(word[1]) >= 0) forms.push("ny" + rest);
        if (c === "t" && "aiueo".indexOf(word[1]) >= 0) forms.push("men" + rest, "pen" + rest);
        if (c === "k" && "aiueo".indexOf(word[1]) >= 0) forms.push("meng" + rest, "peng" + rest);
        if (c === "p" && "aiueo".indexOf(word[1]) >= 0) forms.push("mem" + rest, "pem" + rest);
      }
    });
    forms.forEach(function (word) {
      var i = lower.indexOf(word);
      while (i >= 0) { hits.push({ start: i, end: i + word.length, word: word }); i = lower.indexOf(word, i + word.length); }
    });
    hits.sort(function (a, b) { return a.start - b.start || b.end - a.end; });
    var merged = [];
    hits.forEach(function (h) {
      var last = merged[merged.length - 1];
      if (last && h.start < last.end) { last.end = Math.max(last.end, h.end); }
      else merged.push(h);
    });
    return merged;
  }

  function highlight(text, hits) {
    if (!hits.length) return esc(text);
    var out = "", pos = 0;
    hits.forEach(function (h) {
      out += esc(text.slice(pos, h.start)) + '<mark class="banned">' + esc(text.slice(h.start, h.end)) + "</mark>";
      pos = h.end;
    });
    return out + esc(text.slice(pos));
  }

  function analyzeEpisode(ep) {
    var strict = [
      { label: "Narasi", text: ep.narration },
      { label: "Caption", text: ep.caption }
    ];
    ep.shots.forEach(function (sh, i) { strict.push({ label: "Shot " + (i + 1) + " · teks layar/narasi", text: sh.text }); });
    var soft = [
      { label: "Hook", text: ep.hook }, { label: "Cerita utama", text: ep.story },
      { label: "Momen Elixir", text: ep.elixir }, { label: "Penutup", text: ep.closing }
    ];
    ep.shots.forEach(function (sh, i) { soft.push({ label: "Shot " + (i + 1) + " · aksi", text: sh.action }); });

    var banned = strict.map(function (f) { return Object.assign({}, f, { hits: findBanned(f.text) }); }).filter(function (f) { return f.hits.length; });
    var bannedSoft = soft.map(function (f) { return Object.assign({}, f, { hits: findBanned(f.text) }); }).filter(function (f) { return f.hits.length; });

    var minorIssues = ep.shots.map(function (sh, i) {
      var minorChars = sh.castIds.map(function (id) { return byId(state.characters, id); }).filter(isMinorChar);
      var kw = detectMinorText(sh.action + " " + sh.text);
      var detected = minorChars.length > 0 || kw.length > 0;
      return { index: i, shot: sh, chars: minorChars, keywords: kw, detected: detected };
    }).filter(function (m) { return m.detected || m.shot.minor; });

    var unflagged = minorIssues.filter(function (m) { return m.detected && !m.shot.minor; });
    var noAge = state.characters.filter(function (c) {
      return ageNum(c) === null && (ep.castIds.indexOf(c.id) >= 0 || ep.shots.some(function (s) { return s.castIds.indexOf(c.id) >= 0; }));
    });
    var auditDone = AUDIT_ITEMS.filter(function (a) { return ep.audit[a.id]; }).length;
    var timingOk = ep.shots.length >= MIN_SHOTS && ep.shots.length <= MAX_SHOTS && totalDuration(ep) === TOTAL_SEC;
    var ready = ep.shots.length > 0 && banned.length === 0 && unflagged.length === 0 && auditDone === AUDIT_ITEMS.length && timingOk;
    return { banned: banned, bannedSoft: bannedSoft, minorIssues: minorIssues, unflagged: unflagged, noAge: noAge, auditDone: auditDone, timingOk: timingOk, ready: ready };
  }

  // ---------- Rendering ----------
  var main = document.getElementById("app");

  function render() {
    document.querySelectorAll(".tabs button").forEach(function (b) {
      b.setAttribute("aria-selected", String(b.dataset.tab === ui.tab));
    });
    var html = "";
    if (ui.tab === "episodes") html = renderEpisodes();
    else if (ui.tab === "bible") html = renderBible();
    else if (ui.tab === "checker") html = renderChecker();
    else html = renderData();
    main.innerHTML = html;
  }

  function charColor(id) { var c = byId(state.characters, id); return (c && c.color) || "#8e7cc3"; }
  function charName(id) { var c = byId(state.characters, id); return c ? c.name : "(tanpa tokoh utama)"; }

  function renderEpisodeList() {
    var groups = {};
    var order = [];
    state.episodes.forEach(function (ep) {
      var k = ep.leadId || "_";
      if (!groups[k]) { groups[k] = []; order.push(k); }
      groups[k].push(ep);
    });
    var h = '<div class="row between"><h2>Episode</h2><button class="btn small primary" data-action="add-ep">+ Episode</button></div>';
    if (!state.episodes.length) h += '<p class="empty">Belum ada episode.</p>';
    order.forEach(function (k) {
      h += '<div class="ep-group"><h3><span class="dot" style="background:' + esc(charColor(k)) + '"></span>' + esc(charName(k)) + "</h3><ul class=\"ep-list\">";
      groups[k].forEach(function (ep) {
        var a = analyzeEpisode(ep);
        var badge = !ep.shots.length ? '<span class="badge neutral">Draf</span>'
          : a.ready ? '<span class="badge ok">Siap rilis</span>'
          : (a.banned.length || a.unflagged.length) ? '<span class="badge bad">Perlu cek</span>'
          : '<span class="badge warn">Audit ' + a.auditDone + "/" + AUDIT_ITEMS.length + "</span>";
        h += '<li><button class="ep-item" data-action="open-ep" data-id="' + esc(ep.id) + '"' + (ep.id === ui.epId ? ' aria-current="true"' : "") + "><span><span>" + esc(ep.title || "Tanpa judul") + '</span><br><span class="meta">' + ep.shots.length + " shot</span></span>" + badge + "</button></li>";
      });
      h += "</ul></div>";
    });
    return h;
  }

  function optionList(list, selected, emptyLabel) {
    var h = emptyLabel != null ? '<option value="">' + esc(emptyLabel) + "</option>" : "";
    list.forEach(function (x) { h += '<option value="' + esc(x.id) + '"' + (x.id === selected ? " selected" : "") + ">" + esc(x.name) + "</option>"; });
    return h;
  }

  function castChips(scope, id, selectedIds) {
    if (!state.characters.length) return '<p class="hint">Belum ada tokoh. Tambahkan di tab Tokoh &amp; Lokasi.</p>';
    return '<div class="chips">' + state.characters.map(function (c) {
      return '<label class="chip-check"><input type="checkbox" data-scope="' + scope + '" data-id="' + esc(id) + '" data-multi="castIds" value="' + esc(c.id) + '"' + (selectedIds.indexOf(c.id) >= 0 ? " checked" : "") + ">" + esc(c.name) + (isMinorChar(c) ? " <span class=\"badge warn\">&lt;18</span>" : "") + "</label>";
    }).join("") + "</div>";
  }

  function field(scope, id, key, label, value, opts) {
    opts = opts || {};
    var attrs = 'data-scope="' + scope + '" data-id="' + esc(id) + '" data-field="' + key + '" id="f-' + esc(scope + "-" + id + "-" + key) + '"';
    var input = opts.textarea
      ? "<textarea " + attrs + (opts.rows ? ' rows="' + opts.rows + '"' : "") + (opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : "") + ">" + esc(value) + "</textarea>"
      : '<input type="' + (opts.type || "text") + '" ' + attrs + ' value="' + esc(value) + '"' + (opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : "") + (opts.min != null ? ' min="' + opts.min + '"' : "") + (opts.max != null ? ' max="' + opts.max + '"' : "") + ">";
    return '<div class="field"><label for="f-' + esc(scope + "-" + id + "-" + key) + '">' + esc(label) + "</label>" + input + (opts.hint ? '<p class="hint">' + opts.hint + "</p>" : "") + "</div>";
  }

  function selectField(scope, id, key, label, options) {
    var fid = "f-" + scope + "-" + id + "-" + key;
    return '<div class="field"><label for="' + esc(fid) + '">' + esc(label) + '</label><select id="' + esc(fid) + '" data-scope="' + scope + '" data-id="' + esc(id) + '" data-field="' + key + '">' + options + "</select></div>";
  }

  function renderEpisodes() {
    var ep = getEp(ui.epId);
    var h = '<div class="split"><aside class="card">' + renderEpisodeList() + "</aside><section>";
    if (!ep) {
      h += '<div class="card empty">Pilih atau tambah episode.</div>';
    } else {
      var shotOpts = "";
      for (var n = MIN_SHOTS; n <= MAX_SHOTS; n++) shotOpts += '<option value="' + n + '"' + (ep.shotCount === n ? " selected" : "") + ">" + n + " shot</option>";
      h += '<div class="card stack">' +
        '<div class="row between"><h2>' + esc(ep.title || "Tanpa judul") + '</h2><button class="btn small danger" data-action="del-ep" data-id="' + esc(ep.id) + '">Hapus episode</button></div>' +
        '<div class="grid two">' +
          field("ep", ep.id, "title", "Judul episode", ep.title) +
          selectField("ep", ep.id, "leadId", "Tokoh utama (menentukan varian parfum)", optionList(state.characters, ep.leadId, "— pilih —")) +
          selectField("ep", ep.id, "locationId", "Lokasi utama", optionList(state.locations, ep.locationId, "— pilih —")) +
          selectField("ep", ep.id, "shotCount", "Jumlah shot (total 60 detik)", shotOpts) +
        "</div>" +
        '<div class="field"><label>Pemeran di episode ini</label>' + castChips("ep", ep.id, ep.castIds) + "</div>" +
      "</div>";

      h += '<div class="card stack"><h3>Template cerita</h3><p class="hint">Tulis per kalimat. Kalimat dibagi rata ke shot di bagian masing-masing.</p>' +
        '<div class="grid two">' +
          field("ep", ep.id, "hook", "1. Hook (detik 0–6/8)", ep.hook, { textarea: true, placeholder: "Gambar pembuka yang membuat penonton berhenti menggulir." }) +
          field("ep", ep.id, "story", "2. Cerita utama", ep.story, { textarea: true, rows: 5, placeholder: "Konflik, jangkar emosi, motif antagonis." }) +
          field("ep", ep.id, "elixir", "3. Momen Elixir (±14 detik)", ep.elixir, { textarea: true, placeholder: "Kapan dan bagaimana parfum muncul." }) +
          field("ep", ep.id, "closing", "4. Penutup", ep.closing, { textarea: true, placeholder: "Payoff dan cliffhanger ke episode berikutnya." }) +
          field("ep", ep.id, "narration", "Narasi / voice-over", ep.narration, { textarea: true, hint: "Diperiksa kata terlarang." }) +
          field("ep", ep.id, "caption", "Caption unggahan", ep.caption, { textarea: true, hint: "Diperiksa kata terlarang. Juga ditempel ke teks shot terakhir." }) +
        "</div>" +
        '<div class="row"><button class="btn primary" data-action="build-shots" data-id="' + esc(ep.id) + '">✦ Susun ' + ep.shotCount + " shot</button>" +
        (ep.shots.length ? '<button class="btn" data-action="copy-all" data-id="' + esc(ep.id) + '">Salin semua prompt</button>' : "") +
        "</div></div>";

      h += '<div class="card" id="shotsArea">' + renderShots(ep) + "</div>";
    }
    return h + "</section></div>";
  }

  function renderTimeline(ep) {
    var total = totalDuration(ep) || 1;
    var bar = ep.shots.map(function (s, i) {
      return '<span class="' + PHASES[s.phase].cls + '" style="width:' + (s.duration / total * 100) + '%" title="Shot ' + (i + 1) + '"></span>';
    }).join("");
    var tot = totalDuration(ep);
    var status = tot === TOTAL_SEC ? '<span class="badge ok">Total ' + tot + " detik</span>" : '<span class="badge bad">Total ' + tot + " detik (harus 60)</span>";
    return '<div class="row between"><h3>Shot list</h3>' + status + '</div><div class="timeline" aria-hidden="true">' + bar + '</div><div class="legend">' +
      Object.keys(PHASES).map(function (k) { return '<span><i class="' + PHASES[k].cls + '"></i>' + PHASES[k].label + "</span>"; }).join("") + "</div>";
  }

  function renderShots(ep) {
    if (!ep.shots.length) return '<p class="empty">Isi template lalu tekan <b>Susun shot</b>.</p>';
    var starts = shotStarts(ep);
    var h = '<div id="timelineBox">' + renderTimeline(ep) + "</div>";
    h += '<p class="hint">Durasi per shot maksimal ' + MAX_CLIP_SEC + " detik, sesuai panjang klip Google Flow/Veo yang umum. Deskripsi tokoh dan lokasi ditempel otomatis dari tab Tokoh &amp; Lokasi.</p>";
    ep.shots.forEach(function (sh, i) {
      var gaps = shotGaps(sh);
      h += '<article class="card inset shot phase-' + sh.phase + '" data-shot="' + esc(sh.id) + '">' +
        '<div class="shot-head"><div><span class="shot-title">Shot ' + (i + 1) + '</span> <span class="muted small" data-time="' + esc(sh.id) + '">' + fmtTime(starts[i]) + "–" + fmtTime(starts[i] + sh.duration) + " · " + sh.duration + " dtk</span><br>" +
        '<span class="badge neutral">' + PHASES[sh.phase].label + "</span> " +
        '<span data-flags="' + esc(sh.id) + '">' + shotFlags(sh, gaps) + "</span></div>" +
        '<button class="btn small primary" data-action="copy-shot" data-ep="' + esc(ep.id) + '" data-id="' + esc(sh.id) + '">Salin prompt</button></div>' +
        '<div class="grid two">' +
          field("shot", sh.id, "action", "Aksi", sh.action, { textarea: true }) +
          '<div>' + field("shot", sh.id, "camera", "Kamera", sh.camera) +
            field("shot", sh.id, "duration", "Durasi (detik, 1–" + MAX_CLIP_SEC + ")", sh.duration, { type: "number", min: 1, max: MAX_CLIP_SEC }) + "</div>" +
        "</div>" +
        selectField("shot", sh.id, "locationId", "Lokasi", optionList(state.locations, sh.locationId, "— tanpa lokasi —")) +
        '<div class="field"><label>Tokoh di shot ini</label>' + castChips("shot", sh.id, sh.castIds) + "</div>" +
        field("shot", sh.id, "text", "Teks layar / narasi shot ini (diperiksa kata terlarang)", sh.text) +
        '<div class="field"><label class="check"><input type="checkbox" data-scope="shot" data-id="' + esc(sh.id) + '" data-field="minor"' + (sh.minor ? " checked" : "") + '> Ada tokoh di bawah 18 tahun: tampilkan sebagai ilustrasi buku cerita dengan narasi saja</label></div>' +
        '<details><summary>Lihat prompt Google Flow</summary><div class="prompt-box" data-prompt="' + esc(sh.id) + '">' + esc(buildPrompt(ep, sh)) + "</div></details>" +
        "</article>";
    });
    return h;
  }

  function shotFlags(sh, gaps) {
    var h = "";
    if (sh.minor) h += '<span class="badge warn">Ilustrasi buku cerita</span> ';
    if (findBanned(sh.text).length) h += '<span class="badge bad">Kata terlarang</span> ';
    if (gaps.length) h += '<span class="badge warn" title="' + esc("Belum diisi: " + gaps.join(", ")) + '">Deskripsi kurang</span>';
    return h;
  }

  function refreshShotPreviews(ep) {
    var starts = shotStarts(ep);
    ep.shots.forEach(function (sh, i) {
      var p = main.querySelector('[data-prompt="' + cssEsc(sh.id) + '"]');
      if (p) p.textContent = buildPrompt(ep, sh);
      var t = main.querySelector('[data-time="' + cssEsc(sh.id) + '"]');
      if (t) t.textContent = fmtTime(starts[i]) + "–" + fmtTime(starts[i] + sh.duration) + " · " + sh.duration + " dtk";
      var f = main.querySelector('[data-flags="' + cssEsc(sh.id) + '"]');
      if (f) f.innerHTML = shotFlags(sh, shotGaps(sh));
    });
    var tl = document.getElementById("timelineBox");
    if (tl) tl.innerHTML = renderTimeline(ep);
  }
  function cssEsc(s) { return window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/"/g, '\\"'); }

  // ---------- Bible ----------
  function renderBible() {
    var h = '<div class="notice">Repo aplikasi ini publik, tetapi isi di sini <b>hanya tersimpan di browser ini</b>. Cadangkan lewat tab Data → Ekspor JSON, dan jangan unggah file cadangan ke repo.</div>';
    h += '<div class="card stack" style="margin-top:14px"><div class="row between"><h2>Tokoh</h2><button class="btn small primary" data-action="add-char">+ Tokoh</button></div>' +
      '<p class="hint">Deskripsi wajah dan baju ditempel apa adanya ke setiap prompt. Tulis spesifik dan tetap (warna rambut, bentuk wajah, warna dan potongan baju) agar Flow konsisten.</p><div class="grid two">';
    state.characters.forEach(function (c) {
      h += '<div class="card inset stack"><div class="row between"><h3><span class="dot" style="background:' + esc(c.color || "#888") + '"></span> ' + esc(c.name || "Tanpa nama") + '</h3><button class="btn small danger" data-action="del-char" data-id="' + esc(c.id) + '">Hapus</button></div>' +
        '<div class="grid two">' +
          field("char", c.id, "name", "Nama", c.name) +
          field("char", c.id, "role", "Peran", c.role, { placeholder: "Putri, antagonis, pelayan…" }) +
          field("char", c.id, "age", "Usia (angka)", c.age, { type: "number", min: 0, max: 120, hint: "Di bawah 18 → shot otomatis jadi ilustrasi buku cerita." }) +
          selectField("char", c.id, "variantId", "Varian parfum", optionList(state.variants, c.variantId, "— tidak ada —")) +
        "</div>" +
        field("char", c.id, "face", "Wajah (tetap)", c.face, { textarea: true, placeholder: "Contoh: oval face, warm olive skin, long straight black hair, brown almond eyes…" }) +
        field("char", c.id, "outfit", "Baju (tetap)", c.outfit, { textarea: true, placeholder: "Contoh: deep purple velvet gown with silver embroidery…" }) +
        field("char", c.id, "color", "Warna label", c.color || "#8e7cc3", { type: "color" }) +
        "</div>";
    });
    h += "</div></div>";

    h += '<div class="card stack"><div class="row between"><h2>Lokasi</h2><button class="btn small primary" data-action="add-loc">+ Lokasi</button></div><div class="grid two">';
    state.locations.forEach(function (l) {
      h += '<div class="card inset stack"><div class="row between"><h3>' + esc(l.name || "Tanpa nama") + '</h3><button class="btn small danger" data-action="del-loc" data-id="' + esc(l.id) + '">Hapus</button></div>' +
        field("loc", l.id, "name", "Nama lokasi", l.name) +
        field("loc", l.id, "desc", "Deskripsi tempat (tetap)", l.desc, { textarea: true, placeholder: "Arsitektur, warna dominan, cahaya, waktu (siang/malam), properti penting." }) +
        "</div>";
    });
    h += "</div></div>";

    h += '<div class="card stack"><div class="row between"><h2>Varian parfum ' + esc(state.settings.brand) + '</h2><button class="btn small primary" data-action="add-variant">+ Varian</button></div><div class="grid two">';
    state.variants.forEach(function (v) {
      h += '<div class="card inset stack"><div class="row between"><h3>' + esc(v.name || "Tanpa nama") + '</h3><button class="btn small danger" data-action="del-variant" data-id="' + esc(v.id) + '">Hapus</button></div>' +
        field("variant", v.id, "name", "Nama varian", v.name) +
        field("variant", v.id, "bottle", "Deskripsi botol (tetap)", v.bottle, { textarea: true, placeholder: "Bentuk, warna kaca, tutup, label. Dipakai di shot Momen Elixir." }) +
        "</div>";
    });
    h += "</div></div>";
    return h;
  }

  // ---------- Checker ----------
  function renderChecker() {
    var opts = '<option value="all"' + (ui.checkerEpId === "all" ? " selected" : "") + ">Ringkasan semua episode</option>" +
      state.episodes.map(function (e) { return '<option value="' + esc(e.id) + '"' + (e.id === ui.checkerEpId ? " selected" : "") + ">" + esc(e.title) + "</option>"; }).join("");
    var h = '<div class="card"><label for="checkerSel">Periksa</label><select id="checkerSel" data-action-change="checker-ep">' + opts + "</select></div>";

    var ep = getEp(ui.checkerEpId);
    if (!ep) {
      h += '<div class="card"><h2>Ringkasan</h2><div class="stack">';
      state.episodes.forEach(function (e) {
        var a = analyzeEpisode(e);
        var badges = (a.banned.length ? '<span class="badge bad">' + a.banned.length + " teks berkata terlarang</span> " : "") +
          (a.unflagged.length ? '<span class="badge bad">' + a.unflagged.length + " shot &lt;18 belum ilustrasi</span> " : "") +
          '<span class="badge ' + (a.auditDone === AUDIT_ITEMS.length ? "ok" : "warn") + '">Audit ' + a.auditDone + "/" + AUDIT_ITEMS.length + "</span> " +
          (!e.shots.length ? '<span class="badge neutral">Belum ada shot</span>' : a.ready ? '<span class="badge ok">Siap rilis</span>' : "");
        h += '<button class="ep-item" data-action="checker-open" data-id="' + esc(e.id) + '"><span>' + esc(e.title) + '</span><span class="row" style="justify-content:flex-end">' + badges + "</span></button>";
      });
      h += "</div></div>";
    } else {
      h += renderEpisodeCheck(ep);
    }
    h += renderBannedEditor();
    return h;
  }

  function renderEpisodeCheck(ep) {
    var a = analyzeEpisode(ep);
    var h = '<div class="card stack"><div class="row between"><h2>' + esc(ep.title) + "</h2>" +
      (a.ready ? '<span class="badge ok">✓ Siap rilis</span>' : '<span class="badge warn">Belum siap rilis</span>') + "</div>";

    // Timing
    if (!ep.shots.length) h += '<div class="issue warn">Belum ada shot. Susun shot dulu di tab Episode.</div>';
    else if (!a.timingOk) h += '<div class="issue bad">Durasi total ' + totalDuration(ep) + " detik dari " + ep.shots.length + " shot. Harus 60 detik, 8–12 shot.</div>";

    // Banned words
    h += "<h3>Kata terlarang (narasi, caption, teks layar)</h3>";
    if (!a.banned.length) h += '<div class="issue ok">Tidak ada kata terlarang di narasi, caption, dan teks layar.</div>';
    a.banned.forEach(function (f) {
      h += '<div class="issue bad"><b>' + esc(f.label) + '</b><div class="scan-text">' + highlight(f.text, f.hits) + "</div></div>";
    });
    if (a.bannedSoft.length) {
      h += '<details><summary>' + a.bannedSoft.length + " temuan di template/aksi (tidak tampil ke penonton, tapi bisa terbawa ke narasi)</summary>";
      a.bannedSoft.forEach(function (f) {
        h += '<div class="issue warn"><b>' + esc(f.label) + '</b><div class="scan-text">' + highlight(f.text, f.hits) + "</div></div>";
      });
      h += "</details>";
    }

    // Minors
    h += "<h3>Tokoh di bawah 18 tahun</h3>";
    if (a.noAge.length) h += '<div class="issue warn">Usia belum diisi untuk: ' + a.noAge.map(function (c) { return esc(c.name); }).join(", ") + ". Pemeriksaan usia tidak bisa otomatis sebelum diisi.</div>";
    if (!a.minorIssues.length) h += '<div class="issue ok">Tidak terdeteksi adegan tokoh di bawah 18 tahun.</div>';
    a.minorIssues.forEach(function (m) {
      var why = [];
      if (m.chars.length) why.push("tokoh: " + m.chars.map(function (c) { return c.name + " (" + c.age + ")"; }).join(", "));
      if (m.keywords.length) why.push("kata: " + m.keywords.join(", "));
      if (m.shot.minor) {
        h += '<div class="issue ok"><b>Shot ' + (m.index + 1) + "</b> sudah ditandai ilustrasi buku cerita + narasi." + (why.length ? ' <span class="small muted">(' + esc(why.join("; ")) + ")</span>" : "") + "</div>";
      } else {
        h += '<div class="issue bad"><b>Shot ' + (m.index + 1) + "</b> terdeteksi " + esc(why.join("; ")) + ". " +
          '<button class="btn small" data-action="flag-minor" data-ep="' + esc(ep.id) + '" data-id="' + esc(m.shot.id) + '">Jadikan ilustrasi buku cerita</button>' +
          '<p class="hint">Kalau ini salah deteksi (misal "anak" dalam arti lain), abaikan atau ubah kalimatnya.</p></div>';
      }
    });
    h += "</div>";

    // Audit
    var pct = Math.round(a.auditDone / AUDIT_ITEMS.length * 100);
    h += '<div class="card"><div class="row between"><h2>Checklist audit sebelum rilis</h2><span class="badge ' + (pct === 100 ? "ok" : "warn") + '">' + a.auditDone + "/" + AUDIT_ITEMS.length + '</span></div><div class="progress" aria-hidden="true"><span style="width:' + pct + '%"></span></div>';
    AUDIT_ITEMS.forEach(function (it) {
      h += '<div class="audit-item"><label class="check"><input type="checkbox" data-scope="audit" data-id="' + esc(ep.id) + '" data-field="' + it.id + '"' + (ep.audit[it.id] ? " checked" : "") + "> <b>" + esc(it.title) + '</b></label><p class="hint">' + esc(it.hint) + "</p></div>";
    });
    h += field("ep", ep.id, "auditNotes", "Catatan audit", ep.auditNotes, { textarea: true, placeholder: "Misal: foreshadowing kalung dibayar di Ep 3." });
    h += "</div>";
    return h;
  }

  function renderBannedEditor() {
    var words = state.settings.bannedWords;
    return '<div class="card stack"><h2>Daftar kata terlarang</h2>' +
      '<p class="hint">Pencocokan tidak peka huruf besar-kecil dan juga menangkap kata berimbuhan (misal "sembuh" menandai "menyembuhkan" dan "kesembuhan", "sehat" menandai "menyehatkan" dan "kesehatan"). Karena mencocokkan potongan kata, bisa ada salah tandai: baca konteksnya. Daftar ini bukan pengganti membaca PerBPOM 18/2024.</p>' +
      '<div class="chips">' + words.map(function (w, i) {
        return '<span class="word-chip">' + esc(w) + '<button aria-label="Hapus ' + esc(w) + '" data-action="del-word" data-index="' + i + '">×</button></span>';
      }).join("") + "</div>" +
      '<form class="row" data-form="add-word"><input type="text" id="newWord" placeholder="Tambah kata atau frasa" style="flex:1;min-width:180px" aria-label="Kata baru"><button class="btn primary" type="submit">Tambah</button><button class="btn" type="button" data-action="reset-words">Kembalikan bawaan</button></form></div>';
  }

  // ---------- Data ----------
  function renderData() {
    var size = 0; try { size = (localStorage.getItem(STORE_KEY) || "").length; } catch (e) {}
    var last = state.meta.lastExport ? new Date(state.meta.lastExport) : null;
    var stale = !last || (Date.now() - last.getTime()) > 7 * 864e5;
    var S = state.settings;
    var h = '<div class="card stack"><h2>Cadangan &amp; pindah perangkat</h2>' +
      '<p>Data hanya ada di browser ini (' + (size / 1024).toFixed(1) + " KB). Menghapus data browser, mode penyamaran, atau ganti HP akan menghilangkannya.</p>" +
      '<p class="' + (stale ? "notice" : "muted small") + '">Ekspor terakhir: ' + (last ? last.toLocaleString("id-ID") : "belum pernah") + (stale ? ". Sebaiknya ekspor sekarang." : "") + "</p>" +
      '<div class="row"><button class="btn primary" data-action="export">⬇ Ekspor JSON</button><button class="btn" data-action="import">⬆ Impor JSON</button></div>' +
      '<p class="hint">Impor akan <b>mengganti</b> semua data di perangkat ini. File cadangan berisi story bible: simpan di tempat pribadi, jangan di repo publik.</p></div>';

    h += '<div class="card stack"><h2>Pengaturan prompt</h2>' +
      '<div class="grid two">' +
        field("settings", "s", "brand", "Nama merek", S.brand) +
        selectField("settings", "s", "promptLang", "Bahasa label prompt", '<option value="en"' + (S.promptLang === "en" ? " selected" : "") + '>Inggris</option><option value="id"' + (S.promptLang === "id" ? " selected" : "") + ">Indonesia</option>") +
        field("settings", "s", "aspect", "Format video", S.aspect) +
      "</div>" +
      field("settings", "s", "style", "Gaya visual (semua shot)", S.style, { textarea: true }) +
      field("settings", "s", "storybookStyle", "Gaya ilustrasi buku cerita (shot tokoh < 18)", S.storybookStyle, { textarea: true }) +
      field("settings", "s", "negative", "Yang harus dihindari", S.negative, { textarea: true }) +
      "</div>";

    h += '<div class="card stack"><h2>Mulai ulang</h2><p class="muted">Kembalikan ke data contoh (4 putri × 3 episode). Semua isi di perangkat ini terhapus.</p><button class="btn danger" data-action="reset-all">Reset ke data contoh</button></div>';
    return h;
  }

  // ---------- Events ----------
  document.querySelector(".tabs").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-tab]");
    if (!b) return;
    ui.tab = b.dataset.tab;
    render();
    window.scrollTo(0, 0);
  });

  function scopeObj(scope, id) {
    if (scope === "ep" || scope === "audit") return getEp(id);
    if (scope === "char") return byId(state.characters, id);
    if (scope === "loc") return byId(state.locations, id);
    if (scope === "variant") return byId(state.variants, id);
    if (scope === "settings") return state.settings;
    if (scope === "shot") {
      for (var i = 0; i < state.episodes.length; i++) {
        var s = byId(state.episodes[i].shots, id);
        if (s) return s;
      }
    }
    return null;
  }
  function epOfShot(shotId) {
    for (var i = 0; i < state.episodes.length; i++) if (byId(state.episodes[i].shots, shotId)) return state.episodes[i];
    return null;
  }

  function onFieldChange(e) {
    var el = e.target;
    if (el.dataset.actionChange === "checker-ep") { ui.checkerEpId = el.value; render(); return; }
    var scope = el.dataset.scope;
    if (!scope) return;
    var obj = scopeObj(scope, el.dataset.id);
    if (!obj) return;

    if (el.dataset.multi) {
      var arr = obj[el.dataset.multi] = obj[el.dataset.multi] || [];
      var i = arr.indexOf(el.value);
      if (el.checked && i < 0) arr.push(el.value);
      if (!el.checked && i >= 0) arr.splice(i, 1);
    } else if (scope === "audit") {
      obj.audit[el.dataset.field] = el.checked;
    } else if (el.type === "checkbox") {
      obj[el.dataset.field] = el.checked;
    } else if (el.dataset.field === "duration") {
      if (e.type === "input" && el.value === "") return;
      obj.duration = clampInt(el.value, 1, MAX_CLIP_SEC, obj.duration);
      if (e.type === "change") el.value = obj.duration;
    } else if (el.dataset.field === "shotCount") {
      obj.shotCount = clampInt(el.value, MIN_SHOTS, MAX_SHOTS, 8);
    } else {
      obj[el.dataset.field] = el.value;
    }
    save();

    // Pembaruan tampilan tanpa merender ulang seluruh halaman (supaya fokus input tidak hilang).
    if (scope === "shot") refreshShotPreviews(epOfShot(obj.id));
    if (scope === "ep" && e.type === "change" && ["leadId", "shotCount", "title"].indexOf(el.dataset.field) >= 0) render();
    if (scope === "ep" && ui.tab === "episodes" && el.dataset.field === "leadId") refreshShotPreviews(obj);
    if (scope === "audit") render();
    if (scope === "settings" && el.dataset.field === "brand" && e.type === "change") render();
  }
  main.addEventListener("input", function (e) {
    if (e.target.matches("select, input[type=checkbox], input[type=color]")) return;
    onFieldChange(e);
  });
  main.addEventListener("change", function (e) {
    if (e.target.matches("select, input[type=checkbox], input[type=number], input[type=color]")) onFieldChange(e);
    else if (e.target.dataset.scope === "ep" && e.target.dataset.field === "title") render();
  });

  main.addEventListener("submit", function (e) {
    if (e.target.dataset.form === "add-word") {
      e.preventDefault();
      var inp = document.getElementById("newWord");
      var w = inp.value.trim().toLowerCase();
      if (!w) return;
      if (state.settings.bannedWords.indexOf(w) >= 0) { toast("Kata sudah ada"); return; }
      state.settings.bannedWords.push(w);
      save(); render();
      var n = document.getElementById("newWord"); if (n) n.focus();
    }
  });

  main.addEventListener("click", function (e) {
    var b = e.target.closest("[data-action]");
    if (!b) return;
    var act = b.dataset.action, id = b.dataset.id, ep;
    switch (act) {
      case "open-ep": ui.epId = id; render(); if (window.innerWidth < 900) document.querySelector(".split > section").scrollIntoView(); break;
      case "add-ep": {
        var lead = state.characters[0];
        var nep = {
          id: uid("ep"), title: "Episode baru", number: 0, leadId: lead ? lead.id : "", castIds: lead ? [lead.id] : [],
          locationId: state.locations[0] ? state.locations[0].id : "", hook: "", story: "", elixir: "", closing: "",
          narration: "", caption: "", shotCount: 8, shots: [], audit: {}, auditNotes: ""
        };
        state.episodes.push(nep); ui.epId = nep.id; save(); render(); break;
      }
      case "del-ep":
        if (!confirm("Hapus episode ini beserta semua shot-nya?")) return;
        state.episodes = state.episodes.filter(function (x) { return x.id !== id; });
        ui.epId = state.episodes[0] ? state.episodes[0].id : null; save(); render(); break;
      case "build-shots":
        ep = getEp(id);
        if (ep.shots.length && !confirm("Susun ulang akan mengganti " + ep.shots.length + " shot yang ada (termasuk editanmu). Lanjut?")) return;
        if (!ep.hook && !ep.story && !ep.elixir && !ep.closing && !confirm("Template masih kosong. Tetap susun shot kosong?")) return;
        ep.shots = buildShots(ep); save(); render();
        toast(ep.shots.length + " shot disusun · 60 detik");
        break;
      case "copy-shot":
        ep = getEp(b.dataset.ep);
        var sh = byId(ep.shots, id);
        copyText(buildPrompt(ep, sh), b); break;
      case "copy-all":
        ep = getEp(id);
        copyText(ep.shots.map(function (s, i) { return "=== SHOT " + (i + 1) + " (" + s.duration + "s) ===\n" + buildPrompt(ep, s); }).join("\n\n"), b); break;
      case "add-char":
        state.characters.push({ id: uid("char"), name: "Tokoh baru", role: "", age: "", variantId: "", color: "#b3a7c4", face: "", outfit: "", notes: "" });
        save(); render(); break;
      case "del-char":
        if (!confirm("Hapus tokoh ini? Tokoh juga dicabut dari semua episode dan shot.")) return;
        state.characters = state.characters.filter(function (x) { return x.id !== id; });
        state.episodes.forEach(function (x) {
          x.castIds = x.castIds.filter(function (c) { return c !== id; });
          if (x.leadId === id) x.leadId = "";
          x.shots.forEach(function (s) { s.castIds = s.castIds.filter(function (c) { return c !== id; }); });
        });
        save(); render(); break;
      case "add-loc":
        state.locations.push({ id: uid("loc"), name: "Lokasi baru", desc: "" }); save(); render(); break;
      case "del-loc":
        if (!confirm("Hapus lokasi ini?")) return;
        state.locations = state.locations.filter(function (x) { return x.id !== id; });
        state.episodes.forEach(function (x) {
          if (x.locationId === id) x.locationId = "";
          x.shots.forEach(function (s) { if (s.locationId === id) s.locationId = ""; });
        });
        save(); render(); break;
      case "add-variant":
        state.variants.push({ id: uid("var"), name: "Varian baru", bottle: "" }); save(); render(); break;
      case "del-variant":
        if (!confirm("Hapus varian ini?")) return;
        state.variants = state.variants.filter(function (x) { return x.id !== id; });
        state.characters.forEach(function (c) { if (c.variantId === id) c.variantId = ""; });
        save(); render(); break;
      case "checker-open": ui.checkerEpId = id; render(); window.scrollTo(0, 0); break;
      case "flag-minor":
        ep = getEp(b.dataset.ep);
        byId(ep.shots, id).minor = true; save(); render(); toast("Shot ditandai ilustrasi buku cerita"); break;
      case "del-word":
        state.settings.bannedWords.splice(parseInt(b.dataset.index, 10), 1); save(); render(); break;
      case "reset-words":
        if (!confirm("Kembalikan daftar kata terlarang ke bawaan?")) return;
        state.settings.bannedWords = window.ELIXIR_SAMPLE.settings.bannedWords.slice(); save(); render(); break;
      case "export": exportJSON(); break;
      case "import": document.getElementById("importFile").click(); break;
      case "reset-all":
        if (!confirm("Semua data di perangkat ini akan diganti data contoh. Sudah ekspor cadangan?")) return;
        state = normalize(clone(window.ELIXIR_SAMPLE));
        ui.epId = state.episodes[0].id; ui.checkerEpId = "all";
        save(); render(); toast("Data direset"); break;
    }
  });

  function exportJSON() {
    state.meta.lastExport = new Date().toISOString();
    save();
    var payload = Object.assign({ app: "elixir-studio", exportedAt: state.meta.lastExport }, state);
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    var d = new Date();
    var stamp = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    a.href = URL.createObjectURL(blob);
    a.download = "elixir-studio-" + stamp + ".json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast("File cadangan diunduh");
    if (ui.tab === "data") render();
  }

  document.getElementById("importFile").addEventListener("change", function (e) {
    var file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var data;
      try { data = JSON.parse(reader.result); } catch (err) { alert("File bukan JSON yang valid."); return; }
      var err2 = validate(data);
      if (err2) { alert("Impor dibatalkan: " + err2); return; }
      if (!confirm("Impor " + data.episodes.length + " episode dan " + data.characters.length + " tokoh? Data di perangkat ini akan diganti.")) return;
      delete data.app; delete data.exportedAt;
      state = normalize(data);
      ui.epId = state.episodes[0] ? state.episodes[0].id : null; ui.checkerEpId = "all";
      save(); render(); toast("Impor berhasil");
    };
    reader.onerror = function () { alert("Gagal membaca file."); };
    reader.readAsText(file);
  });

  window.addEventListener("storage", function (e) {
    if (e.key === STORE_KEY) toast("Data diubah di tab lain. Muat ulang halaman agar tidak saling menimpa.");
  });

  // Ekspor untuk pengujian.
  window.ElixirStudio = { buildShots: buildShots, findBanned: findBanned, phasePlan: phasePlan, detectMinorText: detectMinorText, state: function () { return state; } };

  render();
})();
