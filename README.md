# Aplikasi Arsip Surat Digital — SD Namira Kraksaan (Website, Android & Cloudflare D1)

Aplikasi manajemen **Arsip Surat Masuk, Surat Keluar, Penerimaan Siswa (PPDB/Mutasi Masuk), dan Surat Siswa Mutasi Keluar** khusus untuk **SD Namira Kraksaan**.

Sudah terintegrasi penuh dengan **Cloudflare Workers + Static Assets + D1 Database** serta **GitHub Actions** untuk:
- Auto-deploy Website (PWA) + API Cloud Sync ke Cloudflare Workers setiap kali push ke GitHub (`main`).
- Auto-build file **`.apk` Android** langsung di GitHub Actions tanpa harus menginstal Android Studio.

---

## Informasi Cloudflare Yang Sudah Disiapkan

- **Account ID**: `7d97c2fd636dbcb2ba11813c545abe6c`
- **Cloudflare D1 Database**: `arsip-surat-sd-namira-db` (`de47afb0-ba17-4271-842f-eac8e0744336`, lokasi `APAC`) — tabel `letters` dan `school_settings` sudah aktif.
- **Target URL Website & Sync API**: `https://arsip-surat-sd-namira.agungprassetiyo511.workers.dev`

---

## Fitur Utama

1. **4 Kategori Arsip Terstruktur**
   - **Surat Masuk**: Nomor surat, tanggal surat & diterima, asal surat, sifat, status, disposisi Kepala Sekolah, dan cetak **Lembar Disposisi**.
   - **Surat Keluar**: Generator nomor surat otomatis (`421.2/001/SD-NAMIRA/XII/2026`), tujuan, perihal, isi ringkas, dan cetak surat resmi.
   - **Penerimaan Siswa**: Mendukung **Siswa Baru (PPDB)** & **Siswa Pindahan (Mutasi Masuk)** dengan biodata siswa lengkap dan cetak 1-klik **Surat Keterangan Penerimaan Siswa Resmi**.
   - **Surat Siswa Mutasi Keluar**: Biodata siswa, NISN, NIS, Kelas, Sekolah Tujuan, Tanggal Efektif Pindah, Alasan Mutasi, dan cetak 1-klik **Surat Keterangan Pindah / Mutasi Siswa Resmi**.
2. **Kop Surat SD Namira Kraksaan**
   - Dapat ubah nama yayasan, sekolah, NPSN, alamat, kontak, Kepala Sekolah, NIP, serta unggah **Logo sekolah** & **Scan TTD/Stempel** di menu **Kop Surat & Sync**.
3. **Offline-First + Auto-Sync Cloudflare D1**
   - Website & APK Android menyimpan data lokal di **IndexedDB** (tetap lancar tanpa internet) dan otomatis melakukan sinkronisasi 2-arah ke Cloudflare D1 saat online.
   - Mendukung lampiran scan surat (PDF & foto langsung dari kamera HP), ekspor **Excel (CSV)**, cetak **Buku Agenda**, dan **Backup/Restore JSON**.

---

## Panduan Deploy via GitHub & Cloudflare

### Langkah 1: Push Proyek ke Repository GitHub Baru
1. Buat repository baru di GitHub, misalnya `arsip-surat-sd-namira`.
2. Dari terminal / Git Bash di folder `arsip-surat-sd-namira`:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Aplikasi Arsip Surat SD Namira Kraksaan (Web, Android, Cloudflare D1)"
   git branch -M main
   git remote add origin https://github.com/agungprassetiyo511-glitch/arsip-surat-sd-namira.git
   git push -u origin main
   ```

### Langkah 2: Aktifkan Auto-Deploy Cloudflare Workers (Pilih Salah Satu Cara)

#### Cara A — Paling Mudah: Hubungkan GitHub Langsung dari Dashboard Cloudflare
1. Buka **Cloudflare Dashboard** &rarr; **Workers & Pages** &rarr; **Create** &rarr; **Import a repository**.
2. Pilih repository GitHub `arsip-surat-sd-namira`.
3. Biarkan pengaturan default (`wrangler.jsonc` otomatis terbaca untuk Website Static Assets + D1 Database `arsip-surat-sd-namira-db`).
4. Klik **Deploy**! Website & Sync API langsung aktif di `https://arsip-surat-sd-namira.agungprassetiyo511.workers.dev`.

#### Cara B — Via GitHub Actions (`.github/workflows/deploy-cloudflare.yml`)
1. Di repository GitHub Anda, buka **Settings &rarr; Secrets and variables &rarr; Actions &rarr; New repository secret**, lalu tambahkan:
   - `CLOUDFLARE_ACCOUNT_ID` = `7d97c2fd636dbcb2ba11813c545abe6c`
   - `CLOUDFLARE_API_TOKEN` = API Token Cloudflare (template *Edit Cloudflare Workers* + izin *D1 Edit*)
2. Setiap kali push ke branch `main` (atau klik **Run workflow** di tab **Actions**), GitHub Actions otomatis menerapkan migrasi D1 dan men-deploy Website + API ke Cloudflare!

> **Opsional — Keamanan Token Sync**: Untuk melindungi endpoint `/api/sync` dengan kata sandi sekolah, tambahkan Secret `API_TOKEN` di Cloudflare Dashboard (**Workers & Pages &rarr; arsip-surat-sd-namira &rarr; Settings &rarr; Variables and Secrets**) atau via `npx wrangler secret put API_TOKEN`, lalu masukkan token yang sama di menu **Kop Surat & Sync** pada Website dan Aplikasi Android.

### Langkah 3: Unduh File `.apk` Android Otomatis dari GitHub Actions
Anda **tidak perlu menginstal Android Studio** untuk mendapatkan file `.apk`!
1. Setelah push ke GitHub, buka tab **Actions** di repository GitHub Anda.
2. Klik workflow **Build Android APK** yang selesai berjalan (centang hijau).
3. Di bagian bawah (**Artifacts**), unduh **Arsip-Surat-SD-Namira-APK**, ekstrak file `.zip`, lalu pasang `app-debug.apk` di HP Android Kepala Sekolah / Staf TU.
4. Aplikasi Android sudah otomatis terkonfigurasi ke URL `https://arsip-surat-sd-namira.agungprassetiyo511.workers.dev` sehingga data langsung tersinkron dengan Website!

*(Jika ingin build lokal menggunakan Android Studio, cukup buka folder `android/` di Android Studio &rarr; **Build &gt; Build APK(s)**.)*

---

## Struktur Proyek

```text
arsip-surat-sd-namira/
├── .github/workflows/
│   ├── deploy-cloudflare.yml  # Auto-deploy Website + Worker + D1 ke Cloudflare
│   └── build-android-apk.yml  # Auto-build file .apk Android di GitHub Actions
├── wrangler.jsonc             # Konfigurasi Cloudflare Workers + Static Assets + D1 + Observability
├── package.json               # Skrip Wrangler & dev
├── migrations/0001_init.sql   # Skema tabel Cloudflare D1
├── src/worker.js              # Cloudflare Worker (Static Assets + API /api/sync D1)
├── web/                       # Aplikasi Website + PWA (HTML, CSS, JS, Logo)
├── android/                   # Proyek Android Studio Kotlin (WebView, Kamera, PrintManager)
└── cloud-sync/                # Alternatif server LAN lokal Node.js (server.js)
```
