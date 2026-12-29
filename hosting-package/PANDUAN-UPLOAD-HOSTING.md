# Panduan Upload Website & Database ke Hosting (cPanel / Shared Hosting)

Paket ini sudah **dipisahkan secara bersih** dari proyek utama sehingga tidak mengganggu infrastruktur pengembangan saat ini.

```text
hosting-package/
├── database/
│   └── schema_hris_mysql.sql      <- File database MySQL (impor di phpMyAdmin)
└── website/
    ├── index.html                 <- File website siap tayang (upload ke public_html)
    ├── _next/                     <- Asset JS & CSS hasil build
    ├── assets/                    <- Logo & aset gambar
    ├── .htaccess                  <- Routing & header keamanan Apache
    ├── hosting-config.js          <- Penghubung otomatis ke folder api/
    └── api/                       <- Backend PHP 8+ & koneksi PDO MySQL
        ├── .htaccess              <- Melindungi config.php agar tidak bisa diakses browser
        ├── config.example.php     <- Template konfigurasi database (salin jadi config.php)
        ├── db.php
        ├── health.php
        ├── auth.php
        └── state.php
```

---

## Persyaratan Hosting
- **PHP 8.1 atau lebih baru** dengan ekstensi `pdo_mysql` aktif.
- **MySQL 8.0+** atau **MariaDB 10.4+** (standar cPanel / DirectAdmin / Plesk).
- **Apache** dengan `mod_rewrite` aktif (standar shared hosting).

---

## Langkah 1 — Upload & Impor Database (`hosting-package/database/`)
1. Masuk ke **cPanel** hosting Anda, lalu buka menu **MySQL Databases**.
2. Buat **Database baru** (misalnya: `u123456_hris`).
3. Buat **MySQL User** baru beserta password yang kuat, lalu klik **Add User to Database** dan centang **ALL PRIVILEGES**.
4. Buka menu **phpMyAdmin**, klik nama database yang baru dibuat di sisi kiri.
5. Buka tab **Import**, pilih file:
   `hosting-package/database/schema_hris_mysql.sql`
6. Klik **Import / Go** hingga muncul pesan sukses. Seluruh 29 tabel HRIS, Payroll, Absensi, Kasbon, THR, UCC, Keuangan, dan Audit Log akan terbuat otomatis dalam kondisi bersih (tanpa data dummy).

---

## Langkah 2 — Upload File Website (`hosting-package/website/`)
1. Buka **File Manager** di cPanel, masuk ke folder `public_html` (atau folder subdomain pilihan Anda).
2. Upload seluruh **isi** di dalam folder `hosting-package/website/` ke `public_html` (termasuk file tersembunyi `.htaccess` dan folder `api/`).
   > **Tips:** Kompres isi folder `hosting-package/website/` menjadi `website.zip`, upload ke `public_html`, lalu klik **Extract**. Pastikan file `.htaccess` ikut terekstrak (aktifkan opsi *Show Hidden Files* di Settings File Manager).

---

## Langkah 3 — Atur Koneksi Database (`api/config.php`)
1. Di dalam `public_html/api/`, salin file `config.example.php` dan beri nama **`config.php`**.
2. Edit `public_html/api/config.php`, lalu isi sesuai database yang dibuat pada Langkah 1:
   ```php
   return [
       'db_host' => '127.0.0.1', // atau 'localhost' sesuai petunjuk hosting
       'db_port' => '3306',
       'db_name' => 'u123456_hris',
       'db_user' => 'u123456_hrisuser',
       'db_pass' => 'PASSWORD_DATABASE_ANDA',
       'allowed_origin' => '', // biarkan kosong jika website & API di domain yang sama
       'session_ttl_hours' => 24,
   ];
   ```
3. Simpan perubahan. File `api/.htaccess` otomatis memblokir akses browser langsung ke `config.php`.

---

## Langkah 4 — Verifikasi & Login Pertama Kali
1. Buka alamat `https://domain-anda.com/api/health.php` di browser.
   Jika berhasil, akan tampil JSON:
   ```json
   {"ok":true,"mode":"mysql","database":"connected","initialized":false,"hasSnapshot":false}
   ```
2. Buka halaman utama website Anda (`https://domain-anda.com/`).
3. Pada login **pertama kali** saat database masih kosong, masukkan **NIK 16 digit** dan **password (minimal 5 karakter)** yang Anda inginkan sebagai **Admin Perusahaan (Super Admin)** pertama. Sistem akan otomatis mendaftarkan akun Admin tersebut ke MySQL dengan enkripsi bcrypt dan mengunci pendaftaran awal secara permanen.
4. Selanjutnya Anda dapat menambahkan Lokasi Kerja, Data Karyawan, Akun Staff, dan transaksi lain seperti biasa—semua perubahan otomatis tersinkronisasi ke database MySQL.

---

## Catatan: Mode Statis Tanpa PHP/MySQL
Jika Anda ingin mengupload website saja terlebih dahulu tanpa mengisi `api/config.php`, website tetap dapat dibuka secara normal (data akan disimpan sementara di browser perangkat hingga koneksi MySQL diaktifkan).

---

## Memperbarui Paket Hosting Setelah Perubahan Kode
Jika di kemudian hari Anda mengubah fitur aplikasi di proyek utama, cukup jalankan perintah berikut untuk memperbarui folder `hosting-package/website/` secara otomatis tanpa menghapus folder `api/` maupun `.htaccess`:

```bash
npm run build:hosting
```
