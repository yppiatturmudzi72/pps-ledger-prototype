<?php
declare(strict_types=1);

/**
 * Helper koneksi PDO MySQL & autentikasi token sesi server-side.
 * File ini diblokir dari akses langsung browser oleh api/.htaccess.
 */

function load_hris_config(): array
{
    $configPath = __DIR__ . '/config.php';
    if (!is_file($configPath)) {
        send_json(503, [
            'ok' => false,
            'error' => 'Konfigurasi database belum dibuat. Salin api/config.example.php menjadi api/config.php lalu isi kredensial MySQL Anda.',
        ]);
    }
    $cfg = require $configPath;
    if (!is_array($cfg)) {
        send_json(500, ['ok' => false, 'error' => 'Format api/config.php tidak valid.']);
    }
    return $cfg;
}

function apply_api_headers(?array $cfg = null): void
{
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('X-Content-Type-Options: nosniff');

    $allowedOrigin = is_array($cfg) ? trim((string)($cfg['allowed_origin'] ?? '')) : '';
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($allowedOrigin !== '' && $origin !== '' && hash_equals($allowedOrigin, $origin)) {
        header('Access-Control-Allow-Origin: ' . $allowedOrigin);
        header('Vary: Origin');
        header('Access-Control-Allow-Headers: Content-Type, Authorization');
        header('Access-Control-Allow-Methods: GET, POST, PUT, OPTIONS');
    }

    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

function send_json(int $status, array $payload): never
{
    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
        header('X-Content-Type-Options: nosniff');
    }
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function get_pdo(array $cfg): PDO
{
    $host = (string)($cfg['db_host'] ?? '127.0.0.1');
    $port = (string)($cfg['db_port'] ?? '3306');
    $name = (string)($cfg['db_name'] ?? '');
    $user = (string)($cfg['db_user'] ?? '');
    $pass = (string)($cfg['db_pass'] ?? '');

    if ($name === '' || $name === 'GANTI_NAMA_DATABASE_CPANEL') {
        send_json(503, [
            'ok' => false,
            'error' => 'Kredensial database pada api/config.php belum diisi.',
        ]);
    }

    $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $host, $port, $name);
    try {
        return new PDO($dsn, $user, $pass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    } catch (Throwable $e) {
        error_log('[HRIS DB ERROR] ' . $e->getMessage());
        send_json(500, [
            'ok' => false,
            'error' => 'Tidak dapat terhubung ke database MySQL. Periksa kredensial pada api/config.php.',
        ]);
    }
}

function read_json_body(int $maxBytes = 26214400): array
{
    $len = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($len > $maxBytes) {
        send_json(413, ['ok' => false, 'error' => 'Ukuran data melebihi batas maksimal 25 MB.']);
    }
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    if (strlen($raw) > $maxBytes) {
        send_json(413, ['ok' => false, 'error' => 'Ukuran data melebihi batas maksimal 25 MB.']);
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        send_json(400, ['ok' => false, 'error' => 'Format JSON tidak valid.']);
    }
    return $decoded;
}

function extract_bearer_token(): ?string
{
    $header = $_SERVER['HTTP_AUTHORIZATION']
        ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
        ?? '';

    if ($header === '' && function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) {
            if (strtolower((string)$k) === 'authorization') {
                $header = (string)$v;
                break;
            }
        }
    }

    if (preg_match('/^Bearer\s+([A-Za-z0-9._\-]{32,256})$/', trim($header), $m)) {
        return $m[1];
    }
    return null;
}

function issue_session_token(PDO $pdo, array $sessionUser, int $ttlHours = 24): string
{
    $rawToken = bin2hex(random_bytes(32));
    $tokenHash = hash('sha256', $rawToken);
    $expiresAt = gmdate('Y-m-d H:i:s', time() + max(1, $ttlHours) * 3600);

    // Bersihkan sesi kedaluwarsa secara berkala
    $pdo->exec('DELETE FROM api_sessions WHERE expires_at < UTC_TIMESTAMP()');

    $stmt = $pdo->prepare(
        'INSERT INTO api_sessions (token_hash, user_id, user_role, username, display_name, user_payload_json, expires_at)
         VALUES (:token_hash, :user_id, :user_role, :username, :display_name, :payload, :expires_at)'
    );
    $stmt->execute([
        ':token_hash' => $tokenHash,
        ':user_id' => (string)$sessionUser['id'],
        ':user_role' => (string)$sessionUser['role'],
        ':username' => (string)$sessionUser['username'],
        ':display_name' => (string)$sessionUser['name'],
        ':payload' => json_encode($sessionUser, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        ':expires_at' => $expiresAt,
    ]);

    return $rawToken;
}

function require_auth_session(PDO $pdo): array
{
    $token = extract_bearer_token();
    if ($token === null) {
        send_json(401, ['ok' => false, 'error' => 'Sesi login tidak ditemukan. Silakan masuk kembali.']);
    }

    $tokenHash = hash('sha256', $token);
    $stmt = $pdo->prepare(
        'SELECT token_hash, user_id, user_role, username, display_name, user_payload_json, expires_at
         FROM api_sessions
         WHERE token_hash = :hash AND expires_at > UTC_TIMESTAMP()
         LIMIT 1'
    );
    $stmt->execute([':hash' => $tokenHash]);
    $row = $stmt->fetch();

    if (!$row) {
        send_json(401, ['ok' => false, 'error' => 'Sesi login sudah berakhir atau tidak valid.']);
    }

    $payload = json_decode((string)$row['user_payload_json'], true);
    if (!is_array($payload)) {
        send_json(401, ['ok' => false, 'error' => 'Data sesi tidak valid.']);
    }

    return [
        'tokenHash' => (string)$row['token_hash'],
        'user' => $payload,
    ];
}
