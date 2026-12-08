# RKAS Sekolah Hybrid (Web PWA + Google Apps Script + Google Sheets + Asisten AI)

Paket ini berisi seluruh file awal untuk menjalankan aplikasi **RKAS Sekolah Hybrid** yang mendukung mode **Online dan Offline**, **keamanan sesi & cache lokal**, **jejak audit**, serta **Asisten Keputusan Strategis**.

## Isi Paket
1. `Code.gs` — Backend Google Apps Script (inisialisasi otomatis sheet di Google Sheets, autentikasi token HMAC, RBAC `admin` / `bendahara` / `kepsek` / `koordinator` / `auditor`, sinkronisasi batch offline-to-online, validasi pagu, log audit, dan endpoint analisis AI strategis).
2. `index.html` — Antarmuka Web PWA responsif (Tailwind CSS, enkripsi cache lokal berbasis PIN, antrean sinkronisasi otomatis/manual, rekap SNP, persetujuan RKA, asisten AI online + analitik lokal offline, dan ekspor CSV).
3. `sw.js` — Service Worker untuk caching aset aplikasi saat mode offline.
4. `manifest.json` — Konfigurasi Web App Manifest agar dapat dipasang sebagai PWA.

## Langkah Singkat Pemasangan
1. Buka Google Spreadsheet baru atau yang sudah ada, lalu buka **Ekstensi -> Apps Script**.
2. Salin isi `Code.gs` ke editor Apps Script, ganti `KUNCI_RAHASIA_SERVER` dengan string acak yang kuat, dan simpan.
3. *(Opsional)* Di **Setelan Proyek -> Properti Skrip**, tambahkan properti `GEMINI_API_KEY` untuk mengaktifkan analisis AI cloud saat online. Jika tidak diisi, sistem tetap menjalankan analisis terstruktur.
4. Klik **Deploy -> Deployment baru -> Aplikasi web**, pilih *Jalankan sebagai: Saya (Me)* dan *Siapa yang memiliki akses: Siapa saja (Anyone)*, lalu salin **URL Aplikasi Web**.
5. Jalankan file frontend (`index.html`, `sw.js`, `manifest.json`) melalui server web / hosting HTTPS, masukkan URL Web App saat login, dan gunakan akun awal:
   - Admin: `admin@sekolah.sch.id` / `AdminRKAS#2026`
   - Bendahara: `bendahara@sekolah.sch.id` / `Bendahara#2026`
   - Kepala Sekolah: `kepsek@sekolah.sch.id` / `Kepsek#2026`
