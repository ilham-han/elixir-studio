/*
 * Penyimpanan gambar aset (tokoh, lokasi, botol) untuk Elixir Studio.
 *
 * Gambar terlalu besar untuk localStorage (batas ±5 MB), jadi file asli
 * disimpan di IndexedDB browser. Metadata (label, nama file, "utama")
 * tetap di state aplikasi agar ikut tersimpan dan terekspor.
 * Tidak ada yang dikirim ke server.
 */
window.ElixirAssets = (function () {
  "use strict";

  var DB_NAME = "elixir-studio-assets";
  var STORE = "assets";
  var MAX_BYTES = 15 * 1024 * 1024;
  var THUMB_PX = 320;
  var ACCEPT = ["image/jpeg", "image/png", "image/webp"];
  var dbPromise = null;
  var urlCache = {};

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error("Browser ini tidak mendukung IndexedDB.")); return; }
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () { req.result.createObjectStore(STORE, { keyPath: "id" }); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error("Gagal membuka penyimpanan gambar.")); };
    });
    return dbPromise;
  }

  function tx(mode, fn) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(STORE, mode);
        var store = t.objectStore(STORE);
        var result;
        Promise.resolve(fn(store, function (r) { result = r; })).catch(reject);
        t.oncomplete = function () { resolve(result); };
        t.onerror = function () { reject(t.error); };
        t.onabort = function () { reject(t.error || new Error("Transaksi dibatalkan (penyimpanan penuh?)")); };
      });
    });
  }

  function put(rec) { return tx("readwrite", function (s) { s.put(rec); }); }
  function get(id) { return tx("readonly", function (s, done) { var r = s.get(id); r.onsuccess = function () { done(r.result || null); }; }); }
  function del(id) { forget(id); return tx("readwrite", function (s) { s.delete(id); }); }
  function clearAll() { Object.keys(urlCache).forEach(forget); return tx("readwrite", function (s) { s.clear(); }); }
  function allIds() { return tx("readonly", function (s, done) { var r = s.getAllKeys(); r.onsuccess = function () { done(r.result || []); }; }); }

  function forget(id) {
    if (urlCache[id]) { URL.revokeObjectURL(urlCache[id].thumb); URL.revokeObjectURL(urlCache[id].full); delete urlCache[id]; }
  }

  // Muat gambar ke elemen <img> untuk diukur dan diperkecil.
  function loadImage(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () { resolve({ img: img, url: url }); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("File bukan gambar yang bisa dibaca.")); };
      img.src = url;
    });
  }

  function makeThumb(img) {
    var scale = Math.min(1, THUMB_PX / Math.max(img.naturalWidth, img.naturalHeight));
    var c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return new Promise(function (resolve) { c.toBlob(function (b) { resolve(b); }, "image/jpeg", 0.82); });
  }

  // Simpan file asli (tanpa kompresi, supaya detail wajah tetap utuh) + thumbnail.
  function addFile(file) {
    if (ACCEPT.indexOf(file.type) < 0) return Promise.reject(new Error(file.name + ": format harus JPG, PNG atau WebP."));
    if (file.size > MAX_BYTES) return Promise.reject(new Error(file.name + ": lebih dari 15 MB."));
    return loadImage(file).then(function (r) {
      var w = r.img.naturalWidth, h = r.img.naturalHeight;
      return makeThumb(r.img).then(function (thumb) {
        URL.revokeObjectURL(r.url);
        var id = "asset-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        return put({ id: id, blob: file, thumb: thumb, mime: file.type, createdAt: Date.now() }).then(function () {
          return { id: id, name: file.name, mime: file.type, size: file.size, w: w, h: h };
        });
      });
    });
  }

  function urls(id) {
    if (urlCache[id]) return Promise.resolve(urlCache[id]);
    return get(id).then(function (rec) {
      if (!rec) return null;
      urlCache[id] = { thumb: URL.createObjectURL(rec.thumb || rec.blob), full: URL.createObjectURL(rec.blob) };
      return urlCache[id];
    });
  }

  // Isi semua <img data-asset-thumb="id"> di dalam root.
  function hydrate(root) {
    var imgs = (root || document).querySelectorAll("img[data-asset-thumb]");
    Array.prototype.forEach.call(imgs, function (img) {
      var id = img.getAttribute("data-asset-thumb");
      urls(id).then(function (u) {
        if (u) img.src = u.thumb;
        else { img.alt = "Gambar hilang dari browser ini"; img.classList.add("missing"); }
      }).catch(function () { img.classList.add("missing"); });
    });
  }

  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
      r.readAsDataURL(blob);
    });
  }
  function dataUrlToBlob(dataUrl) {
    var parts = dataUrl.split(","), mime = (parts[0].match(/data:([^;]+)/) || [])[1] || "application/octet-stream";
    var bin = atob(parts[1]), arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  // Untuk ekspor JSON: { id: dataURL }
  function exportData(ids) {
    var out = {}, missing = [];
    return ids.reduce(function (p, id) {
      return p.then(function () {
        return get(id).then(function (rec) {
          if (!rec) { missing.push(id); return; }
          return blobToDataUrl(rec.blob).then(function (d) { out[id] = d; });
        });
      });
    }, Promise.resolve()).then(function () { return { data: out, missing: missing }; });
  }

  function importData(map) {
    var ids = Object.keys(map || {});
    return ids.reduce(function (p, id) {
      return p.then(function () {
        var blob = dataUrlToBlob(map[id]);
        return loadImage(blob).then(function (r) {
          return makeThumb(r.img).then(function (thumb) {
            URL.revokeObjectURL(r.url);
            return put({ id: id, blob: blob, thumb: thumb, mime: blob.type, createdAt: Date.now() });
          });
        });
      });
    }, Promise.resolve()).then(function () { return ids.length; });
  }

  // Salin gambar ke clipboard (untuk ditempel langsung ke GPT). Clipboard hanya menerima PNG.
  function copyImage(id) {
    if (!window.ClipboardItem || !navigator.clipboard || !navigator.clipboard.write) {
      return Promise.reject(new Error("Browser ini tidak bisa menyalin gambar. Pakai tombol Unduh."));
    }
    var pngPromise = get(id).then(function (rec) {
      if (!rec) throw new Error("Gambar tidak ditemukan.");
      if (rec.mime === "image/png") return rec.blob;
      return loadImage(rec.blob).then(function (r) {
        var c = document.createElement("canvas");
        c.width = r.img.naturalWidth; c.height = r.img.naturalHeight;
        c.getContext("2d").drawImage(r.img, 0, 0);
        URL.revokeObjectURL(r.url);
        return new Promise(function (resolve) { c.toBlob(resolve, "image/png"); });
      });
    });
    // Safari butuh ClipboardItem dibuat langsung saat klik, dengan Promise di dalamnya.
    return navigator.clipboard.write([new ClipboardItem({ "image/png": pngPromise })]);
  }

  function download(blob, filename) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  function downloadOne(id, filename) {
    return get(id).then(function (rec) {
      if (!rec) throw new Error("Gambar tidak ditemukan di browser ini.");
      download(rec.blob, filename);
    });
  }

  // ---------- ZIP sederhana (tanpa kompresi; gambar memang sudah terkompresi) ----------
  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function makeZip(files) { // files: [{name, bytes: Uint8Array}]
    var enc = new TextEncoder(), local = [], central = [], offset = 0;
    var d = new Date();
    var dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    var dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    files.forEach(function (f) {
      var name = enc.encode(f.name), crc = crc32(f.bytes), size = f.bytes.length;
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, dosTime, true); h.setUint16(12, dosDate, true); h.setUint32(14, crc, true);
      h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      local.push(new Uint8Array(h.buffer), name, f.bytes);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(10, 0, true); c.setUint16(12, dosTime, true); c.setUint16(14, dosDate, true); c.setUint32(16, crc, true);
      c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, name.length, true);
      c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), name);
      offset += 30 + name.length + size;
    });
    var cenSize = central.reduce(function (a, b) { return a + b.length; }, 0);
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, cenSize, true); e.setUint32(16, offset, true);
    return new Blob(local.concat(central, [new Uint8Array(e.buffer)]), { type: "application/zip" });
  }

  // items: [{id, filename}]
  function downloadZip(items, zipName) {
    var files = [], missing = [];
    return items.reduce(function (p, it) {
      return p.then(function () {
        return get(it.id).then(function (rec) {
          if (!rec) { missing.push(it.filename); return; }
          return rec.blob.arrayBuffer().then(function (buf) { files.push({ name: it.filename, bytes: new Uint8Array(buf) }); });
        });
      });
    }, Promise.resolve()).then(function () {
      if (!files.length) throw new Error("Tidak ada gambar yang bisa diunduh.");
      download(makeZip(files), zipName);
      return { count: files.length, missing: missing };
    });
  }

  function estimate() {
    if (navigator.storage && navigator.storage.estimate) return navigator.storage.estimate();
    return Promise.resolve(null);
  }
  function persist() {
    if (navigator.storage && navigator.storage.persist) return navigator.storage.persist().catch(function () { return false; });
    return Promise.resolve(false);
  }

  return {
    addFile: addFile, del: del, clearAll: clearAll, allIds: allIds, urls: urls, hydrate: hydrate,
    exportData: exportData, importData: importData, copyImage: copyImage, downloadOne: downloadOne,
    downloadZip: downloadZip, estimate: estimate, persist: persist, makeZip: makeZip, crc32: crc32
  };
})();
