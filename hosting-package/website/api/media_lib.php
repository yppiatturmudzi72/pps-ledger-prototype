<?php
declare(strict_types=1);

/**
 * Modul ekstraksi otomatis media (foto selfie absensi, foto profil, KTP, CV, nota, logo)
 * dari Base64 ke file fisik di folder `api/uploads/` + kompresi otomatis PHP GD + pencatatan
 * metadata di tabel `media_files`, sehingga database MySQL tetap sangat ringan.
 * File ini diblokir dari akses langsung browser oleh api/.htaccess.
 */

const HRIS_MEDIA_PREFIX = 'media://';
const HRIS_MAX_RAW_MEDIA_BYTES = 18874368; // 18 MB mentah sebelum kompresi otomatis

function hris_media_uploads_root(): string
{
    return __DIR__ . '/uploads';
}

function hris_media_secret(array $cfg): string
{
    $explicit = trim((string)($cfg['media_secret'] ?? ''));
    if ($explicit !== '') {
        return hash('sha256', 'hris-media-v1|' . $explicit);
    }
    // Fallback deterministik dari kredensial server-side (tidak pernah diekspos ke client)
    return hash(
        'sha256',
        'hris-media-v1|' .
        (string)($cfg['db_host'] ?? '') . '|' .
        (string)($cfg['db_name'] ?? '') . '|' .
        (string)($cfg['db_user'] ?? '') . '|' .
        (string)($cfg['db_pass'] ?? '')
    );
}

function hris_is_valid_storage_path(string $storagePath): bool
{
    return (bool)preg_match(
        '#^(avatar|logo|absensi|ktp|cv|keuangan|dokumen)/[0-9]{4}-[0-9]{2}/[a-f0-9]{32}\.(jpg|png|webp|pdf)$#',
        $storagePath
    );
}

function hris_sign_media_url(array $cfg, string $storagePath, int $ttlSeconds = 86400): string
{
    $exp = time() + max(300, $ttlSeconds);
    $sig = hash_hmac('sha256', $storagePath . '|' . $exp, hris_media_secret($cfg));
    return './api/media.php?f=' . rawurlencode($storagePath) . '&exp=' . $exp . '&sig=' . $sig;
}

function hris_verify_media_signature(array $cfg, string $storagePath, int $exp, string $sig): bool
{
    if (!hris_is_valid_storage_path($storagePath)) {
        return false;
    }
    if ($exp < time()) {
        return false;
    }
    if (!preg_match('/^[a-f0-9]{64}$/', $sig)) {
        return false;
    }
    $expected = hash_hmac('sha256', $storagePath . '|' . $exp, hris_media_secret($cfg));
    return hash_equals($expected, $sig);
}

function hris_normalize_incoming_media_ref(string $value): ?string
{
    $trimmed = trim($value);
    if ($trimmed === '') {
        return null;
    }
    if (str_starts_with($trimmed, HRIS_MEDIA_PREFIX)) {
        $rel = substr($trimmed, strlen(HRIS_MEDIA_PREFIX));
        return hris_is_valid_storage_path($rel) ? HRIS_MEDIA_PREFIX . $rel : null;
    }
    // Konversi kembali signed URL dari client (`./api/media.php?f=...&exp=...&sig=...`) menjadi `media://...`
    if (str_contains($trimmed, 'media.php?')) {
        $qPos = strpos($trimmed, '?');
        if ($qPos !== false) {
            parse_str(substr($trimmed, $qPos + 1), $params);
            $f = (string)($params['f'] ?? '');
            if (hris_is_valid_storage_path($f)) {
                return HRIS_MEDIA_PREFIX . $f;
            }
        }
    }
    return null;
}

function hris_detect_mime_from_binary(string $binary): string
{
    if (function_exists('finfo_open')) {
        $fi = finfo_open(FILEINFO_MIME_TYPE);
        if ($fi !== false) {
            $detected = finfo_buffer($fi, $binary);
            finfo_close($fi);
            if (is_string($detected) && $detected !== '') {
                return strtolower(trim($detected));
            }
        }
    }
    // Fallback pemeriksaan magic bytes manual jika ekstensi fileinfo nonaktif
    if (str_starts_with($binary, '%PDF-')) return 'application/pdf';
    if (str_starts_with($binary, "\xFF\xD8\xFF")) return 'image/jpeg';
    if (str_starts_with($binary, "\x89PNG\r\n\x1A\n")) return 'image/png';
    if (strlen($binary) >= 12 && substr($binary, 0, 4) === 'RIFF' && substr($binary, 8, 4) === 'WEBP') return 'image/webp';
    return 'application/octet-stream';
}

/**
 * Optimasi otomatis gambar di sisi server menggunakan PHP GD (jika tersedia):
 * mengecilkan resolusi berlebih (maks 1280px untuk absensi/KTP/nota, 512px untuk avatar/logo)
 * dan mengompresi ulang agar hemat disk & menghilangkan payload EXIF tak aman.
 */
function hris_optimize_image_binary(string $binary, string $mime, string $category): array
{
    $width = null;
    $height = null;
    $info = @getimagesizefromstring($binary);
    if (is_array($info) && isset($info[0], $info[1])) {
        $width = (int)$info[0];
        $height = (int)$info[1];
    }

    if (!function_exists('imagecreatefromstring')) {
        return ['binary' => $binary, 'mime' => $mime, 'width' => $width, 'height' => $height];
    }

    $src = @imagecreatefromstring($binary);
    if ($src === false) {
        return ['binary' => $binary, 'mime' => $mime, 'width' => $width, 'height' => $height];
    }

    $srcW = imagesx($src);
    $srcH = imagesy($src);
    $maxDim = ($category === 'avatar' || $category === 'logo') ? 512 : 1280;
    $scale = min(1.0, $maxDim / max(1, $srcW, $srcH));
    $dstW = max(1, (int)round($srcW * $scale));
    $dstH = max(1, (int)round($srcH * $scale));

    $keepPng = ($category === 'logo' && $mime === 'image/png');
    $dst = imagecreatetruecolor($dstW, $dstH);
    if ($dst === false) {
        imagedestroy($src);
        return ['binary' => $binary, 'mime' => $mime, 'width' => $srcW, 'height' => $srcH];
    }

    if ($keepPng) {
        imagealphablending($dst, false);
        imagesavealpha($dst, true);
        $transparent = imagecolorallocatealpha($dst, 255, 255, 255, 127);
        imagefilledrectangle($dst, 0, 0, $dstW, $dstH, $transparent);
    } else {
        $white = imagecolorallocate($dst, 255, 255, 255);
        imagefilledrectangle($dst, 0, 0, $dstW, $dstH, $white);
    }

    imagecopyresampled($dst, $src, 0, 0, 0, 0, $dstW, $dstH, $srcW, $srcH);
    imagedestroy($src);

    ob_start();
    if ($keepPng) {
        imagepng($dst, null, 7);
        $outMime = 'image/png';
    } else {
        imagejpeg($dst, null, 78);
        $outMime = 'image/jpeg';
    }
    $optimized = ob_get_clean();
    imagedestroy($dst);

    if (!is_string($optimized) || $optimized === '') {
        return ['binary' => $binary, 'mime' => $mime, 'width' => $srcW, 'height' => $srcH];
    }

    return [
        'binary' => $optimized,
        'mime' => $outMime,
        'width' => $dstW,
        'height' => $dstH,
    ];
}

function hris_extract_media_value(
    PDO $pdo,
    array $cfg,
    string $value,
    string $category = 'dokumen',
    ?string $ownerType = null,
    ?string $ownerId = null
): string {
    $normalizedRef = hris_normalize_incoming_media_ref($value);
    if ($normalizedRef !== null) {
        return $normalizedRef;
    }

    if (!preg_match('/^data:([a-zA-Z0-9.+\-\/]+);base64,(.+)$/s', $value, $matches)) {
        return $value;
    }

    $b64 = preg_replace('/\s+/', '', $matches[2]);
    $binary = base64_decode($b64, true);
    if ($binary === false || $binary === '') {
        return '';
    }
    if (strlen($binary) > HRIS_MAX_RAW_MEDIA_BYTES) {
        throw new RuntimeException('Ukuran file lampiran melebihi batas maksimal server (18 MB).');
    }

    $detectedMime = hris_detect_mime_from_binary($binary);
    $allowedMap = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'application/pdf' => 'pdf',
    ];
    if (!isset($allowedMap[$detectedMime])) {
        // Tolak file yang bukan gambar standar atau PDF (mis. SVG/HTML/PHP)
        return '';
    }

    $safeCategory = in_array($category, ['avatar', 'logo', 'absensi', 'ktp', 'cv', 'keuangan', 'dokumen'], true)
        ? $category
        : 'dokumen';

    $width = null;
    $height = null;
    if (str_starts_with($detectedMime, 'image/')) {
        $opt = hris_optimize_image_binary($binary, $detectedMime, $safeCategory);
        $binary = $opt['binary'];
        $detectedMime = $opt['mime'];
        $width = $opt['width'];
        $height = $opt['height'];
    }

    $ext = $allowedMap[$detectedMime] ?? 'jpg';
    $sha256 = hash('sha256', $binary);

    // Deduplikasi otomatis: jika file identik sudah ada di folder uploads/, pakai ulang tanpa duplikasi disk
    try {
        $dupStmt = $pdo->prepare('SELECT storage_path FROM media_files WHERE sha256_hash = :hash AND category = :cat LIMIT 1');
        $dupStmt->execute([':hash' => $sha256, ':cat' => $safeCategory]);
        $dupPath = $dupStmt->fetchColumn();
        if (is_string($dupPath) && hris_is_valid_storage_path($dupPath)) {
            $existingFull = hris_media_uploads_root() . '/' . $dupPath;
            if (is_file($existingFull)) {
                return HRIS_MEDIA_PREFIX . $dupPath;
            }
        }
    } catch (Throwable $e) {
        // Jika tabel media_files belum dibuat pada instalasi lama, lanjutkan penulisan file
    }

    $monthFolder = gmdate('Y-m');
    $randName = bin2hex(random_bytes(16)) . '.' . $ext;
    $relPath = $safeCategory . '/' . $monthFolder . '/' . $randName;
    $targetDir = hris_media_uploads_root() . '/' . $safeCategory . '/' . $monthFolder;

    if (!is_dir($targetDir) && !@mkdir($targetDir, 0755, true) && !is_dir($targetDir)) {
        throw new RuntimeException('Folder api/uploads/ tidak dapat ditulis. Pastikan izin folder 755.');
    }

    $fullPath = $targetDir . '/' . $randName;
    if (@file_put_contents($fullPath, $binary, LOCK_EX) === false) {
        throw new RuntimeException('Gagal menulis file media ke folder api/uploads/.');
    }
    @chmod($fullPath, 0644);

    try {
        $ins = $pdo->prepare(
            'INSERT INTO media_files
                (id, category, storage_path, mime_type, extension, size_bytes, width, height, sha256_hash, owner_type, owner_id)
             VALUES
                (:id, :category, :storage_path, :mime_type, :extension, :size_bytes, :width, :height, :sha256_hash, :owner_type, :owner_id)'
        );
        $ins->execute([
            ':id' => 'med-' . bin2hex(random_bytes(8)),
            ':category' => $safeCategory,
            ':storage_path' => $relPath,
            ':mime_type' => $detectedMime,
            ':extension' => $ext,
            ':size_bytes' => strlen($binary),
            ':width' => $width,
            ':height' => $height,
            ':sha256_hash' => $sha256,
            ':owner_type' => $ownerType,
            ':owner_id' => $ownerId,
        ]);
    } catch (Throwable $e) {
        error_log('[HRIS MEDIA META WARN] ' . $e->getMessage());
    }

    return HRIS_MEDIA_PREFIX . $relPath;
}

/**
 * Sapu bersih seluruh payload state agar SEMUA foto/KTP/CV/nota otomatis terekstrak ke folder uploads/
 * dan TIDAK ADA teks Base64 berat yang masuk ke database MySQL.
 */
function hris_extract_all_state_media(PDO $pdo, array $cfg, array $state): array
{
    if (isset($state['settings']['companyLogo']) && is_string($state['settings']['companyLogo'])) {
        $state['settings']['companyLogo'] = hris_extract_media_value(
            $pdo, $cfg, $state['settings']['companyLogo'], 'logo', 'company', '1'
        );
    }

    if (isset($state['staffAccounts']) && is_array($state['staffAccounts'])) {
        foreach ($state['staffAccounts'] as &$acc) {
            if (is_array($acc) && !empty($acc['photo']) && is_string($acc['photo'])) {
                $acc['photo'] = hris_extract_media_value(
                    $pdo, $cfg, $acc['photo'], 'avatar', 'staff', (string)($acc['id'] ?? '')
                );
            }
        }
        unset($acc);
    }

    if (isset($state['mitraAccounts']) && is_array($state['mitraAccounts'])) {
        foreach ($state['mitraAccounts'] as &$m) {
            if (is_array($m) && !empty($m['photo']) && is_string($m['photo'])) {
                $m['photo'] = hris_extract_media_value(
                    $pdo, $cfg, $m['photo'], 'avatar', 'mitra', (string)($m['id'] ?? '')
                );
            }
        }
        unset($m);
    }

    if (isset($state['employees']) && is_array($state['employees'])) {
        foreach ($state['employees'] as &$emp) {
            if (!is_array($emp)) continue;
            $empId = (string)($emp['id'] ?? '');
            if (!empty($emp['photo']) && is_string($emp['photo'])) {
                $emp['photo'] = hris_extract_media_value($pdo, $cfg, $emp['photo'], 'avatar', 'employee', $empId);
            }
            if (!empty($emp['ktpDataUrl']) && is_string($emp['ktpDataUrl'])) {
                $emp['ktpDataUrl'] = hris_extract_media_value($pdo, $cfg, $emp['ktpDataUrl'], 'ktp', 'employee', $empId);
            }
            if (!empty($emp['cvDataUrl']) && is_string($emp['cvDataUrl'])) {
                $emp['cvDataUrl'] = hris_extract_media_value($pdo, $cfg, $emp['cvDataUrl'], 'cv', 'employee', $empId);
            }
        }
        unset($emp);
    }

    if (isset($state['attendance']) && is_array($state['attendance'])) {
        foreach ($state['attendance'] as &$att) {
            if (!is_array($att)) continue;
            $attId = (string)($att['id'] ?? '');
            if (!empty($att['photoIn']) && is_string($att['photoIn'])) {
                $att['photoIn'] = hris_extract_media_value($pdo, $cfg, $att['photoIn'], 'absensi', 'attendance', $attId);
            }
            if (!empty($att['photoOut']) && is_string($att['photoOut'])) {
                $att['photoOut'] = hris_extract_media_value($pdo, $cfg, $att['photoOut'], 'absensi', 'attendance', $attId);
            }
            if (isset($att['archivedEvidence']) && is_array($att['archivedEvidence'])) {
                if (!empty($att['archivedEvidence']['photoIn']) && is_string($att['archivedEvidence']['photoIn'])) {
                    $att['archivedEvidence']['photoIn'] = hris_extract_media_value(
                        $pdo, $cfg, $att['archivedEvidence']['photoIn'], 'absensi', 'attendance', $attId
                    );
                }
                if (!empty($att['archivedEvidence']['photoOut']) && is_string($att['archivedEvidence']['photoOut'])) {
                    $att['archivedEvidence']['photoOut'] = hris_extract_media_value(
                        $pdo, $cfg, $att['archivedEvidence']['photoOut'], 'absensi', 'attendance', $attId
                    );
                }
            }
        }
        unset($att);
    }

    if (isset($state['financeTransactions']) && is_array($state['financeTransactions'])) {
        foreach ($state['financeTransactions'] as &$tx) {
            if (is_array($tx) && !empty($tx['attachmentDataUrl']) && is_string($tx['attachmentDataUrl'])) {
                $tx['attachmentDataUrl'] = hris_extract_media_value(
                    $pdo, $cfg, $tx['attachmentDataUrl'], 'keuangan', 'finance_tx', (string)($tx['id'] ?? '')
                );
            }
        }
        unset($tx);
    }

    if (isset($state['invoicePayments']) && is_array($state['invoicePayments'])) {
        foreach ($state['invoicePayments'] as &$pay) {
            if (is_array($pay) && !empty($pay['attachmentDataUrl']) && is_string($pay['attachmentDataUrl'])) {
                $pay['attachmentDataUrl'] = hris_extract_media_value(
                    $pdo, $cfg, $pay['attachmentDataUrl'], 'keuangan', 'invoice_payment', (string)($pay['id'] ?? '')
                );
            }
        }
        unset($pay);
    }

    // Sapu rekursif untuk memastikan tidak ada data URL / signed URL tersisa di field lain mana pun
    $sweep = static function ($node) use (&$sweep, $pdo, $cfg) {
        if (is_string($node)) {
            if (str_starts_with($node, 'data:image/') || str_starts_with($node, 'data:application/pdf') || str_contains($node, 'media.php?')) {
                return hris_extract_media_value($pdo, $cfg, $node, 'dokumen', null, null);
            }
            return $node;
        }
        if (is_array($node)) {
            foreach ($node as $k => $v) {
                $node[$k] = $sweep($v);
            }
        }
        return $node;
    };

    return $sweep($state);
}

/**
 * Mengubah referensi `media://...` dari database menjadi URL bertanda tangan HMAC
 * (`./api/media.php?f=...&exp=...&sig=...`) saat dikirim ke browser pengguna terautentikasi.
 */
function hris_hydrate_state_media_urls(array $cfg, array $state): array
{
    $ttlSeconds = max(1, (int)($cfg['session_ttl_hours'] ?? 24)) * 3600;
    $hydrate = static function ($node) use (&$hydrate, $cfg, $ttlSeconds) {
        if (is_string($node) && str_starts_with($node, HRIS_MEDIA_PREFIX)) {
            $rel = substr($node, strlen(HRIS_MEDIA_PREFIX));
            if (hris_is_valid_storage_path($rel)) {
                return hris_sign_media_url($cfg, $rel, $ttlSeconds);
            }
            return '';
        }
        if (is_array($node)) {
            foreach ($node as $k => $v) {
                $node[$k] = $hydrate($v);
            }
        }
        return $node;
    };
    return $hydrate($state);
}
