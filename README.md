# Elixir Studio

Alat bantu produksi serial drama AI pendek (episode 60 detik, video dibuat di Google Flow) untuk iklan parfum SEMILIR EDP.
Situs statis: tanpa server dan tanpa AI. Semua data tersimpan di browser (localStorage).

## Fitur
- **Pembuat shot**: isi Hook, Cerita utama, Momen Elixir dan Penutup, lalu app menyusun 8–12 shot berdurasi total 60 detik (maks. 8 detik per shot). Deskripsi wajah, baju, lokasi dan botol parfum ditempel otomatis ke setiap prompt. Tiap shot punya tombol salin.
- **Pemeriksa naskah**: menandai kata terlarang di narasi, caption dan teks layar (daftar bisa diedit, termasuk bentuk berimbuhan seperti "menyembuhkan"). Menandai shot dengan tokoh di bawah 18 tahun agar dibuat sebagai ilustrasi buku cerita dengan narasi saja.
- **Checklist audit sebelum rilis** per episode.
- **Ekspor/impor JSON** untuk cadangan dan pindah perangkat.

## Privasi
Repo ini publik. Story bible (deskripsi tokoh, lokasi, alur) **tidak** disimpan di repo, hanya di browser dan di file cadangan JSON milikmu.
`.gitignore` menolak semua file `*.json` agar cadangan tidak ter-commit tanpa sengaja.

## Menjalankan lokal
Buka `index.html` langsung di browser, atau `python3 -m http.server` lalu buka `http://localhost:8000`.

## Catatan kepatuhan
Daftar kata terlarang adalah alat bantu, bukan nasihat hukum. Acuan iklan kosmetik di Indonesia: Peraturan BPOM No. 18 Tahun 2024 tentang Penandaan, Promosi, dan Iklan Kosmetik.
