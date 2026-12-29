# Panduan Upload Website & Database ke Rumah Hosting (cPanel)

Paket ini sudah **dipisahkan secara bersih** dari proyek utama sehingga tidak mengganggu infrastruktur aplikasi saat ini.

```text
hosting-package/
├── database/
│   └── schema_hris_mysql.sql           <- File database MySQL 30 tabel (impor di phpMyAdmin)
├── website-siap-upload-cpanel.tar.gz   <- Arsip siap upload & ekstrak di File Manager cPanel (PALING STABIL)
├── website-siap-upload-cpanel.zip      <- Alternatif arsip ZIP standar Linux (tanpa folder pembungkus/kosong)
└── website/                            <- Isi mentah website jika upload lewat FTP (FileZilla)
    ├── index.html
    ├── _next/
    ├── assets/
    ├── .htaccess
    ├── hosting-config.js
    └── api/
        ├── .htaccess                   <- Melindungi config.php & helper dari akses browser
        ├── config.example.php          <- Salin menjadi config.php dan isi kredensial MySQL
        ├── db.php
        ├── media_lib.php               <- Ekstraksi otomatis & kompresi foto/PDF ke folder uploads/
        ├── media.php                   <- Streaming aman foto/KTP/CV/nota dengan tanda tangan HMAC
        ├── health.php
        ├── auth.php
        ├── state.php
        └── uploads/
            └── .htaccess               <- Menutup akses publik langsung & mematikan eksekusi PHP
```

---

## Sistem Penyimpanan Foto & Dokumen Hemat Database
Agar database MySQL di Rumah Hosting **tidak pernah menjadi besar atau berat** meskipun karyawan mengirim foto beresolusi tinggi dari kamera HP (5 MB hingga 25 MB):
1. **Kompresi otomatis di perangkat (HP/Browser)**: Foto selfie absensi, foto profil, foto KTP, dan foto nota otomatis diperkecil resolusi & dikompresi ke ~60–220 KB (tetap tajam dan jelas dibaca) sebelum dikirim ke server.
2. **Ekstraksi otomatis ke folder `api/uploads/` di server**: Setiap foto/KTP/CV/nota otomatis disimpan sebagai file fisik di folder `api/uploads/<kategori>/<YYYY-MM>/` (plus dioptimasi ulang lewat PHP GD jika perlu).
3. **Database tetap super ringan**: MySQL **tidak menyimpan** file gambar/PDF berukuran besar, melainkan hanya menyimpan path pendek (`media://absensi/2026-12/xxx.jpg`) beserta jenis file (MIME), dimensi, dan ukurannya di tabel `media_files`.

---

## Langkah 1 — Buat & Impor Database MySQL (`hosting-package/database/`)
1. Login ke **cPanel Rumah Hosting**, lalu buka **MySQL® Databases**.
2. Buat **Database baru** (misalnya: `usercpanel_hris`).
3. Buat **MySQL User** baru dengan password kuat, lalu hubungkan lewat **Add User to Database** dan centang **ALL PRIVILEGES**.
4. Buka **phpMyAdmin**, klik nama database yang baru dibuat di panel kiri.
5. Buka tab **Import**, pilih file:
   `hosting-package/database/schema_hris_mysql.sql`
6. Klik **Import / Go** hingga selesai. Seluruh 30 tabel (termasuk `media_files`) akan terbuat otomatis dalam kondisi bersih tanpa data dummy.

---

## Langkah 2 — Upload Website ke `public_html`
**Cara Termudah (File Manager cPanel — Bebas Error Ekstrak):**
1. Buka **File Manager** di cPanel → masuk ke folder `public_html` (atau folder subdomain).
2. Klik **Upload**, lalu pilih **`hosting-package/website-siap-upload-cpanel.tar.gz`** (atau `website-siap-upload-cpanel.zip`).
3. Kembali ke `public_html`, klik kanan file arsip tersebut → klik **Extract** → pastikan path tujuan adalah `/public_html` → klik **Extract Files**.
4. Pastikan file `index.html`, `.htaccess`, folder `_next`, `assets`, dan `api` langsung terlihat sejajar di dalam `public_html/` (aktifkan *Settings → Show Hidden Files (dotfiles)* jika `.htaccess` belum terlihat).
5. Hapus file `.tar.gz`/`.zip` setelah selesai diekstrak.

*(Alternatif via FTP FileZilla: unggah seluruh **isi** di dalam folder `hosting-package/website/` langsung ke `public_html/`.)*

---

## Langkah 3 — Atur Koneksi Database (`api/config.php`)
1. Masuk ke `public_html/api/`, salin file `config.example.php` menjadi **`config.php`**.
2. Edit `public_html/api/config.php` dan isi dengan database MySQL dari Langkah 1:
   ```php
   return [
       'db_host' => 'localhost', // atau '127.0.0.1'
       'db_port' => '3306',
       'db_name' => 'usercpanel_hris',
       'db_user' => 'usercpanel_hrisuser',
       'db_pass' => 'PASSWORD_DATABASE_ANDA',
       'allowed_origin' => '',
       'session_ttl_hours' => 24,
       'media_secret' => '',
   ];
   ```
3. Pastikan izin folder `public_html/api/uploads/` adalah **755** agar server PHP dapat menyimpan foto absensi, KTP, CV, dan nota secara otomatis.

---

## Langkah 4 — Verifikasi & Login Pertama Kali
1. Buka `https://domain-anda.com/api/health.php` di browser. Pastikan tampil:
   ```json
   {"ok":true,"mode":"mysql","database":"connected","initialized":false,"hasSnapshot":false}
   ```
2. Buka website utama Anda (`https://domain-anda.com/`).
3. Pada login **pertama kali**, masukkan **NIK 16 digit** dan **password (minimal 5 karakter)** yang Anda inginkan untuk membuat akun **Admin Perusahaan (Super Admin)** pertama. Setelah akun ini dibuat, pendaftaran awal otomatis terkunci permanen.

---

## Memperbarui Paket Hosting Setelah Perubahan Kode
Jalankan perintah berikut di proyek utama untuk membangun ulang folder `website/` beserta arsip `.tar.gz` dan `.zip` terbaru secara otomatis:

```bash
npm run build:hosting
```
