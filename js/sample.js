/*
 * Data awal contoh untuk Elixir Studio.
 *
 * SENGAJA MINIMAL: repo ini publik, jadi isi story bible (deskripsi wajah,
 * baju, lokasi, alur lengkap) TIDAK disimpan di sini. Isi detailnya di
 * aplikasi, lalu cadangkan dengan tombol "Ekspor JSON" ke perangkatmu sendiri.
 */
window.ELIXIR_SAMPLE = (function () {
  var princesses = [
    { id: "victoria", name: "Victoria", variant: "luxury-night", color: "#8e7cc3" },
    { id: "sofia", name: "Sofia", variant: "tropice-lumina", color: "#e88aa8" },
    { id: "clara", name: "Clara", variant: "aqua-elite", color: "#6fb7c9" },
    { id: "amelia", name: "Amelia", variant: "candle-bliss", color: "#e3c27a" }
  ];

  var variants = [
    { id: "luxury-night", name: "Luxury Night", bottle: "" },
    { id: "tropice-lumina", name: "Tropice Lumina", bottle: "" },
    { id: "aqua-elite", name: "Aqua Elite", bottle: "" },
    { id: "candle-bliss", name: "Candle Bliss", bottle: "" }
  ];

  var characters = princesses.map(function (p) {
    return {
      id: p.id,
      name: p.name,
      role: "Putri",
      age: "",
      variantId: p.variant,
      color: p.color,
      face: "",
      outfit: "",
      notes: ""
    };
  });

  var locations = [
    { id: "loc-1", name: "Lokasi contoh", desc: "" }
  ];

  var episodes = [];
  princesses.forEach(function (p) {
    for (var n = 1; n <= 3; n++) {
      episodes.push({
        id: p.id + "-ep" + n,
        title: p.name + " · Episode " + n,
        number: n,
        leadId: p.id,
        castIds: [p.id],
        locationId: "loc-1",
        hook: "",
        story: "",
        elixir: "",
        closing: "",
        narration: "",
        caption: "",
        shotCount: 8,
        shots: [],
        audit: {},
        auditNotes: ""
      });
    }
  });

  // Satu contoh pengisian (generik, bukan isi story bible) agar alurnya terlihat.
  var demo = episodes[0];
  demo.hook = "Sebuah undangan pesta tiba tanpa nama pengirim. Victoria menatapnya lama.";
  demo.story = "Di pesta, semua mata tertuju pada Victoria. Seseorang menumpahkan minuman ke gaunnya dengan sengaja. Victoria menahan diri dan tersenyum tipis. Ia keluar ke balkon sendirian.";
  demo.elixir = "Victoria membuka tas kecilnya dan menyemprotkan SEMILIR EDP Luxury Night di pergelangan tangan. Wanginya membuatnya kembali percaya diri.";
  demo.closing = "Ia kembali ke aula dengan kepala tegak. Di sudut ruangan, sang pengirim undangan tersenyum.";
  demo.narration = "Malam ini, Victoria tahu ia tidak datang untuk kalah.";
  demo.caption = "Victoria · Luxury Night · Bersambung…";

  return {
    version: 1,
    settings: {
      brand: "SEMILIR EDP",
      promptLang: "id",
      style: "Sinematik, fotorealistis, pencahayaan dramatis yang lembut, depth of field tipis, drama fantasi kerajaan yang elegan.",
      aspect: "vertikal 9:16",
      negative: "Tanpa teks di layar, tanpa subtitle, tanpa watermark, tanpa logo selain botol parfum.",
      storybookStyle: "Ilustrasi buku cerita anak bergaya lukisan, tekstur cat air lembut, palet hangat, tidak fotorealistis. Hanya narasi, tanpa gerak bibir, tanpa dialog.",
      bannedWords: ["sembuh", "obat", "depresi", "anti-sedih", "napas lega", "paru-paru", "sehat", "stamina"]
    },
    variants: variants,
    characters: characters,
    locations: locations,
    episodes: episodes
  };
})();
