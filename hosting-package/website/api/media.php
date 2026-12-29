<?php
declare(strict_types=1);

/**
 * Endpoint streaming file media (foto selfie absensi, profil, KTP, CV, nota) secara aman
 * dari folder tertutup `api/uploads/` menggunakan verifikasi tanda tangan HMAC & masa berlaku.
 */

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/media_lib.php';

$cfg = load_hris_config();

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    http_response_code(405);
    exit;
}

$storagePath = trim((string)($_GET['f'] ?? ''));
$exp = (int)($_GET['exp'] ?? 0);
$sig = trim((string)($_GET['sig'] ?? ''));

if (!hris_verify_media_signature($cfg, $storagePath, $exp, $sig)) {
    http_response_code(403);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Akses file ditolak atau tautan sudah kedaluwarsa.';
    exit;
}

$uploadsRoot = realpath(hris_media_uploads_root());
$fullPath = $uploadsRoot !== false ? realpath($uploadsRoot . '/' . $storagePath) : false;

if ($uploadsRoot === false || $fullPath === false || !str_starts_with($fullPath, $uploadsRoot . DIRECTORY_SEPARATOR) || !is_file($fullPath)) {
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'File media tidak ditemukan.';
    exit;
}

$ext = strtolower(pathinfo($fullPath, PATHINFO_EXTENSION));
$mimeByExt = [
    'jpg' => 'image/jpeg',
    'png' => 'image/png',
    'webp' => 'image/webp',
    'pdf' => 'application/pdf',
];
$contentType = $mimeByExt[$ext] ?? 'application/octet-stream';

header('Content-Type: ' . $contentType);
header('Content-Length: ' . (string)filesize($fullPath));
header('X-Content-Type-Options: nosniff');
header('Content-Disposition: inline; filename="' . basename($fullPath) . '"');
header('Cache-Control: private, max-age=3600');

readfile($fullPath);
exit;
