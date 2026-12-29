<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';

$cfg = load_hris_config();
apply_api_headers($cfg);
$pdo = get_pdo($cfg);

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$ttlHours = (int)($cfg['session_ttl_hours'] ?? 24);

if ($method === 'GET') {
    $auth = require_auth_session($pdo);
    send_json(200, ['ok' => true, 'user' => $auth['user']]);
}

if ($method !== 'POST') {
    send_json(405, ['ok' => false, 'error' => 'Method not allowed.']);
}

$body = read_json_body(65536);
$action = trim((string)($body['action'] ?? 'login'));

if ($action === 'logout') {
    $token = extract_bearer_token();
    if ($token !== null) {
        $stmt = $pdo->prepare('DELETE FROM api_sessions WHERE token_hash = :hash');
        $stmt->execute([':hash' => hash('sha256', $token)]);
    }
    send_json(200, ['ok' => true]);
}

/**
 * First-run bootstrap: membuat akun Admin Perusahaan pertama kali jika tabel staff_accounts masih kosong.
 * Terkunci permanen setelah minimal 1 akun Admin terdaftar.
 */
if ($action === 'bootstrap') {
    $count = (int)$pdo->query('SELECT COUNT(*) FROM staff_accounts')->fetchColumn();
    if ($count > 0) {
        send_json(409, ['ok' => false, 'error' => 'Admin Perusahaan sudah terdaftar. Silakan masuk melalui halaman login.']);
    }

    $username = preg_replace('/\D+/', '', (string)($body['username'] ?? ''));
    $password = (string)($body['password'] ?? '');
    $nama = trim((string)($body['nama'] ?? 'Admin Perusahaan'));

    if (!preg_match('/^\d{16}$/', $username)) {
        send_json(400, ['ok' => false, 'error' => 'NIK Admin wajib tepat 16 digit angka.']);
    }
    if (strlen(trim($password)) < 5) {
        send_json(400, ['ok' => false, 'error' => 'Password Admin minimal 5 karakter.']);
    }
    if ($nama === '') {
        $nama = 'Admin Perusahaan';
    }

    $hash = password_hash($password, PASSWORD_BCRYPT);
    $stmt = $pdo->prepare(
        'INSERT INTO staff_accounts (id, username, password_hash, nama, jabatan, no_hp, role, active, is_system_default)
         VALUES (:id, :username, :password_hash, :nama, :jabatan, :no_hp, :role, 1, 1)'
    );
    $stmt->execute([
        ':id' => 'usr-super',
        ':username' => $username,
        ':password_hash' => $hash,
        ':nama' => $nama,
        ':jabatan' => 'Admin Perusahaan',
        ':no_hp' => '',
        ':role' => 'super_admin',
    ]);

    $sessionUser = [
        'id' => 'usr-super',
        'username' => $username,
        'name' => $nama,
        'role' => 'super_admin',
        'roleLabel' => 'Admin Perusahaan',
        'jabatan' => 'Admin Perusahaan',
        'scopeLabel' => 'Semua Lokasi',
    ];
    $token = issue_session_token($pdo, $sessionUser, $ttlHours);
    send_json(201, ['ok' => true, 'token' => $token, 'user' => $sessionUser]);
}

if ($action !== 'login') {
    send_json(400, ['ok' => false, 'error' => 'Aksi autentikasi tidak dikenal.']);
}

$username = trim((string)($body['username'] ?? ''));
$password = (string)($body['password'] ?? '');
$mode = trim((string)($body['mode'] ?? 'nik'));

if ($username === '' || $password === '') {
    send_json(400, ['ok' => false, 'error' => 'Username/NIK dan password wajib diisi.']);
}

$roleLabels = [
    'super_admin' => 'Admin Perusahaan',
    'hr_admin' => 'HR & Operasional',
    'korlap' => 'Supervisor / Korlap',
    'finance' => 'Finance & Billing',
];

// 1. Login PIC Mitra
if ($mode === 'mitra') {
    $stmt = $pdo->prepare('SELECT * FROM mitra_accounts WHERE LOWER(username) = LOWER(:u) LIMIT 1');
    $stmt->execute([':u' => $username]);
    $mitra = $stmt->fetch();
    if (!$mitra || !(int)$mitra['active'] || !password_verify($password, (string)$mitra['password_hash'])) {
        send_json(401, ['ok' => false, 'error' => 'Username atau password PIC Mitra salah / akun nonaktif.']);
    }

    $sessionUser = [
        'id' => (string)$mitra['id'],
        'username' => (string)$mitra['username'],
        'name' => (string)$mitra['nama_pic'],
        'role' => 'mitra',
        'roleLabel' => 'PIC Mitra',
        'jabatan' => (string)($mitra['jabatan'] ?? ''),
        'scopeLabel' => 'Portal Mitra',
        'lokasiId' => (string)($mitra['lokasi_id'] ?? ''),
    ];
    $token = issue_session_token($pdo, $sessionUser, $ttlHours);
    send_json(200, ['ok' => true, 'token' => $token, 'user' => $sessionUser]);
}

// 2. Login Staff Dashboard (berdasarkan NIK 16 digit)
$stmtStaff = $pdo->prepare('SELECT * FROM staff_accounts WHERE username = :u LIMIT 1');
$stmtStaff->execute([':u' => $username]);
$staff = $stmtStaff->fetch();

if ($staff) {
    if (!(int)$staff['active']) {
        send_json(403, ['ok' => false, 'error' => 'Akun staff ini sedang dinonaktifkan oleh Admin.']);
    }
    if (!password_verify($password, (string)$staff['password_hash'])) {
        send_json(401, ['ok' => false, 'error' => 'NIK atau password tidak sesuai.']);
    }

    $lokasiIds = json_decode((string)($staff['lokasi_ids_json'] ?? '[]'), true);
    $permissions = json_decode((string)($staff['custom_permissions_json'] ?? 'null'), true);
    $role = (string)$staff['role'];

    $sessionUser = [
        'id' => (string)$staff['id'],
        'username' => (string)$staff['username'],
        'name' => (string)$staff['nama'],
        'role' => $role,
        'roleLabel' => $roleLabels[$role] ?? 'Staff',
        'jabatan' => (string)$staff['jabatan'],
        'scopeLabel' => empty($lokasiIds) ? 'Semua Lokasi' : count($lokasiIds) . ' Lokasi',
    ];
    if (is_array($lokasiIds) && count($lokasiIds) > 0) {
        $sessionUser['lokasiIds'] = $lokasiIds;
        $sessionUser['lokasiId'] = (string)$lokasiIds[0];
    }
    if (is_array($permissions)) {
        $sessionUser['permissions'] = $permissions;
    }
    if (!empty($staff['linked_employee_id'])) {
        $sessionUser['karyawanId'] = (string)$staff['linked_employee_id'];
    }

    $token = issue_session_token($pdo, $sessionUser, $ttlHours);
    send_json(200, ['ok' => true, 'token' => $token, 'user' => $sessionUser]);
}

// 3. Login Karyawan (berdasarkan NIK 16 digit)
$stmtEmp = $pdo->prepare('SELECT * FROM employees WHERE nik = :nik LIMIT 1');
$stmtEmp->execute([':nik' => $username]);
$emp = $stmtEmp->fetch();

if ($emp && password_verify($password, (string)$emp['password_hash'])) {
    $status = (string)$emp['status'];
    if ($status === 'Menunggu ACC') {
        send_json(403, ['ok' => false, 'error' => 'Pendaftaran Anda masih menunggu persetujuan (ACC) Admin.']);
    }
    if ($status === 'Ditolak' || $status === 'Resign' || $status === 'Nonaktif') {
        send_json(403, ['ok' => false, 'error' => 'Akun karyawan berstatus ' . $status . ' dan tidak dapat login.']);
    }

    $sessionUser = [
        'id' => (string)$emp['id'],
        'username' => (string)$emp['nik'],
        'name' => (string)$emp['nama'],
        'role' => 'employee',
        'roleLabel' => 'Karyawan',
        'scopeLabel' => 'Portal Karyawan',
        'lokasiId' => (string)($emp['lokasi_id'] ?? ''),
        'karyawanId' => (string)$emp['id'],
    ];
    $token = issue_session_token($pdo, $sessionUser, $ttlHours);
    send_json(200, ['ok' => true, 'token' => $token, 'user' => $sessionUser]);
}

send_json(401, ['ok' => false, 'error' => 'NIK atau password tidak ditemukan.']);
