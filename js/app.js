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

  var CAMERAS_ID = {
    hook: ["Extreme close-up, kamera mendorong maju cepat", "Close-up pada benda kunci, fokus pindah ke wajah"],
    story: ["Wide shot pembuka, dolly pelan", "Medium shot setinggi mata", "Over-the-shoulder shot", "Close-up reaksi wajah", "Low angle medium shot, tracking pelan", "Two-shot, handheld halus"],
    elixir: ["Macro close-up botol parfum, semprotan kabut slow motion", "Close-up wajah saat mencium wangi, push-in pelan"],
    closing: ["Medium shot, kamera mundur pelan", "Wide shot, kamera naik, frame terakhir ditahan"]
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
    [d.characters, d.locations, d.variants].forEach(function (list) {
      list.forEach(function (o) {
        o.assets = Array.isArray(o.assets) ? o.assets.filter(function (a) { return a && a.id; }) : [];
        o.assets.forEach(function (a) { a.label = typeof a.label === "string" ? a.label : ""; a.primary = !!a.primary; });
      });
    });
    d.episodes.forEach(function (ep) {
      ep.castIds = ep.castIds || [];
      ep.shots = ep.shots || [];
      ep.audit = ep.audit || {};
      ["hook", "story", "elixir", "closing", "narration", "caption", "auditNotes"].forEach(function (k) { if (typeof ep[k] !== "string") ep[k] = ""; });
      ep.shotCount = clampInt(ep.shotCount, MIN_SHOTS, MAX_SHOTS, 8);
      ep.hookSec = clampInt(ep.hookSec, 6, 8, 6);
      ep.elixirSec = clampInt(ep.elixirSec, 3, 30, 14);
      ep.closingSec = clampInt(ep.closingSec, 2, 24, 8);
      if (ep.elixirPos !== "middle") ep.elixirPos = "after";
      ep.shots.forEach(function (sh) {
        sh.castIds = sh.castIds || [];
        ["action", "camera", "text", "phase", "locationId"].forEach(function (k) { if (typeof sh[k] !== "string") sh[k] = sh[k] == null ? "" : String(sh[k]); });
        sh.duration = clampInt(sh.duration, 1, MAX_CLIP_SEC, 6);
        sh.minor = !!sh.minor;
        sh.imageDone = !!sh.imageDone;
        sh.videoDone = !!sh.videoDone;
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
    if (d.assetFiles != null && typeof d.assetFiles !== "object") return "Bagian assetFiles rusak.";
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

  // Rencana waktu: hook selalu 6–8 detik di awal; Momen Elixir dan Penutup bisa diatur; Cerita utama = sisa.
  function phasePlan(ep) {
    var n = clampInt(ep.shotCount, MIN_SHOTS, MAX_SHOTS, 8);
    var hookSec = clampInt(ep.hookSec, 6, 8, 6);
    var elixirSec = clampInt(ep.elixirSec, 3, 30, 14);
    var closingSec = clampInt(ep.closingSec, 2, 24, 8);
    var storySec = TOTAL_SEC - hookSec - elixirSec - closingSec;
    var hook = n >= 11 ? 2 : 1;
    var elixir = Math.max(Math.ceil(elixirSec / MAX_CLIP_SEC), elixirSec >= 8 ? 2 : 1);
    var closing = Math.max(Math.ceil(closingSec / MAX_CLIP_SEC), n >= 10 && closingSec >= 8 ? 2 : 1);
    var story = n - hook - elixir - closing;
    var error = null;
    if (storySec < 4) error = "Sisa waktu untuk Cerita utama hanya " + storySec + " detik. Kurangi durasi Momen Elixir atau Penutup.";
    else if (story < 1) error = "Jumlah shot terlalu sedikit untuk pembagian ini. Tambah jumlah shot.";
    else if (storySec / story > MAX_CLIP_SEC) error = "Cerita utama " + storySec + " detik tidak muat di " + story + " shot (maks. " + MAX_CLIP_SEC + " detik/shot). Tambah jumlah shot.";
    else if (storySec < story * 2) error = "Cerita utama " + storySec + " detik terlalu pendek untuk " + story + " shot. Kurangi jumlah shot.";
    var plan = { hook: { count: hook, sec: hookSec }, story: { count: story, sec: storySec }, elixir: { count: elixir, sec: elixirSec }, closing: { count: closing, sec: closingSec } };
    return { plan: plan, error: error, n: n };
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

  function makePhaseShots(ep, phase, count, sec, sentences) {
    var secs = splitSeconds(sec, count);
    var cams = state.settings.promptLang === "id" ? CAMERAS_ID[phase] : CAMERAS[phase];
    var out = [];
    for (var j = 0; j < count; j++) {
      var action;
      if (!sentences.length) {
        action = "[Isi aksi untuk bagian " + PHASES[phase].label + "]";
      } else {
        var a = Math.floor(j * sentences.length / count);
        var b = Math.floor((j + 1) * sentences.length / count);
        action = b > a ? sentences.slice(a, b).join(" ") : "Lanjutan: " + sentences[Math.min(a, sentences.length - 1)];
      }
      var cast = ep.castIds.slice();
      var minor = cast.some(function (id) { return isMinorChar(byId(state.characters, id)); }) || detectMinorText(action).length > 0;
      out.push({
        id: uid("shot"), phase: phase, duration: secs[j], action: action,
        camera: cams[j % cams.length], castIds: cast, locationId: ep.locationId || "",
        text: "", minor: minor, imageDone: false, videoDone: false
      });
    }
    return out;
  }

  function buildShots(ep) {
    var r = phasePlan(ep);
    if (r.error) return { error: r.error };
    var P = r.plan;
    var hook = makePhaseShots(ep, "hook", P.hook.count, P.hook.sec, splitSentences(ep.hook));
    var elixir = makePhaseShots(ep, "elixir", P.elixir.count, P.elixir.sec, splitSentences(ep.elixir));
    var closing = makePhaseShots(ep, "closing", P.closing.count, P.closing.sec, splitSentences(ep.closing));
    var storySentences = splitSentences(ep.story);
    var shots;
    if (ep.elixirPos === "middle" && P.story.count >= 2) {
      // Momen Elixir disisipkan di tengah cerita: cerita dibagi dua bagian.
      var c1 = Math.ceil(P.story.count / 2), c2 = P.story.count - c1;
      var s1 = Math.round(P.story.sec * c1 / P.story.count), s2 = P.story.sec - s1;
      var cut = Math.ceil(storySentences.length / 2);
      shots = hook.concat(makePhaseShots(ep, "story", c1, s1, storySentences.slice(0, cut)), elixir,
        makePhaseShots(ep, "story", c2, s2, storySentences.slice(cut)), closing);
    } else {
      shots = hook.concat(makePhaseShots(ep, "story", P.story.count, P.story.sec, storySentences), elixir, closing);
    }
    return { shots: shots };
  }

  function shotStarts(ep) {
    var t = 0;
    return ep.shots.map(function (s) { var st = t; t += s.duration; return st; });
  }
  function totalDuration(ep) { return ep.shots.reduce(function (a, s) { return a + s.duration; }, 0); }

  // ---------- Aset gambar ----------
  var ASSET_LABELS = {
    char: ["Wajah depan", "Wajah samping", "Badan penuh", "Baju / kostum", "Ekspresi", "Sheet karakter"],
    loc: ["Wide / establishing", "Sudut lain", "Detail properti", "Siang", "Malam"],
    variant: ["Botol depan", "Botol samping", "Botol di tangan", "Kemasan"]
  };
  var FLOW_MAX_REFS = 3;

  function fmtBytes(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
  function ownerList(type) { return type === "char" ? state.characters : type === "loc" ? state.locations : state.variants; }
  function slug(t) {
    return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "aset";
  }
  function extOf(a) { return a.mime === "image/png" ? "png" : a.mime === "image/webp" ? "webp" : "jpg"; }
  function assetFileName(owner, a) {
    var idx = owner.assets.indexOf(a) + 1;
    return slug(owner.name) + "-" + slug(a.label || "gambar") + (idx > 1 ? "-" + idx : "") + "." + extOf(a);
  }
  function primaryAsset(owner) {
    if (!owner || !owner.assets || !owner.assets.length) return null;
    return owner.assets.filter(function (a) { return a.primary; })[0] || owner.assets[0];
  }
  function findAsset(id) {
    var types = ["char", "loc", "variant"];
    for (var t = 0; t < types.length; t++) {
      var list = ownerList(types[t]);
      for (var i = 0; i < list.length; i++) {
        var a = byId(list[i].assets || [], id);
        if (a) return { type: types[t], owner: list[i], asset: a };
      }
    }
    return null;
  }
  function allAssetIds() {
    var ids = [];
    ["char", "loc", "variant"].forEach(function (t) { ownerList(t).forEach(function (o) { (o.assets || []).forEach(function (a) { ids.push(a.id); }); }); });
    return ids;
  }
  function shotUsesProduct(sh) {
    var b = (state.settings.brand || "").toLowerCase();
    return sh.phase === "elixir" || (b && (sh.action || "").toLowerCase().indexOf(b) >= 0);
  }
  // Aset utama yang dipakai sebuah shot, berurutan: tokoh, botol, lokasi.
  function shotRefs(ep, sh) {
    var refs = [], missing = [];
    sh.castIds.forEach(function (cid) {
      var c = byId(state.characters, cid); if (!c) return;
      var a = primaryAsset(c);
      if (a) refs.push({ owner: c, asset: a, what: c.name }); else missing.push(c.name);
    });
    if (shotUsesProduct(sh)) {
      var lead = byId(state.characters, ep.leadId);
      var v = lead && byId(state.variants, lead.variantId);
      if (v) { var va = primaryAsset(v); if (va) refs.push({ owner: v, asset: va, what: "botol " + v.name }); else missing.push("botol " + v.name); }
    }
    var loc = byId(state.locations, sh.locationId);
    if (loc) { var la = primaryAsset(loc); if (la) refs.push({ owner: loc, asset: la, what: loc.name }); else missing.push(loc.name); }
    return { refs: refs, missing: missing };
  }

  // mode "video" = prompt Google Flow, mode "image" = prompt gambar scene (untuk GPT).
  function buildPrompt(ep, sh, mode) {
    var img = mode === "image";
    var S = state.settings;
    var id = S.promptLang === "id";
    var L = id
      ? { style: "GAYA", format: "FORMAT", loc: "LOKASI", chars: "TOKOH", face: "wajah", outfit: "pakaian", product: "PRODUK", action: "AKSI", camera: "KAMERA", audio: "AUDIO", avoid: "HINDARI", sec: "detik, satu shot tanpa potongan", still: "gambar diam, satu frame sinematik", keyMoment: "TEMPO: aksi utama selesai dalam", keyMomentEnd: "detik pertama.", ref: "REFERENSI", refText: "pakai gambar scene shot ini sebagai frame awal; pertahankan wajah, baju, lokasi dan botol persis sama.", framing: "KOMPOSISI", missing: "[belum diisi]", minorChar: "digambar sebagai ilustrasi buku cerita", audioMinor: "hanya narasi voice-over; tokoh tidak berbicara.", bottle: "botol parfum", years: "tahun" }
      : { style: "STYLE", format: "FORMAT", loc: "LOCATION", chars: "CHARACTERS", face: "face", outfit: "outfit", product: "PRODUCT", action: "ACTION", camera: "CAMERA", audio: "AUDIO", avoid: "AVOID", sec: "seconds, one continuous shot", still: "still image, one cinematic frame", keyMoment: "PACING: main action completes within the first", keyMomentEnd: "seconds.", ref: "REFERENCE", refText: "use this shot's scene image as the starting frame; keep face, outfit, location and bottle exactly the same.", framing: "FRAMING", missing: "[not filled in]", minorChar: "depicted as a storybook illustration", audioMinor: "voice-over narration only; characters do not speak.", bottle: "perfume bottle", years: "years old" };
    var lines = [];
    if (img) {
      var R = shotRefs(ep, sh).refs;
      if (R.length) {
        lines.push((id ? "GAMBAR REFERENSI (dilampirkan berurutan): " : "REFERENCE IMAGES (attached in order): ") +
          R.map(function (r, i) { return (id ? "gambar " : "image ") + (i + 1) + " = " + r.what; }).join("; ") + ".");
        lines.push(id ? "Samakan wajah, rambut, baju, botol dan tempat persis seperti gambar referensi. Deskripsi teks di bawah hanya pelengkap." : "Match face, hair, outfit, bottle and place exactly as in the reference images. The text below only supplements them.");
      }
    }
    lines.push(L.style + ": " + (sh.minor ? S.storybookStyle : S.style));
    lines.push(L.format + ": " + S.aspect + ", " + (img ? L.still : MAX_CLIP_SEC + " " + L.sec) + ".");
    if (!img && sh.duration < MAX_CLIP_SEC) lines.push(L.keyMoment + " " + sh.duration + " " + L.keyMomentEnd);
    if (!img) lines.push(L.ref + ": " + L.refText);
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
    lines.push((img ? L.framing : L.camera) + ": " + (sh.camera || L.missing));
    if (sh.minor && !img) lines.push(L.audio + ": " + L.audioMinor);
    if (S.negative) lines.push(L.avoid + ": " + S.negative);
    return lines.join("\n");
  }

  // Naskah voice-over untuk text-to-speech Clipchamp, dengan penanda waktu.
  function buildVoScript(ep) {
    var starts = shotStarts(ep);
    var out = [ep.title, ""];
    if (ep.narration.trim()) out.push("NARASI UTAMA:", ep.narration.trim(), "");
    var lines = ep.shots.map(function (sh, i) {
      return sh.text.trim() ? "[" + fmtTime(starts[i]) + "–" + fmtTime(starts[i] + sh.duration) + "] Shot " + (i + 1) + ": " + sh.text.trim() : null;
    }).filter(Boolean);
    if (lines.length) out.push("PER SHOT:", lines.join("\n"));
    if (!ep.narration.trim() && !lines.length) out.push("(Belum ada narasi. Isi kolom Narasi atau Teks VO per shot.)");
    return out.join("\n");
  }

  // Ringkasan episode untuk ditempel ke GPT saat brainstorm atau membuat gambar scene.
  function buildGptBrief(ep) {
    var S = state.settings;
    var lead = byId(state.characters, ep.leadId);
    var v = lead && byId(state.variants, lead.variantId);
    var castIds = {};
    var allCast = ep.castIds.slice();
    ep.shots.forEach(function (s) { allCast = allCast.concat(s.castIds); });
    allCast.forEach(function (id) { castIds[id] = 1; });
    var locIds = {}; locIds[ep.locationId] = 1; ep.shots.forEach(function (s) { locIds[s.locationId] = 1; });
    var o = [];
    o.push("BRIEF EPISODE: " + ep.title);
    o.push("Format: drama AI pendek 60 detik, " + S.aspect + ", iklan parfum " + S.brand + (v ? " varian " + v.name : "") + ".");
    o.push("Aturan: jangan pakai kata atau klaim berikut di narasi/caption: " + S.bannedWords.join(", ") + ". Parfum tidak boleh diklaim mengobati atau memperbaiki fungsi tubuh. Tokoh di bawah 18 tahun hanya sebagai ilustrasi buku cerita dengan narasi.");
    o.push("", "TOKOH (deskripsi tetap, jangan diubah):");
    Object.keys(castIds).forEach(function (id) {
      var c = byId(state.characters, id); if (!c) return;
      o.push("- " + c.name + (c.role ? " (" + c.role + ")" : "") + (ageNum(c) !== null ? ", " + c.age + " tahun" : "") + ". Wajah: " + (c.face || "-") + ". Baju: " + (c.outfit || "-") + ".");
    });
    var assetLines = [];
    Object.keys(castIds).forEach(function (id) { var c = byId(state.characters, id); if (c && c.assets.length) assetLines.push("- " + c.name + ": " + c.assets.map(function (a) { return assetFileName(c, a); }).join(", ")); });
    if (v && v.assets.length) assetLines.push("- Botol " + v.name + ": " + v.assets.map(function (a) { return assetFileName(v, a); }).join(", "));
    Object.keys(locIds).forEach(function (id) { var l = byId(state.locations, id); if (l && l.assets.length) assetLines.push("- " + l.name + ": " + l.assets.map(function (a) { return assetFileName(l, a); }).join(", ")); });
    if (assetLines.length) o.push("", "GAMBAR REFERENSI (saya lampirkan; jadikan acuan utama tampilan):", assetLines.join("\n"));
    o.push("", "LOKASI:");
    Object.keys(locIds).forEach(function (id) { var l = byId(state.locations, id); if (l) o.push("- " + l.name + ": " + (l.desc || "-")); });
    if (v) o.push("", "PRODUK: " + S.brand + " " + v.name + ". Botol: " + (v.bottle || "-"));
    o.push("", "TEMPLATE:", "Hook: " + ep.hook, "Cerita utama: " + ep.story, "Momen Elixir: " + ep.elixir, "Penutup: " + ep.closing, "Narasi: " + ep.narration);
    if (ep.shots.length) {
      var starts = shotStarts(ep);
      o.push("", "SHOT LIST:");
      ep.shots.forEach(function (sh, i) {
        o.push((i + 1) + ". [" + fmtTime(starts[i]) + "–" + fmtTime(starts[i] + sh.duration) + ", " + PHASES[sh.phase].label + "] " + sh.action + " | Kamera: " + sh.camera + (sh.minor ? " | ILUSTRASI BUKU CERITA" : ""));
      });
    }
    return o.join("\n");
  }

  // Membaca naskah GPT per scene menjadi shot. Toleran terhadap markdown (**, #) dan variasi judul.
  function parseGptScript(text, ep) {
    var HEAD = /^\s*[#*_>\-\s]*(scene|adegan|shot|babak)\s*(\d+)\s*[*_]*\s*[:.)\-–—]?\s*[*_]*\s*(.*)$/i;
    var KEY = /^\s*[*_\-\s]*(narasi|vo|voice[- ]?over|kamera|camera|durasi|duration|lokasi|location|caption|teks layar|dialog)\s*[*_]*\s*[:：]\s*(.*)$/i;
    var blocks = [], cur = null;
    (text || "").split(/\r?\n/).forEach(function (line) {
      var h = line.match(HEAD);
      if (h) { cur = { title: h[3].replace(/[*_]+/g, "").trim(), body: [], vo: [], camera: "", duration: null, location: "" }; blocks.push(cur); return; }
      if (!cur) return;
      var k = line.match(KEY);
      if (k) {
        var key = k[1].toLowerCase(), val = k[2].replace(/[*_]+/g, "").trim();
        if (/narasi|vo|voice|caption|teks|dialog/.test(key)) cur.vo.push(val);
        else if (/kamera|camera/.test(key)) cur.camera = val;
        else if (/durasi|duration/.test(key)) { var d = parseInt(val, 10); if (!isNaN(d)) cur.duration = d; }
        else cur.location = val;
        return;
      }
      var t = line.replace(/^[\s*_#>\-]+/, "").replace(/[*_]+/g, "").trim();
      if (t) cur.body.push(t);
    });
    if (!blocks.length) return { error: "Tidak ada judul scene yang dikenali. Pastikan tiap scene diawali \"Scene 1\", \"Adegan 1\" atau \"Shot 1\"." };

    var brand = (state.settings.brand || "").toLowerCase().split(" ")[0];
    var n = blocks.length;
    var shots = blocks.map(function (b, i) {
      var action = [b.title].concat(b.body).filter(Boolean).join(" ");
      var low = action.toLowerCase();
      var phase = i === 0 ? "hook" : i === n - 1 ? "closing" : (/parfum|perfume|semprot|elixir/.test(low) || (brand && low.indexOf(brand) >= 0)) ? "elixir" : "story";
      var loc = b.location && state.locations.filter(function (l) { return l.name && (l.name.toLowerCase().indexOf(b.location.toLowerCase()) >= 0 || b.location.toLowerCase().indexOf(l.name.toLowerCase()) >= 0); })[0];
      var cast = state.characters.filter(function (c) { return c.name && low.indexOf(c.name.toLowerCase()) >= 0; }).map(function (c) { return c.id; });
      if (!cast.length) cast = ep.castIds.slice();
      var minor = cast.some(function (cid) { return isMinorChar(byId(state.characters, cid)); }) || detectMinorText(action).length > 0;
      return {
        id: uid("shot"), phase: phase, duration: b.duration, action: action || "[kosong]",
        camera: b.camera || (state.settings.promptLang === "id" ? CAMERAS_ID : CAMERAS)[phase][0],
        castIds: cast, locationId: loc ? loc.id : (ep.locationId || ""), text: b.vo.join(" "),
        minor: minor, imageDone: false, videoDone: false
      };
    });
    // Detik yang belum ditulis dibagi dari sisa 60 detik; hook memakai pengaturan episode.
    if (shots[0].duration == null) shots[0].duration = ep.hookSec;
    var fixed = shots.filter(function (s) { return s.duration != null; });
    var used = fixed.reduce(function (a, s) { return a + s.duration; }, 0);
    var free = shots.filter(function (s) { return s.duration == null; });
    if (free.length) {
      var parts = splitSeconds(Math.max(free.length, TOTAL_SEC - used), free.length);
      free.forEach(function (s, i) { s.duration = parts[i]; });
    }
    shots.forEach(function (s) { s.duration = clampInt(s.duration, 1, MAX_CLIP_SEC, MAX_CLIP_SEC); });
    return { shots: shots };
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
    window.ElixirAssets.hydrate(main);
    if (ui.tab === "data") fillStorageEstimate();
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
      "</div>" + renderTimingCard(ep);

      h += '<div class="card stack"><h3>Template cerita</h3><p class="hint">Tulis per kalimat. Kalimat dibagi rata ke shot di bagian masing-masing.</p>' +
        '<div class="grid two">' +
          field("ep", ep.id, "hook", "1. Hook (" + ep.hookSec + " detik pertama)", ep.hook, { textarea: true, placeholder: "Gambar pembuka yang membuat penonton berhenti menggulir." }) +
          field("ep", ep.id, "story", "2. Cerita utama", ep.story, { textarea: true, rows: 5, placeholder: "Konflik, jangkar emosi, motif antagonis." }) +
          field("ep", ep.id, "elixir", "3. Momen Elixir (" + ep.elixirSec + " detik)", ep.elixir, { textarea: true, placeholder: "Kapan dan bagaimana parfum muncul." }) +
          field("ep", ep.id, "closing", "4. Penutup", ep.closing, { textarea: true, placeholder: "Payoff dan cliffhanger ke episode berikutnya." }) +
          field("ep", ep.id, "narration", "Narasi / voice-over", ep.narration, { textarea: true, hint: "Diperiksa kata terlarang." }) +
          field("ep", ep.id, "caption", "Caption unggahan", ep.caption, { textarea: true, hint: "Diperiksa kata terlarang." }) +
        "</div>" +
        '<div class="row"><button class="btn primary" data-action="build-shots" data-id="' + esc(ep.id) + '">✦ Susun ' + ep.shotCount + " shot</button>" +
        (ep.shots.length ? '<button class="btn" data-action="copy-all" data-mode="image" data-id="' + esc(ep.id) + '">Salin semua prompt gambar</button><button class="btn" data-action="copy-all" data-mode="video" data-id="' + esc(ep.id) + '">Salin semua prompt Flow</button><button class="btn" data-action="copy-vo" data-id="' + esc(ep.id) + '">Salin naskah VO (Clipchamp)</button>' : "") +
        '<button class="btn" data-action="copy-brief" data-id="' + esc(ep.id) + '">Salin brief untuk GPT</button>' +
        '<button class="btn" data-action="toggle-paste" data-id="' + esc(ep.id) + '">Tempel naskah GPT</button>' +
        "</div>" +
        '<div id="pasteBox" class="card inset stack" hidden><label for="gptScript">Naskah per scene dari GPT</label>' +
        '<textarea id="gptScript" rows="8" placeholder="Scene 1: ...&#10;Narasi: ...&#10;&#10;Scene 2: ..."></textarea>' +
        '<p class="hint">Dikenali: judul blok "Scene / Adegan / Shot / Babak + nomor". Baris "Narasi:/VO:" masuk teks VO, "Kamera:/Camera:" ke kamera, "Durasi:" ke detik, "Lokasi:" dicocokkan ke nama lokasi. Scene pertama jadi Hook, terakhir jadi Penutup, scene yang menyebut parfum/' + esc(state.settings.brand) + " jadi Momen Elixir.</p>" +
        '<div class="row"><button class="btn primary" data-action="parse-gpt" data-id="' + esc(ep.id) + '">Pratinjau &amp; pakai</button></div><div id="parseResult"></div>' +
        "</div></div>";

      h += '<div class="card" id="shotsArea">' + renderShots(ep) + "</div>";
    }
    return h + "</section></div>";
  }

  function renderTimingCard(ep) {
    var r = phasePlan(ep), P = r.plan;
    var hookOpts = [6, 7, 8].map(function (x) { return '<option value="' + x + '"' + (ep.hookSec === x ? " selected" : "") + ">" + x + " detik</option>"; }).join("");
    var posOpts = '<option value="after"' + (ep.elixirPos === "after" ? " selected" : "") + '>Setelah cerita utama</option><option value="middle"' + (ep.elixirPos === "middle" ? " selected" : "") + ">Di tengah cerita utama</option>";
    var summary = r.error
      ? '<div class="issue bad">' + esc(r.error) + "</div>"
      : '<p class="hint">Rencana: Hook ' + P.hook.sec + " dtk (" + P.hook.count + " shot) · Cerita " + P.story.sec + " dtk (" + P.story.count + " shot) · Elixir " + P.elixir.sec + " dtk (" + P.elixir.count + " shot) · Penutup " + P.closing.sec + " dtk (" + P.closing.count + " shot)</p>";
    return '<div class="card stack"><h3>Pembagian waktu 60 detik</h3><div class="grid two">' +
      selectField("ep", ep.id, "hookSec", "Hook (selalu di awal)", hookOpts) +
      selectField("ep", ep.id, "elixirPos", "Posisi Momen Elixir", posOpts) +
      field("ep", ep.id, "elixirSec", "Durasi Momen Elixir (detik)", ep.elixirSec, { type: "number", min: 3, max: 30 }) +
      field("ep", ep.id, "closingSec", "Durasi Penutup (detik)", ep.closingSec, { type: "number", min: 2, max: 24 }) +
      '</div><div id="timingSummary">' + summary + '</div><p class="hint">Cerita utama otomatis mengisi sisa waktu.</p></div>';
  }

  function renderTimeline(ep) {
    var total = totalDuration(ep) || 1;
    var bar = ep.shots.map(function (s, i) {
      return '<span class="' + PHASES[s.phase].cls + '" style="width:' + (s.duration / total * 100) + '%" title="Shot ' + (i + 1) + '"></span>';
    }).join("");
    var tot = totalDuration(ep);
    var status = tot === TOTAL_SEC ? '<span class="badge ok">Total ' + tot + " detik</span>" : '<span class="badge bad">Total ' + tot + " detik (harus 60)</span>";
    var imgN = ep.shots.filter(function (s) { return s.imageDone; }).length, vidN = ep.shots.filter(function (s) { return s.videoDone; }).length;
    status = '<span class="row"><span class="badge neutral">Gambar ' + imgN + "/" + ep.shots.length + '</span><span class="badge neutral">Video ' + vidN + "/" + ep.shots.length + "</span>" + status + "</span>";
    return '<div class="row between"><h3>Shot list</h3>' + status + '</div><div class="timeline" aria-hidden="true">' + bar + '</div><div class="legend">' +
      Object.keys(PHASES).map(function (k) { return '<span><i class="' + PHASES[k].cls + '"></i>' + PHASES[k].label + "</span>"; }).join("") + "</div>";
  }

  function renderShots(ep) {
    if (!ep.shots.length) return '<p class="empty">Isi template lalu tekan <b>Susun shot</b>.</p>';
    var starts = shotStarts(ep);
    var h = '<div id="timelineBox">' + renderTimeline(ep) + "</div>";
    h += '<p class="hint">Alur: salin prompt gambar → buat gambar scene di GPT → di Flow pakai gambar itu + prompt Flow → VO di Clipchamp. Klip Flow selalu ' + MAX_CLIP_SEC + " detik; angka per shot = bagian yang dipakai saat edit agar total pas 60 detik. Deskripsi tokoh dan lokasi ditempel otomatis dari tab Tokoh &amp; Lokasi.</p>";
    ep.shots.forEach(function (sh, i) {
      var gaps = shotGaps(sh);
      h += '<article class="card inset shot phase-' + sh.phase + '" data-shot="' + esc(sh.id) + '">' +
        '<div class="shot-head"><div><span class="shot-title">Shot ' + (i + 1) + '</span> <span class="muted small" data-time="' + esc(sh.id) + '">' + fmtTime(starts[i]) + "–" + fmtTime(starts[i] + sh.duration) + " · pakai " + sh.duration + " dari " + MAX_CLIP_SEC + " dtk</span><br>" +
        '<span class="badge neutral">' + PHASES[sh.phase].label + "</span> " +
        '<span data-flags="' + esc(sh.id) + '">' + shotFlags(sh, gaps) + "</span></div>" +
        '<div class="row"><button class="btn small" data-action="copy-shot" data-mode="image" data-ep="' + esc(ep.id) + '" data-id="' + esc(sh.id) + '">Salin prompt gambar</button><button class="btn small primary" data-action="copy-shot" data-mode="video" data-ep="' + esc(ep.id) + '" data-id="' + esc(sh.id) + '">Salin prompt Flow</button></div></div>' +
        '<div class="grid two">' +
          field("shot", sh.id, "action", "Aksi", sh.action, { textarea: true }) +
          '<div>' + field("shot", sh.id, "camera", "Kamera", sh.camera) +
            field("shot", sh.id, "duration", "Detik yang dipakai saat edit (1–" + MAX_CLIP_SEC + ")", sh.duration, { type: "number", min: 1, max: MAX_CLIP_SEC }) + "</div>" +
        "</div>" +
        selectField("shot", sh.id, "locationId", "Lokasi", optionList(state.locations, sh.locationId, "— tanpa lokasi —")) +
        '<div class="field"><label>Tokoh di shot ini</label>' + castChips("shot", sh.id, sh.castIds) + "</div>" +
        '<div data-refs="' + esc(sh.id) + '">' + renderShotRefs(ep, sh) + "</div>" +
        field("shot", sh.id, "text", "Teks VO / teks layar shot ini (masuk naskah Clipchamp, diperiksa kata terlarang)", sh.text) +
        '<div class="field"><label class="check"><input type="checkbox" data-scope="shot" data-id="' + esc(sh.id) + '" data-field="minor"' + (sh.minor ? " checked" : "") + '> Ada tokoh di bawah 18 tahun: tampilkan sebagai ilustrasi buku cerita dengan narasi saja</label></div>' +
        '<div class="chips"><label class="chip-check"><input type="checkbox" data-scope="shot" data-id="' + esc(sh.id) + '" data-field="imageDone"' + (sh.imageDone ? " checked" : "") + '> Gambar scene jadi</label><label class="chip-check"><input type="checkbox" data-scope="shot" data-id="' + esc(sh.id) + '" data-field="videoDone"' + (sh.videoDone ? " checked" : "") + '> Video Flow jadi</label></div>' +
        '<details><summary>Lihat prompt gambar scene (GPT)</summary><div class="prompt-box" data-prompt-image="' + esc(sh.id) + '">' + esc(buildPrompt(ep, sh, "image")) + "</div></details>" +
        '<details><summary>Lihat prompt Google Flow</summary><div class="prompt-box" data-prompt="' + esc(sh.id) + '">' + esc(buildPrompt(ep, sh, "video")) + "</div></details>" +
        "</article>";
    });
    return h;
  }

  function renderShotRefs(ep, sh) {
    var r = shotRefs(ep, sh);
    var h = '<div class="field"><label>Gambar referensi shot ini</label>';
    if (r.refs.length) {
      h += '<div class="ref-strip">' + r.refs.map(function (x, i) {
        return '<figure class="ref"><img data-asset-thumb="' + esc(x.asset.id) + '" alt="' + esc(x.what) + '"><figcaption>' + (i + 1) + ". " + esc(x.what) + "</figcaption></figure>";
      }).join("") + "</div>" +
        '<div class="row"><button class="btn small" data-action="shot-zip" data-ep="' + esc(ep.id) + '" data-id="' + esc(sh.id) + '">⬇ Unduh gambar referensi (zip)</button></div>' +
        '<p class="hint">GPT: lampirkan sesuai urutan nomor, lalu tempel prompt gambar. Flow: gambar scene hasil GPT jadi frame awal' +
        (r.refs.length > FLOW_MAX_REFS ? '; kalau memakai Ingredients, Flow hanya menerima ' + FLOW_MAX_REFS + " gambar, jadi pilih " + FLOW_MAX_REFS + " yang terpenting." : ".") + "</p>";
    }
    if (r.missing.length) h += '<p class="hint">Belum ada gambar untuk: ' + esc(r.missing.join(", ")) + ". Unggah di tab Tokoh &amp; Lokasi.</p>";
    if (!r.refs.length && !r.missing.length) h += '<p class="hint">Tidak ada tokoh, lokasi atau botol di shot ini.</p>';
    return h + "</div>";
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
      if (p) p.textContent = buildPrompt(ep, sh, "video");
      var pi = main.querySelector('[data-prompt-image="' + cssEsc(sh.id) + '"]');
      if (pi) pi.textContent = buildPrompt(ep, sh, "image");
      var t = main.querySelector('[data-time="' + cssEsc(sh.id) + '"]');
      if (t) t.textContent = fmtTime(starts[i]) + "–" + fmtTime(starts[i] + sh.duration) + " · pakai " + sh.duration + " dari " + MAX_CLIP_SEC + " dtk";
      var rf = main.querySelector('[data-refs="' + cssEsc(sh.id) + '"]');
      if (rf) { rf.innerHTML = renderShotRefs(ep, sh); window.ElixirAssets.hydrate(rf); }
      var f = main.querySelector('[data-flags="' + cssEsc(sh.id) + '"]');
      if (f) f.innerHTML = shotFlags(sh, shotGaps(sh));
    });
    var tl = document.getElementById("timelineBox");
    if (tl) tl.innerHTML = renderTimeline(ep);
  }
  function cssEsc(s) { return window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/"/g, '\\"'); }

  // ---------- Bible ----------
  function renderAssetBlock(type, owner) {
    var listId = "labels-" + type;
    var h = '<div class="field"><label>Gambar aset</label>';
    if (owner.assets.length) {
      h += '<div class="asset-grid">' + owner.assets.map(function (a) {
        var isMain = primaryAsset(owner) === a;
        return '<div class="asset-tile' + (isMain ? " main" : "") + '">' +
          '<button class="asset-img" data-action="asset-view" data-id="' + esc(a.id) + '" aria-label="Perbesar ' + esc(a.label || a.name) + '"><img data-asset-thumb="' + esc(a.id) + '" alt=""></button>' +
          '<input type="text" list="' + listId + '" data-scope="asset" data-id="' + esc(a.id) + '" data-field="label" value="' + esc(a.label) + '" placeholder="Label" aria-label="Label gambar">' +
          '<div class="asset-meta">' + a.w + "×" + a.h + " · " + fmtBytes(a.size) + "</div>" +
          '<div class="asset-actions">' +
            '<button class="btn small' + (isMain ? " primary" : "") + '" data-action="asset-primary" data-id="' + esc(a.id) + '" title="Gambar utama dipakai di setiap shot">' + (isMain ? "★ Utama" : "☆ Jadikan utama") + "</button>" +
            '<button class="btn small" data-action="asset-copy" data-id="' + esc(a.id) + '" title="Salin gambar untuk ditempel ke GPT">Salin</button>' +
            '<button class="btn small" data-action="asset-dl" data-id="' + esc(a.id) + '">Unduh</button>' +
            '<button class="btn small danger" data-action="asset-del" data-id="' + esc(a.id) + '" aria-label="Hapus gambar">✕</button>' +
          "</div></div>";
      }).join("") + "</div>";
    } else {
      h += '<p class="hint">Belum ada gambar.</p>';
    }
    h += '<label class="btn small upload-btn">＋ Unggah gambar<input type="file" accept="image/jpeg,image/png,image/webp" multiple data-upload-type="' + type + '" data-upload-owner="' + esc(owner.id) + '"></label>';
    return h + "</div>";
  }

  function renderBible() {
    var h = '<div class="notice">Repo aplikasi ini publik, tetapi isi dan gambar di sini <b>hanya tersimpan di browser ini</b>. Cadangkan lewat tab Data → Ekspor JSON (gambar ikut), dan jangan unggah file cadangan ke repo.</div>';
    h += Object.keys(ASSET_LABELS).map(function (t) {
      return '<datalist id="labels-' + t + '">' + ASSET_LABELS[t].map(function (l) { return '<option value="' + esc(l) + '">'; }).join("") + "</datalist>";
    }).join("");
    h += '<div class="card stack" style="margin-top:14px"><h3>Tips gambar aset agar konsisten</h3><ul class="small muted tight">' +
      "<li>Satu tokoh, latar polos, cahaya rata, wajah menghadap kamera untuk <b>Wajah depan</b>.</li>" +
      "<li>Tandai satu gambar <b>★ Utama</b> per tokoh, lokasi dan botol: gambar itulah yang otomatis muncul di setiap shot.</li>" +
      "<li>Pakai gambar yang sama terus. Mengganti gambar utama di tengah serial = wajah bisa berubah.</li>" +
      "<li>Flow (Ingredients) menerima maksimal 3 gambar per klip; GPT bisa menerima lebih banyak.</li></ul></div>";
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
        renderAssetBlock("char", c) +
        "</div>";
    });
    h += "</div></div>";

    h += '<div class="card stack"><div class="row between"><h2>Lokasi</h2><button class="btn small primary" data-action="add-loc">+ Lokasi</button></div><div class="grid two">';
    state.locations.forEach(function (l) {
      h += '<div class="card inset stack"><div class="row between"><h3>' + esc(l.name || "Tanpa nama") + '</h3><button class="btn small danger" data-action="del-loc" data-id="' + esc(l.id) + '">Hapus</button></div>' +
        field("loc", l.id, "name", "Nama lokasi", l.name) +
        field("loc", l.id, "desc", "Deskripsi tempat (tetap)", l.desc, { textarea: true, placeholder: "Arsitektur, warna dominan, cahaya, waktu (siang/malam), properti penting." }) +
        renderAssetBlock("loc", l) +
        "</div>";
    });
    h += "</div></div>";

    h += '<div class="card stack"><div class="row between"><h2>Varian parfum ' + esc(state.settings.brand) + '</h2><button class="btn small primary" data-action="add-variant">+ Varian</button></div><div class="grid two">';
    state.variants.forEach(function (v) {
      h += '<div class="card inset stack"><div class="row between"><h3>' + esc(v.name || "Tanpa nama") + '</h3><button class="btn small danger" data-action="del-variant" data-id="' + esc(v.id) + '">Hapus</button></div>' +
        field("variant", v.id, "name", "Nama varian", v.name) +
        field("variant", v.id, "bottle", "Deskripsi botol (tetap)", v.bottle, { textarea: true, placeholder: "Bentuk, warna kaca, tutup, label. Dipakai di shot Momen Elixir." }) +
        renderAssetBlock("variant", v) +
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
  function estimateAssetBytes() {
    var n = 0;
    ["char", "loc", "variant"].forEach(function (t) { ownerList(t).forEach(function (o) { o.assets.forEach(function (a) { n += a.size || 0; }); }); });
    return n;
  }

  function renderData() {
    var size = 0; try { size = (localStorage.getItem(STORE_KEY) || "").length; } catch (e) {}
    var last = state.meta.lastExport ? new Date(state.meta.lastExport) : null;
    var stale = !last || (Date.now() - last.getTime()) > 7 * 864e5;
    var S = state.settings;
    var h = '<div class="card stack"><h2>Cadangan &amp; pindah perangkat</h2>' +
      '<p>Data hanya ada di browser ini (' + (size / 1024).toFixed(1) + " KB). Menghapus data browser, mode penyamaran, atau ganti HP akan menghilangkannya.</p>" +
      '<p class="' + (stale ? "notice" : "muted small") + '">Ekspor terakhir: ' + (last ? last.toLocaleString("id-ID") : "belum pernah") + (stale ? ". Sebaiknya ekspor sekarang." : "") + "</p>" +
      '<label class="check"><input type="checkbox" id="exportAssets"' + (ui.exportAssets !== false ? " checked" : "") + "> Sertakan gambar aset (" + allAssetIds().length + " gambar · ±" + (estimateAssetBytes() * 1.37 / 1048576).toFixed(1) + " MB)</label>" +
      '<div class="row"><button class="btn primary" data-action="export">⬇ Ekspor JSON</button><button class="btn" data-action="import">⬆ Impor JSON</button></div>' +
      '<p class="hint" id="storageEst"></p>' +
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
    if (scope === "asset") { var f = findAsset(id); return f ? f.asset : null; }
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
    } else if (["hookSec", "elixirSec", "closingSec"].indexOf(el.dataset.field) >= 0) {
      if (e.type === "input") return;
      var lim = { hookSec: [6, 8], elixirSec: [3, 30], closingSec: [2, 24] }[el.dataset.field];
      obj[el.dataset.field] = clampInt(el.value, lim[0], lim[1], obj[el.dataset.field]);
    } else {
      obj[el.dataset.field] = el.value;
    }
    save();

    // Pembaruan tampilan tanpa merender ulang seluruh halaman (supaya fokus input tidak hilang).
    if (scope === "shot") refreshShotPreviews(epOfShot(obj.id));
    if (scope === "ep" && e.type === "change" && ["leadId", "shotCount", "title", "hookSec", "elixirPos", "elixirSec", "closingSec"].indexOf(el.dataset.field) >= 0) render();
    if (scope === "ep" && ui.tab === "episodes" && el.dataset.field === "leadId") refreshShotPreviews(obj);
    if (scope === "audit") render();
    if (scope === "settings" && el.dataset.field === "brand" && e.type === "change") render();
  }
  main.addEventListener("input", function (e) {
    if (e.target.matches("select, input[type=checkbox], input[type=color]")) return;
    onFieldChange(e);
  });
  main.addEventListener("change", function (e) {
    if (e.target.matches("input[type=file][data-upload-owner]")) { handleUpload(e.target); return; }
    if (e.target.id === "exportAssets") { ui.exportAssets = e.target.checked; return; }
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
          narration: "", caption: "", shotCount: 8, hookSec: 6, elixirSec: 14, closingSec: 8, elixirPos: "after", shots: [], audit: {}, auditNotes: ""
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
        var built = buildShots(ep);
        if (built.error) { alert(built.error); return; }
        ep.shots = built.shots; save(); render();
        toast(ep.shots.length + " shot disusun · 60 detik");
        break;
      case "copy-shot":
        ep = getEp(b.dataset.ep);
        var sh = byId(ep.shots, id);
        copyText(buildPrompt(ep, sh, b.dataset.mode), b); break;
      case "copy-all":
        ep = getEp(id);
        copyText(ep.shots.map(function (s, i) { return "=== SHOT " + (i + 1) + " (" + s.duration + "s) ===\n" + buildPrompt(ep, s, b.dataset.mode); }).join("\n\n"), b); break;
      case "copy-vo": copyText(buildVoScript(getEp(id)), b); break;
      case "copy-brief": copyText(buildGptBrief(getEp(id)), b); break;
      case "toggle-paste": { var pb = document.getElementById("pasteBox"); pb.hidden = !pb.hidden; if (!pb.hidden) document.getElementById("gptScript").focus(); break; }
      case "parse-gpt": {
        ep = getEp(id);
        var res = parseGptScript(document.getElementById("gptScript").value, ep);
        if (res.error) { document.getElementById("parseResult").innerHTML = '<div class="issue bad">' + esc(res.error) + "</div>"; return; }
        var tot = res.shots.reduce(function (a, s) { return a + s.duration; }, 0);
        var msg = res.shots.length + " scene terbaca, total " + tot + " detik." +
          (res.shots.length < MIN_SHOTS || res.shots.length > MAX_SHOTS ? " Perhatian: di luar 8–12 shot." : "") +
          (tot !== TOTAL_SEC ? " Perhatian: total bukan 60 detik, atur ulang detik per shot." : "") +
          (ep.shots.length ? " " + ep.shots.length + " shot yang ada akan diganti." : "") + " Lanjut?";
        if (!confirm(msg)) return;
        ep.shots = res.shots; ep.shotCount = clampInt(res.shots.length, MIN_SHOTS, MAX_SHOTS, ep.shotCount);
        save(); render(); toast(res.shots.length + " scene dimasukkan");
        break;
      }
      case "add-char":
        state.characters.push({ id: uid("char"), name: "Tokoh baru", role: "", age: "", variantId: "", color: "#b3a7c4", face: "", outfit: "", notes: "", assets: [] });
        save(); render(); break;
      case "del-char":
        if (!confirm("Hapus tokoh ini beserta gambar asetnya? Tokoh juga dicabut dari semua episode dan shot.")) return;
        deleteOwnerAssets(byId(state.characters, id));
        state.characters = state.characters.filter(function (x) { return x.id !== id; });
        state.episodes.forEach(function (x) {
          x.castIds = x.castIds.filter(function (c) { return c !== id; });
          if (x.leadId === id) x.leadId = "";
          x.shots.forEach(function (s) { s.castIds = s.castIds.filter(function (c) { return c !== id; }); });
        });
        save(); render(); break;
      case "add-loc":
        state.locations.push({ id: uid("loc"), name: "Lokasi baru", desc: "", assets: [] }); save(); render(); break;
      case "del-loc":
        if (!confirm("Hapus lokasi ini beserta gambar asetnya?")) return;
        deleteOwnerAssets(byId(state.locations, id));
        state.locations = state.locations.filter(function (x) { return x.id !== id; });
        state.episodes.forEach(function (x) {
          if (x.locationId === id) x.locationId = "";
          x.shots.forEach(function (s) { if (s.locationId === id) s.locationId = ""; });
        });
        save(); render(); break;
      case "add-variant":
        state.variants.push({ id: uid("var"), name: "Varian baru", bottle: "", assets: [] }); save(); render(); break;
      case "del-variant":
        if (!confirm("Hapus varian ini beserta gambar asetnya?")) return;
        deleteOwnerAssets(byId(state.variants, id));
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
        window.ElixirAssets.clearAll().catch(function () {});
        save(); render(); toast("Data direset"); break;
      case "asset-primary": {
        var fa = findAsset(id); if (!fa) return;
        fa.owner.assets.forEach(function (a) { a.primary = a.id === id; });
        save(); render(); break;
      }
      case "asset-del": {
        var fd = findAsset(id); if (!fd) return;
        if (!confirm("Hapus gambar \"" + (fd.asset.label || fd.asset.name) + "\" dari " + fd.owner.name + "?")) return;
        fd.owner.assets = fd.owner.assets.filter(function (a) { return a.id !== id; });
        window.ElixirAssets.del(id).catch(function () {});
        save(); render(); break;
      }
      case "asset-copy":
        window.ElixirAssets.copyImage(id).then(function () { toast("Gambar tersalin. Tempel (Ctrl+V) di GPT."); }, function (err) { toast(err.message || "Gagal menyalin gambar"); });
        break;
      case "asset-dl": {
        var fl = findAsset(id); if (!fl) return;
        window.ElixirAssets.downloadOne(id, assetFileName(fl.owner, fl.asset)).catch(function (err) { toast(err.message); });
        break;
      }
      case "asset-view": showLightbox(id); break;
      case "shot-zip": {
        ep = getEp(b.dataset.ep);
        var shz = byId(ep.shots, id), idx = ep.shots.indexOf(shz) + 1;
        var items = shotRefs(ep, shz).refs.map(function (r, i) { return { id: r.asset.id, filename: String(i + 1).padStart(2, "0") + "-" + assetFileName(r.owner, r.asset) }; });
        window.ElixirAssets.downloadZip(items, slug(ep.title) + "-shot-" + idx + "-referensi.zip")
          .then(function (res) { toast(res.count + " gambar diunduh" + (res.missing.length ? ", " + res.missing.length + " hilang" : "")); }, function (err) { toast(err.message); });
        break;
      }
    }
  });

  function deleteOwnerAssets(owner) {
    if (!owner || !owner.assets) return;
    owner.assets.forEach(function (a) { window.ElixirAssets.del(a.id).catch(function () {}); });
  }

  var uploading = false;
  function handleUpload(input) {
    var type = input.dataset.uploadType, owner = byId(ownerList(type), input.dataset.uploadOwner);
    var files = Array.prototype.slice.call(input.files || []);
    input.value = "";
    if (!owner || !files.length || uploading) return;
    uploading = true;
    toast("Menyimpan " + files.length + " gambar…");
    var errors = [], added = 0;
    files.reduce(function (p, file) {
      return p.then(function () {
        return window.ElixirAssets.addFile(file).then(function (meta) {
          var used = owner.assets.map(function (a) { return a.label; });
          meta.label = ASSET_LABELS[type].filter(function (l) { return used.indexOf(l) < 0; })[0] || "";
          meta.primary = !owner.assets.length;
          owner.assets.push(meta); added++;
        }, function (err) { errors.push(err.message || String(err)); });
      });
    }, Promise.resolve()).then(function () {
      uploading = false;
      if (added) { save(); window.ElixirAssets.persist(); }
      render();
      if (errors.length) alert("Sebagian gambar gagal disimpan:\n" + errors.join("\n"));
      else toast(added + " gambar tersimpan di browser");
    });
  }

  function showLightbox(id) {
    var f = findAsset(id); if (!f) return;
    var box = document.createElement("div");
    box.className = "lightbox"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", f.asset.label || f.asset.name);
    box.innerHTML = '<figure><img alt=""><figcaption>' + esc(f.owner.name + " · " + (f.asset.label || f.asset.name)) + '</figcaption></figure><button class="btn" aria-label="Tutup">Tutup</button>';
    function close() { box.remove(); document.removeEventListener("keydown", onKey); }
    function onKey(e) { if (e.key === "Escape") close(); }
    box.addEventListener("click", function (e) { if (e.target === box || e.target.closest("button")) close(); });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(box);
    window.ElixirAssets.urls(id).then(function (u) { if (u) box.querySelector("img").src = u.full; });
    box.querySelector("button").focus();
  }

  function fillStorageEstimate() {
    window.ElixirAssets.estimate().then(function (est) {
      var el = document.getElementById("storageEst");
      if (!el || !est) return;
      el.textContent = "Penyimpanan browser terpakai " + (est.usage / 1048576).toFixed(1) + " MB dari kuota ±" + (est.quota / 1048576 / 1024).toFixed(1) + " GB.";
    });
  }

  function exportJSON() {
    var withImages = ui.exportAssets !== false;
    var ids = allAssetIds();
    if (withImages && ids.length) toast("Menyiapkan " + ids.length + " gambar…");
    var p = withImages && ids.length ? window.ElixirAssets.exportData(ids) : Promise.resolve({ data: null, missing: [] });
    p.then(function (res) {
      state.meta.lastExport = new Date().toISOString();
      save();
      var payload = Object.assign({ app: "elixir-studio", exportedAt: state.meta.lastExport }, state);
      if (res.data) payload.assetFiles = res.data;
      var blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
      var d = new Date();
      var stamp = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "elixir-studio-" + stamp + (res.data ? "-dengan-gambar" : "") + ".json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      toast("File cadangan diunduh (" + (blob.size / 1048576).toFixed(1) + " MB)" + (res.missing.length ? ". " + res.missing.length + " gambar tidak ditemukan di browser ini." : ""));
      if (ui.tab === "data") render();
    }, function (err) { alert("Ekspor gagal: " + (err.message || err)); });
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
      var nImg = data.assetFiles ? Object.keys(data.assetFiles).length : 0;
      if (!confirm("Impor " + data.episodes.length + " episode, " + data.characters.length + " tokoh" + (nImg ? " dan " + nImg + " gambar" : "") + "? Data di perangkat ini akan diganti.")) return;
      var files = data.assetFiles;
      delete data.app; delete data.exportedAt; delete data.assetFiles;
      var step = files ? window.ElixirAssets.clearAll().then(function () { toast("Mengimpor " + nImg + " gambar…"); return window.ElixirAssets.importData(files); }) : Promise.resolve(0);
      step.then(function () {
        state = normalize(data);
        ui.epId = state.episodes[0] ? state.episodes[0].id : null; ui.checkerEpId = "all";
        save(); render(); toast("Impor berhasil" + (nImg ? " · " + nImg + " gambar" : ""));
        if (nImg) window.ElixirAssets.persist();
      }, function (err) { alert("Impor gambar gagal: " + (err.message || err) + ". Data belum diganti."); });
    };
    reader.onerror = function () { alert("Gagal membaca file."); };
    reader.readAsText(file);
  });

  window.addEventListener("storage", function (e) {
    if (e.key === STORE_KEY) toast("Data diubah di tab lain. Muat ulang halaman agar tidak saling menimpa.");
  });

  // Ekspor untuk pengujian.
  window.ElixirStudio = { shotRefs: shotRefs, assetFileName: assetFileName, buildPrompt: buildPrompt, parseGptScript: parseGptScript, buildShots: buildShots, findBanned: findBanned, phasePlan: phasePlan, detectMinorText: detectMinorText, state: function () { return state; } };

  render();
})();
