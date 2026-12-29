<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';

$cfg = load_hris_config();
apply_api_headers($cfg);

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    send_json(405, ['ok' => false, 'error' => 'Method not allowed.']);
}

$pdo = get_pdo($cfg);

try {
    $staffCount = (int)$pdo->query('SELECT COUNT(*) FROM staff_accounts')->fetchColumn();
    $snapExists = (int)$pdo->query('SELECT COUNT(*) FROM app_state_snapshots WHERE id = 1')->fetchColumn();
    send_json(200, [
        'ok' => true,
        'mode' => 'mysql',
        'database' => 'connected',
        'initialized' => $staffCount > 0,
        'hasSnapshot' => $snapExists > 0,
    ]);
} catch (Throwable $e) {
    error_log('[HRIS HEALTH ERROR] ' . $e->getMessage());
    send_json(500, [
        'ok' => false,
        'error' => 'Tabel database belum lengkap. Pastikan file schema_hris_mysql.sql sudah diimpor ke MySQL.',
    ]);
}
