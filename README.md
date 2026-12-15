# Elixir Studio

Alat bantu produksi serial drama AI pendek (episode 60 detik, video dibuat di Google Flow) untuk iklan parfum SEMILIR EDP.
Situs statis: tanpa server dan tanpa AI. Semua data tersimpan di browser (localStorage).

## Fitur
- **Pembuat shot**: isi Hook, Cerita utama, Momen Elixir dan Penutup, lalu app menyusun 8–12 shot berdurasi total 60 detik (maks. 8 detik per shot). Deskripsi wajah, baju, lokasi dan botol parfum ditempel otomatis ke setiap prompt. Tiap shot punya tombol salin.
- **Pemeriksa naskah**: menandai kata terlarang di narasi, caption dan teks layar (daftar bisa diedit, termasuk bentuk berimbuhan seperti "menyembuhkan"). Menandai shot dengan tokoh di bawah 18 tahun agar dibuat sebagai ilustrasi buku cerita dengan narasi saja.
- **Sesuai alur kerja**: per shot ada *prompt gambar scene* (untuk GPT) dan *prompt Flow* (pakai gambar scene sebagai frame awal), status "gambar jadi / video jadi", tombol **Salin naskah VO** untuk text-to-speech Clipchamp, dan **Salin brief untuk GPT** berisi tokoh, lokasi, botol, aturan kata terlarang dan shot list.
- **Tempel naskah GPT**: naskah per scene ("Scene 1:", "Adegan 2", dll.) langsung jadi shot, dengan baris Narasi/VO, Kamera, Durasi dan Lokasi dikenali.
- **Gambar aset**: unggah gambar referensi per tokoh, lokasi dan botol (JPG/PNG/WebP, maks. 15 MB, disimpan utuh di IndexedDB browser). Satu gambar ★ Utama per aset otomatis muncul di setiap shot, bernomor sesuai urutan di prompt gambar, dan bisa diunduh sebagai zip atau disalin langsung ke GPT. Ekspor JSON bisa menyertakan gambar.
- **Pembagian waktu**: hook 6–8 detik selalu di awal; durasi dan posisi Momen Elixir (setelah atau di tengah cerita) serta durasi penutup bisa diatur.
- **Checklist audit sebelum rilis** per episode.
- **Ekspor/impor JSON** untuk cadangan dan pindah perangkat.

## Privasi
Repo ini publik. Story bible (deskripsi tokoh, lokasi, alur) **tidak** disimpan di repo, hanya di browser dan di file cadangan JSON milikmu.
`.gitignore` menolak semua file `*.json` agar cadangan tidak ter-commit tanpa sengaja.

## Menjalankan lokal
Buka `index.html` langsung di browser, atau `python3 -m http.server` lalu buka `http://localhost:8000`.

## Catatan kepatuhan
Daftar kata terlarang adalah alat bantu, bukan nasihat hukum. Acuan iklan kosmetik di Indonesia: Peraturan BPOM No. 18 Tahun 2024 tentang Penandaan, Promosi, dan Iklan Kosmetik.

## Publikasi ke GitHub Pages
Settings → Pages → Build and deployment → Source: *Deploy from a branch* → Branch: `main`, folder `/ (root)` → Save.
