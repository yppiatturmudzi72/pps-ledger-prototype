<?php
/**
 * Salin file ini menjadi `config.php` di folder `public_html/api/config.php`
 * lalu isi dengan kredensial MySQL dari cPanel Hosting Anda.
 * File `config.php` otomatis diblokir dari akses browser oleh `api/.htaccess`.
 */

return [
    'db_host' => getenv('HRIS_DB_HOST') ?: '127.0.0.1',
    'db_port' => getenv('HRIS_DB_PORT') ?: '3306',
    'db_name' => getenv('HRIS_DB_NAME') ?: 'GANTI_NAMA_DATABASE_CPANEL',
    'db_user' => getenv('HRIS_DB_USER') ?: 'GANTI_USER_DATABASE_CPANEL',
    'db_pass' => getenv('HRIS_DB_PASS') ?: 'GANTI_PASSWORD_DATABASE_CPANEL',

    // Opsional: isi domain website Anda (misal 'https://hris.perusahaananda.com') jika frontend & API beda subdomain.
    // Kosongkan jika website dan folder /api berada di domain yang sama (rekomendasi).
    'allowed_origin' => getenv('HRIS_ALLOWED_ORIGIN') ?: '',

    // Masa berlaku sesi login dalam jam (default 24 jam)
    'session_ttl_hours' => 24,

    // Opsional: kunci rahasia acak untuk tanda tangan URL foto/dokumen (kosongkan agar otomatis dibuat dari konfigurasi DB)
    'media_secret' => getenv('HRIS_MEDIA_SECRET') ?: '',
];
