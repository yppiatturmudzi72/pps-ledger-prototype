<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/media_lib.php';

$cfg = load_hris_config();
apply_api_headers($cfg);
$pdo = get_pdo($cfg);

$auth = require_auth_session($pdo);
$sessionUser = $auth['user'];
$role = (string)($sessionUser['role'] ?? 'employee');
$isManagement = in_array($role, ['super_admin', 'hr_admin', 'korlap', 'finance'], true);
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

const REDACTED_MARKER = '__HRIS_HASHED_ON_SERVER__';

function sanitize_state_for_client(array $state): array
{
    unset($state['session']);

    if (isset($state['settings']) && is_array($state['settings'])) {
        unset($state['settings']['accountPasswords']);
    }
    if (isset($state['staffAccounts']) && is_array($state['staffAccounts'])) {
        foreach ($state['staffAccounts'] as &$acc) {
            if (is_array($acc)) {
                $acc['password'] = REDACTED_MARKER;
            }
        }
        unset($acc);
    }
    if (isset($state['employees']) && is_array($state['employees'])) {
        foreach ($state['employees'] as &$emp) {
            if (is_array($emp)) {
                $emp['password'] = REDACTED_MARKER;
            }
        }
        unset($emp);
    }
    if (isset($state['mitraAccounts']) && is_array($state['mitraAccounts'])) {
        foreach ($state['mitraAccounts'] as &$m) {
            if (is_array($m)) {
                $m['password'] = REDACTED_MARKER;
            }
        }
        unset($m);
    }

    return $state;
}

function hash_if_new_password(string $incoming, ?string $existingHash): string
{
    if ($incoming === '' || $incoming === REDACTED_MARKER) {
        return $existingHash ?: password_hash(bin2hex(random_bytes(16)), PASSWORD_BCRYPT);
    }
    if (str_starts_with($incoming, '$2y$') || str_starts_with($incoming, '$2a$')) {
        return $incoming;
    }
    return password_hash($incoming, PASSWORD_BCRYPT);
}

function sync_relational_tables(PDO $pdo, array $state, bool $isManagement): void
{
    if (!$isManagement) {
        if (isset($state['attendance']) && is_array($state['attendance'])) {
            $pdo->exec('DELETE FROM attendance_records');
            $stmt = $pdo->prepare(
                'INSERT INTO attendance_records
                    (id, karyawan_id, lokasi_id, tanggal, status, durasi_jam, nominal_upah, nominal_pokok,
                     nominal_lembur, nominal_denda_telat, overtime_hours, overtime_approved, late_minutes,
                     early_out_minutes, shift_id, shift_nama, work_rule_id, metode, jam_masuk, jam_pulang,
                     jarak_meter, gps_status, catatan, diinput_oleh, photo_in_path, photo_out_path)
                 VALUES
                    (:id, :karyawan_id, :lokasi_id, :tanggal, :status, :durasi_jam, :nominal_upah, :nominal_pokok,
                     :nominal_lembur, :nominal_denda_telat, :overtime_hours, :overtime_approved, :late_minutes,
                     :early_out_minutes, :shift_id, :shift_nama, :work_rule_id, :metode, :jam_masuk, :jam_pulang,
                     :jarak_meter, :gps_status, :catatan, :diinput_oleh, :photo_in_path, :photo_out_path)'
            );
            foreach ($state['attendance'] as $a) {
                if (!is_array($a) || empty($a['id']) || empty($a['karyawanId']) || empty($a['tanggal'])) continue;
                $stmt->execute([
                    ':id' => (string)$a['id'],
                    ':karyawan_id' => (string)$a['karyawanId'],
                    ':lokasi_id' => $a['lokasiId'] ?? null,
                    ':tanggal' => (string)$a['tanggal'],
                    ':status' => (string)($a['status'] ?? ''),
                    ':durasi_jam' => (float)($a['durasiJam'] ?? 0),
                    ':nominal_upah' => (int)($a['nominalUpah'] ?? 0),
                    ':nominal_pokok' => (int)($a['nominalPokok'] ?? ($a['nominalUpah'] ?? 0)),
                    ':nominal_lembur' => (int)($a['nominalLembur'] ?? 0),
                    ':nominal_denda_telat' => (int)($a['nominalDendaTelat'] ?? 0),
                    ':overtime_hours' => (float)($a['overtimeHours'] ?? 0),
                    ':overtime_approved' => !empty($a['overtimeApproved']) ? 1 : 0,
                    ':late_minutes' => (int)($a['lateMinutes'] ?? 0),
                    ':early_out_minutes' => (int)($a['earlyOutMinutes'] ?? 0),
                    ':shift_id' => $a['shiftId'] ?? null,
                    ':shift_nama' => $a['shiftNama'] ?? null,
                    ':work_rule_id' => $a['workRuleId'] ?? null,
                    ':metode' => $a['metode'] ?? 'Admin',
                    ':jam_masuk' => $a['jamMasuk'] ?? null,
                    ':jam_pulang' => $a['jamPulang'] ?? null,
                    ':jarak_meter' => isset($a['jarakMeter']) ? (int)$a['jarakMeter'] : null,
                    ':gps_status' => $a['gpsStatus'] ?? null,
                    ':catatan' => $a['catatan'] ?? null,
                    ':diinput_oleh' => $a['diinputOleh'] ?? null,
                    ':photo_in_path' => is_string($a['photoIn'] ?? null) ? substr($a['photoIn'], 0, 255) : null,
                    ':photo_out_path' => is_string($a['photoOut'] ?? null) ? substr($a['photoOut'], 0, 255) : null,
                ]);
            }
        }
        return;
    }

    // 1. Company Settings
    if (isset($state['settings']) && is_array($state['settings'])) {
        $s = $state['settings'];
        $stmt = $pdo->prepare(
            'INSERT INTO company_settings
                (id, company_name, company_logo, company_address, company_city, company_phone, company_email,
                 company_npwp, is_pkp, invoice_bank_name, invoice_bank_account, invoice_bank_holder,
                 business_mode, koperasi_open_day, koperasi_close_day, weekdays_only, override_mode,
                 limit_percent, limit_basis, max_loan_nominal, loan_interest_percent, max_loan_tenor_months,
                 default_annual_leave_quota, pph21_enabled, pph21_method, min_loan, loan_step,
                 flat_admin_fee, payroll_locked, payroll_locked_by, payroll_locked_at, extra_config_json)
             VALUES
                (1, :company_name, :company_logo, :company_address, :company_city, :company_phone, :company_email,
                 :company_npwp, :is_pkp, :invoice_bank_name, :invoice_bank_account, :invoice_bank_holder,
                 :business_mode, :koperasi_open_day, :koperasi_close_day, :weekdays_only, :override_mode,
                 :limit_percent, :limit_basis, :max_loan_nominal, :loan_interest_percent, :max_loan_tenor_months,
                 :default_annual_leave_quota, :pph21_enabled, :pph21_method, :min_loan, :loan_step,
                 :flat_admin_fee, :payroll_locked, :payroll_locked_by, :payroll_locked_at, :extra_config_json)
             ON DUPLICATE KEY UPDATE
                company_name = VALUES(company_name),
                company_logo = VALUES(company_logo),
                company_address = VALUES(company_address),
                company_city = VALUES(company_city),
                company_phone = VALUES(company_phone),
                company_email = VALUES(company_email),
                company_npwp = VALUES(company_npwp),
                is_pkp = VALUES(is_pkp),
                invoice_bank_name = VALUES(invoice_bank_name),
                invoice_bank_account = VALUES(invoice_bank_account),
                invoice_bank_holder = VALUES(invoice_bank_holder),
                business_mode = VALUES(business_mode),
                koperasi_open_day = VALUES(koperasi_open_day),
                koperasi_close_day = VALUES(koperasi_close_day),
                weekdays_only = VALUES(weekdays_only),
                override_mode = VALUES(override_mode),
                limit_percent = VALUES(limit_percent),
                limit_basis = VALUES(limit_basis),
                max_loan_nominal = VALUES(max_loan_nominal),
                loan_interest_percent = VALUES(loan_interest_percent),
                max_loan_tenor_months = VALUES(max_loan_tenor_months),
                default_annual_leave_quota = VALUES(default_annual_leave_quota),
                pph21_enabled = VALUES(pph21_enabled),
                pph21_method = VALUES(pph21_method),
                min_loan = VALUES(min_loan),
                loan_step = VALUES(loan_step),
                flat_admin_fee = VALUES(flat_admin_fee),
                payroll_locked = VALUES(payroll_locked),
                payroll_locked_by = VALUES(payroll_locked_by),
                payroll_locked_at = VALUES(payroll_locked_at),
                extra_config_json = VALUES(extra_config_json)'
        );
        $extraSettings = $s;
        unset($extraSettings['accountPasswords']);
        $stmt->execute([
            ':company_name' => (string)($s['companyName'] ?? 'PT ADHI GUNA LESTARI PERKASA'),
            ':company_logo' => $s['companyLogo'] ?? null,
            ':company_address' => $s['companyAddress'] ?? null,
            ':company_city' => $s['companyCity'] ?? null,
            ':company_phone' => $s['companyPhone'] ?? null,
            ':company_email' => $s['companyEmail'] ?? null,
            ':company_npwp' => $s['companyNpwp'] ?? null,
            ':is_pkp' => !empty($s['isPkp']) ? 1 : 0,
            ':invoice_bank_name' => $s['invoiceBankName'] ?? null,
            ':invoice_bank_account' => $s['invoiceBankAccount'] ?? null,
            ':invoice_bank_holder' => $s['invoiceBankHolder'] ?? null,
            ':business_mode' => in_array($s['businessMode'] ?? 'hybrid', ['direct', 'outsourcing', 'hybrid'], true) ? $s['businessMode'] : 'hybrid',
            ':koperasi_open_day' => (int)($s['koperasiOpenDay'] ?? 5),
            ':koperasi_close_day' => (int)($s['koperasiCloseDay'] ?? 25),
            ':weekdays_only' => !empty($s['weekdaysOnly']) ? 1 : 0,
            ':override_mode' => in_array($s['overrideMode'] ?? 'auto', ['auto', 'force_open', 'force_closed'], true) ? $s['overrideMode'] : 'auto',
            ':limit_percent' => (float)($s['limitPercent'] ?? 60),
            ':limit_basis' => ($s['limitBasis'] ?? 'gross') === 'net_before_kasbon' ? 'net_before_kasbon' : 'gross',
            ':max_loan_nominal' => (int)($s['maxLoanNominal'] ?? 0),
            ':loan_interest_percent' => (float)($s['loanInterestPercent'] ?? 0),
            ':max_loan_tenor_months' => (int)($s['maxLoanTenorMonths'] ?? 3),
            ':default_annual_leave_quota' => (int)($s['defaultAnnualLeaveQuota'] ?? 12),
            ':pph21_enabled' => !empty($s['pph21Enabled']) ? 1 : 0,
            ':pph21_method' => ($s['pph21Method'] ?? 'gross') === 'company_borne' ? 'company_borne' : 'gross',
            ':min_loan' => (int)($s['minLoan'] ?? 50000),
            ':loan_step' => (int)($s['loanStep'] ?? 50000),
            ':flat_admin_fee' => (int)($s['flatAdminFee'] ?? 0),
            ':payroll_locked' => !empty($s['payrollLocked']) ? 1 : 0,
            ':payroll_locked_by' => $s['payrollLockedBy'] ?? null,
            ':payroll_locked_at' => $s['payrollLockedAt'] ?? null,
            ':extra_config_json' => json_encode($extraSettings, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        ]);
    }

    // 2. Locations
    if (isset($state['locations']) && is_array($state['locations'])) {
        $pdo->exec('DELETE FROM locations');
        $stmt = $pdo->prepare(
            'INSERT INTO locations
                (id, kode, nama, alamat, lat, lng, radius_meters, rate_12h, jam_masuk, jam_pulang,
                 default_work_rule_id, grace_minutes, late_penalty_mode, late_penalty_per_minute,
                 late_penalty_block_minutes, late_penalty_per_block, early_out_penalty_enabled,
                 unit_type, shift_ids_json, ucc_config_json, active)
             VALUES
                (:id, :kode, :nama, :alamat, :lat, :lng, :radius_meters, :rate_12h, :jam_masuk, :jam_pulang,
                 :default_work_rule_id, :grace_minutes, :late_penalty_mode, :late_penalty_per_minute,
                 :late_penalty_block_minutes, :late_penalty_per_block, :early_out_penalty_enabled,
                 :unit_type, :shift_ids_json, :ucc_config_json, :active)'
        );
        foreach ($state['locations'] as $loc) {
            if (!is_array($loc) || empty($loc['id'])) continue;
            $stmt->execute([
                ':id' => (string)$loc['id'],
                ':kode' => (string)($loc['kode'] ?? ''),
                ':nama' => (string)($loc['nama'] ?? ''),
                ':alamat' => $loc['alamat'] ?? null,
                ':lat' => (float)($loc['lat'] ?? -6.9175),
                ':lng' => (float)($loc['lng'] ?? 107.6191),
                ':radius_meters' => (int)($loc['radiusMeters'] ?? 150),
                ':rate_12h' => (int)($loc['rate12h'] ?? 100000),
                ':jam_masuk' => (string)($loc['jamMasuk'] ?? '08:00'),
                ':jam_pulang' => (string)($loc['jamPulang'] ?? '16:00'),
                ':default_work_rule_id' => $loc['defaultWorkRuleId'] ?? null,
                ':grace_minutes' => (int)($loc['graceMinutes'] ?? 10),
                ':late_penalty_mode' => in_array($loc['latePenaltyMode'] ?? 'per_minute', ['none', 'per_minute', 'per_block'], true) ? $loc['latePenaltyMode'] : 'per_minute',
                ':late_penalty_per_minute' => (int)($loc['latePenaltyPerMinute'] ?? 500),
                ':late_penalty_block_minutes' => (int)($loc['latePenaltyBlockMinutes'] ?? 30),
                ':late_penalty_per_block' => (int)($loc['latePenaltyPerBlock'] ?? 15000),
                ':early_out_penalty_enabled' => !empty($loc['earlyOutPenaltyEnabled']) ? 1 : 0,
                ':unit_type' => ($loc['unitType'] ?? 'mitra') === 'internal' ? 'internal' : 'mitra',
                ':shift_ids_json' => json_encode($loc['shiftIds'] ?? [], JSON_UNESCAPED_UNICODE),
                ':ucc_config_json' => isset($loc['uccConfig']) ? json_encode($loc['uccConfig'], JSON_UNESCAPED_UNICODE) : null,
                ':active' => array_key_exists('active', $loc) ? (!empty($loc['active']) ? 1 : 0) : 1,
            ]);
        }
    }

    // 3. Staff Accounts (preserve existing bcrypt hashes if redacted)
    if (isset($state['staffAccounts']) && is_array($state['staffAccounts'])) {
        $existingStaffHashes = [];
        foreach ($pdo->query('SELECT id, password_hash FROM staff_accounts')->fetchAll() as $r) {
            $existingStaffHashes[(string)$r['id']] = (string)$r['password_hash'];
        }
        $pwOverrides = is_array($state['settings']['accountPasswords'] ?? null) ? $state['settings']['accountPasswords'] : [];

        $pdo->exec('DELETE FROM staff_accounts');
        $stmt = $pdo->prepare(
            'INSERT INTO staff_accounts
                (id, username, password_hash, nama, jabatan, no_hp, role, custom_permissions_json,
                 lokasi_ids_json, attendance_gps_mode, allowed_attendance_lokasi_ids_json,
                 linked_employee_id, photo_data, active, is_system_default)
             VALUES
                (:id, :username, :password_hash, :nama, :jabatan, :no_hp, :role, :custom_permissions_json,
                 :lokasi_ids_json, :attendance_gps_mode, :allowed_attendance_lokasi_ids_json,
                 :linked_employee_id, :photo_data, :active, :is_system_default)'
        );
        foreach ($state['staffAccounts'] as $acc) {
            if (!is_array($acc) || empty($acc['id']) || empty($acc['username'])) continue;
            $id = (string)$acc['id'];
            $rawPw = (string)($pwOverrides[$id] ?? ($acc['password'] ?? ''));
            $stmt->execute([
                ':id' => $id,
                ':username' => (string)$acc['username'],
                ':password_hash' => hash_if_new_password($rawPw, $existingStaffHashes[$id] ?? null),
                ':nama' => (string)($acc['nama'] ?? ''),
                ':jabatan' => (string)($acc['jabatan'] ?? ''),
                ':no_hp' => $acc['noHp'] ?? null,
                ':role' => in_array($acc['role'] ?? 'hr_admin', ['super_admin', 'hr_admin', 'korlap', 'finance'], true) ? $acc['role'] : 'hr_admin',
                ':custom_permissions_json' => isset($acc['customPermissions']) ? json_encode($acc['customPermissions']) : null,
                ':lokasi_ids_json' => isset($acc['lokasiIds']) ? json_encode($acc['lokasiIds']) : null,
                ':attendance_gps_mode' => in_array($acc['attendanceGpsMode'] ?? 'locked', ['locked', 'multi', 'mobile'], true) ? $acc['attendanceGpsMode'] : 'locked',
                ':allowed_attendance_lokasi_ids_json' => isset($acc['allowedAttendanceLokasiIds']) ? json_encode($acc['allowedAttendanceLokasiIds']) : null,
                ':linked_employee_id' => $acc['linkedEmployeeId'] ?? null,
                ':photo_data' => $acc['photo'] ?? null,
                ':active' => array_key_exists('active', $acc) ? (!empty($acc['active']) ? 1 : 0) : 1,
                ':is_system_default' => !empty($acc['isSystemDefault']) ? 1 : 0,
            ]);
        }
    }

    // 4. Mitra Accounts
    if (isset($state['mitraAccounts']) && is_array($state['mitraAccounts'])) {
        $existingMitraHashes = [];
        foreach ($pdo->query('SELECT id, password_hash FROM mitra_accounts')->fetchAll() as $r) {
            $existingMitraHashes[(string)$r['id']] = (string)$r['password_hash'];
        }
        $pdo->exec('DELETE FROM mitra_accounts');
        $stmt = $pdo->prepare(
            'INSERT INTO mitra_accounts (id, username, password_hash, nama_pic, jabatan, lokasi_id, photo_data, active)
             VALUES (:id, :username, :password_hash, :nama_pic, :jabatan, :lokasi_id, :photo_data, :active)'
        );
        foreach ($state['mitraAccounts'] as $m) {
            if (!is_array($m) || empty($m['id']) || empty($m['username'])) continue;
            $id = (string)$m['id'];
            $stmt->execute([
                ':id' => $id,
                ':username' => (string)$m['username'],
                ':password_hash' => hash_if_new_password((string)($m['password'] ?? ''), $existingMitraHashes[$id] ?? null),
                ':nama_pic' => (string)($m['namaPic'] ?? ''),
                ':jabatan' => $m['jabatan'] ?? null,
                ':lokasi_id' => $m['lokasiId'] ?? null,
                ':photo_data' => $m['photo'] ?? null,
                ':active' => array_key_exists('active', $m) ? (!empty($m['active']) ? 1 : 0) : 1,
            ]);
        }
    }

    // 5. Employees
    if (isset($state['employees']) && is_array($state['employees'])) {
        $existingEmpHashes = [];
        foreach ($pdo->query('SELECT id, password_hash FROM employees')->fetchAll() as $r) {
            $existingEmpHashes[(string)$r['id']] = (string)$r['password_hash'];
        }
        $pdo->exec('DELETE FROM employees');
        $stmt = $pdo->prepare(
            'INSERT INTO employees
                (id, no_id, nik, no_kk, nama, tempat_lahir, tgl_lahir, jenis_kelamin, agama, alamat, no_hp, email,
                 pendidikan, ibu_kandung, ptkp_status, tgl_join, tgl_keluar, status_reason, lokasi_id, bagian, jabatan,
                 is_internal_staff, staff_account_id, work_rule_id, default_shift_id, salary_structure_id,
                 contract_type, contract_number, contract_start_date, contract_end_date, annual_leave_quota,
                 bank, no_rek, nama_rek, bpjs_tk_segment, bpjs_tk_number, bpjs_kes_status, bpjs_kes_number,
                 shirt_size, status, password_hash, photo_path, ktp_path, cv_path, staff_salary_package_json)
             VALUES
                (:id, :no_id, :nik, :no_kk, :nama, :tempat_lahir, :tgl_lahir, :jenis_kelamin, :agama, :alamat, :no_hp, :email,
                 :pendidikan, :ibu_kandung, :ptkp_status, :tgl_join, :tgl_keluar, :status_reason, :lokasi_id, :bagian, :jabatan,
                 :is_internal_staff, :staff_account_id, :work_rule_id, :default_shift_id, :salary_structure_id,
                 :contract_type, :contract_number, :contract_start_date, :contract_end_date, :annual_leave_quota,
                 :bank, :no_rek, :nama_rek, :bpjs_tk_segment, :bpjs_tk_number, :bpjs_kes_status, :bpjs_kes_number,
                 :shirt_size, :status, :password_hash, :photo_path, :ktp_path, :cv_path, :staff_salary_package_json)'
        );
        $validStatuses = ['Aktif', 'Cuti', 'Resign', 'Nonaktif', 'Menunggu ACC', 'Ditolak'];
        foreach ($state['employees'] as $e) {
            if (!is_array($e) || empty($e['id'])) continue;
            $id = (string)$e['id'];
            $dateOrNull = static fn($v) => (is_string($v) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) ? $v : null;
            $stmt->execute([
                ':id' => $id,
                ':no_id' => $e['noId'] ?? null,
                ':nik' => (string)($e['nik'] ?? ''),
                ':no_kk' => $e['noKk'] ?? null,
                ':nama' => (string)($e['nama'] ?? ''),
                ':tempat_lahir' => $e['tempatLahir'] ?? null,
                ':tgl_lahir' => $dateOrNull($e['tglLahir'] ?? null),
                ':jenis_kelamin' => in_array($e['jenisKelamin'] ?? '', ['L', 'P'], true) ? $e['jenisKelamin'] : null,
                ':agama' => $e['agama'] ?? null,
                ':alamat' => $e['alamat'] ?? null,
                ':no_hp' => $e['noHp'] ?? null,
                ':email' => $e['email'] ?? null,
                ':pendidikan' => $e['pendidikan'] ?? null,
                ':ibu_kandung' => $e['ibuKandung'] ?? null,
                ':ptkp_status' => (string)($e['ptkpStatus'] ?? 'TK/0'),
                ':tgl_join' => $dateOrNull($e['tglJoin'] ?? null),
                ':tgl_keluar' => $dateOrNull($e['tglKeluar'] ?? null),
                ':status_reason' => $e['statusReason'] ?? null,
                ':lokasi_id' => $e['lokasiId'] ?? null,
                ':bagian' => $e['bagian'] ?? null,
                ':jabatan' => $e['jabatan'] ?? null,
                ':is_internal_staff' => !empty($e['isInternalStaff']) ? 1 : 0,
                ':staff_account_id' => $e['staffAccountId'] ?? null,
                ':work_rule_id' => $e['workRuleId'] ?? null,
                ':default_shift_id' => $e['defaultShiftId'] ?? null,
                ':salary_structure_id' => $e['salaryStructureId'] ?? null,
                ':contract_type' => $e['contractType'] ?? 'PKWT',
                ':contract_number' => $e['contractNumber'] ?? null,
                ':contract_start_date' => $dateOrNull($e['contractStartDate'] ?? null),
                ':contract_end_date' => $dateOrNull($e['contractEndDate'] ?? null),
                ':annual_leave_quota' => (int)($e['annualLeaveQuota'] ?? 12),
                ':bank' => $e['bank'] ?? null,
                ':no_rek' => $e['noRek'] ?? null,
                ':nama_rek' => $e['namaRek'] ?? null,
                ':bpjs_tk_segment' => $e['bpjsTkSegment'] ?? 'none',
                ':bpjs_tk_number' => $e['bpjsTkNumber'] ?? null,
                ':bpjs_kes_status' => $e['bpjsKesStatus'] ?? 'none',
                ':bpjs_kes_number' => $e['bpjsKesNumber'] ?? null,
                ':shirt_size' => $e['shirtSize'] ?? null,
                ':status' => in_array($e['status'] ?? 'Aktif', $validStatuses, true) ? $e['status'] : 'Aktif',
                ':password_hash' => hash_if_new_password((string)($e['password'] ?? ''), $existingEmpHashes[$id] ?? null),
                ':photo_path' => is_string($e['photo'] ?? null) ? substr($e['photo'], 0, 255) : null,
                ':ktp_path' => is_string($e['ktpDataUrl'] ?? null) ? substr($e['ktpDataUrl'], 0, 255) : null,
                ':cv_path' => is_string($e['cvDataUrl'] ?? null) ? substr($e['cvDataUrl'], 0, 255) : null,
                ':staff_salary_package_json' => isset($e['staffSalaryPackage']) ? json_encode($e['staffSalaryPackage'], JSON_UNESCAPED_UNICODE) : null,
            ]);
        }
    }

    // 6. Attendance Records
    if (isset($state['attendance']) && is_array($state['attendance'])) {
        $pdo->exec('DELETE FROM attendance_records');
        $stmt = $pdo->prepare(
            'INSERT INTO attendance_records
                (id, karyawan_id, lokasi_id, tanggal, status, durasi_jam, nominal_upah, nominal_pokok,
                 nominal_lembur, nominal_denda_telat, overtime_hours, overtime_approved, late_minutes,
                 early_out_minutes, shift_id, shift_nama, work_rule_id, metode, jam_masuk, jam_pulang,
                 jarak_meter, gps_status, catatan, diinput_oleh, photo_in_path, photo_out_path)
             VALUES
                (:id, :karyawan_id, :lokasi_id, :tanggal, :status, :durasi_jam, :nominal_upah, :nominal_pokok,
                 :nominal_lembur, :nominal_denda_telat, :overtime_hours, :overtime_approved, :late_minutes,
                 :early_out_minutes, :shift_id, :shift_nama, :work_rule_id, :metode, :jam_masuk, :jam_pulang,
                 :jarak_meter, :gps_status, :catatan, :diinput_oleh, :photo_in_path, :photo_out_path)'
        );
        foreach ($state['attendance'] as $a) {
            if (!is_array($a) || empty($a['id']) || empty($a['karyawanId']) || empty($a['tanggal'])) continue;
            $stmt->execute([
                ':id' => (string)$a['id'],
                ':karyawan_id' => (string)$a['karyawanId'],
                ':lokasi_id' => $a['lokasiId'] ?? null,
                ':tanggal' => (string)$a['tanggal'],
                ':status' => (string)($a['status'] ?? ''),
                ':durasi_jam' => (float)($a['durasiJam'] ?? 0),
                ':nominal_upah' => (int)($a['nominalUpah'] ?? 0),
                ':nominal_pokok' => (int)($a['nominalPokok'] ?? ($a['nominalUpah'] ?? 0)),
                ':nominal_lembur' => (int)($a['nominalLembur'] ?? 0),
                ':nominal_denda_telat' => (int)($a['nominalDendaTelat'] ?? 0),
                ':overtime_hours' => (float)($a['overtimeHours'] ?? 0),
                ':overtime_approved' => !empty($a['overtimeApproved']) ? 1 : 0,
                ':late_minutes' => (int)($a['lateMinutes'] ?? 0),
                ':early_out_minutes' => (int)($a['earlyOutMinutes'] ?? 0),
                ':shift_id' => $a['shiftId'] ?? null,
                ':shift_nama' => $a['shiftNama'] ?? null,
                ':work_rule_id' => $a['workRuleId'] ?? null,
                ':metode' => $a['metode'] ?? 'Admin',
                ':jam_masuk' => $a['jamMasuk'] ?? null,
                ':jam_pulang' => $a['jamPulang'] ?? null,
                ':jarak_meter' => isset($a['jarakMeter']) ? (int)$a['jarakMeter'] : null,
                ':gps_status' => $a['gpsStatus'] ?? null,
                ':catatan' => $a['catatan'] ?? null,
                ':diinput_oleh' => $a['diinputOleh'] ?? null,
                ':photo_in_path' => is_string($a['photoIn'] ?? null) ? substr($a['photoIn'], 0, 255) : null,
                ':photo_out_path' => is_string($a['photoOut'] ?? null) ? substr($a['photoOut'], 0, 255) : null,
            ]);
        }
    }

    // 7. Finance Accounts & Transactions
    if (isset($state['financeAccounts']) && is_array($state['financeAccounts'])) {
        $pdo->exec('DELETE FROM finance_accounts');
        $stmt = $pdo->prepare(
            'INSERT INTO finance_accounts (id, kode, nama, type, bank_name, account_number, account_holder, opening_balance, opening_date, active, notes)
             VALUES (:id, :kode, :nama, :type, :bank_name, :account_number, :account_holder, :opening_balance, :opening_date, :active, :notes)'
        );
        foreach ($state['financeAccounts'] as $acc) {
            if (!is_array($acc) || empty($acc['id'])) continue;
            $stmt->execute([
                ':id' => (string)$acc['id'],
                ':kode' => (string)($acc['kode'] ?? ''),
                ':nama' => (string)($acc['nama'] ?? ''),
                ':type' => in_array($acc['type'] ?? 'bank', ['bank', 'cash', 'ewallet'], true) ? $acc['type'] : 'bank',
                ':bank_name' => $acc['bankName'] ?? null,
                ':account_number' => $acc['accountNumber'] ?? null,
                ':account_holder' => $acc['accountHolder'] ?? null,
                ':opening_balance' => (int)($acc['openingBalance'] ?? 0),
                ':opening_date' => (isset($acc['openingDate']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$acc['openingDate'])) ? $acc['openingDate'] : null,
                ':active' => array_key_exists('active', $acc) ? (!empty($acc['active']) ? 1 : 0) : 1,
                ':notes' => $acc['notes'] ?? null,
            ]);
        }
    }

    if (isset($state['financeTransactions']) && is_array($state['financeTransactions'])) {
        $pdo->exec('DELETE FROM finance_transactions');
        $stmt = $pdo->prepare(
            'INSERT INTO finance_transactions
                (id, kode, tanggal, periode, kind, status, account_id, to_account_id, category_id,
                 lokasi_id, nominal, ppn_nominal, counterparty, description, source_type, source_id, created_by, attachment_path)
             VALUES
                (:id, :kode, :tanggal, :periode, :kind, :status, :account_id, :to_account_id, :category_id,
                 :lokasi_id, :nominal, :ppn_nominal, :counterparty, :description, :source_type, :source_id, :created_by, :attachment_path)'
        );
        foreach ($state['financeTransactions'] as $tx) {
            if (!is_array($tx) || empty($tx['id']) || empty($tx['tanggal'])) continue;
            $stmt->execute([
                ':id' => (string)$tx['id'],
                ':kode' => (string)($tx['kode'] ?? ''),
                ':tanggal' => (string)$tx['tanggal'],
                ':periode' => (string)($tx['periode'] ?? substr((string)$tx['tanggal'], 0, 7)),
                ':kind' => in_array($tx['kind'] ?? 'out', ['in', 'out', 'transfer', 'equity_in', 'equity_out'], true) ? $tx['kind'] : 'out',
                ':status' => (string)($tx['status'] ?? 'Draft'),
                ':account_id' => $tx['accountId'] ?? null,
                ':to_account_id' => $tx['toAccountId'] ?? null,
                ':category_id' => $tx['categoryId'] ?? null,
                ':lokasi_id' => $tx['lokasiId'] ?? null,
                ':nominal' => (int)($tx['nominal'] ?? 0),
                ':ppn_nominal' => (int)($tx['ppnNominal'] ?? 0),
                ':counterparty' => $tx['counterparty'] ?? null,
                ':description' => $tx['description'] ?? null,
                ':source_type' => $tx['sourceType'] ?? null,
                ':source_id' => $tx['sourceId'] ?? null,
                ':created_by' => $tx['createdBy'] ?? null,
                ':attachment_path' => is_string($tx['attachmentDataUrl'] ?? null) ? substr($tx['attachmentDataUrl'], 0, 255) : null,
            ]);
        }
    }

    // 8. Audit Logs (latest 500)
    if (isset($state['auditLogs']) && is_array($state['auditLogs'])) {
        $pdo->exec('DELETE FROM audit_logs');
        $stmt = $pdo->prepare(
            'INSERT INTO audit_logs (id, time_label, actor, role, modul, aksi, target, detail)
             VALUES (:id, :time_label, :actor, :role, :modul, :aksi, :target, :detail)'
        );
        foreach (array_slice($state['auditLogs'], 0, 500) as $log) {
            if (!is_array($log) || empty($log['id'])) continue;
            $stmt->execute([
                ':id' => (string)$log['id'],
                ':time_label' => (string)($log['time'] ?? ''),
                ':actor' => (string)($log['actor'] ?? ''),
                ':role' => (string)($log['role'] ?? ''),
                ':modul' => (string)($log['modul'] ?? ''),
                ':aksi' => (string)($log['aksi'] ?? ''),
                ':target' => $log['target'] ?? null,
                ':detail' => $log['detail'] ?? null,
            ]);
        }
    }
}

if ($method === 'GET') {
    $row = $pdo->query('SELECT version, state_json, updated_at FROM app_state_snapshots WHERE id = 1 LIMIT 1')->fetch();
    if (!$row) {
        send_json(200, [
            'ok' => true,
            'version' => 0,
            'updatedAt' => null,
            'state' => null,
        ]);
    }
    $decoded = json_decode((string)$row['state_json'], true);
    $clientState = is_array($decoded)
        ? hris_hydrate_state_media_urls($cfg, sanitize_state_for_client($decoded))
        : null;
    send_json(200, [
        'ok' => true,
        'version' => (int)$row['version'],
        'updatedAt' => (string)$row['updated_at'],
        'state' => $clientState,
    ]);
}

if ($method !== 'PUT') {
    send_json(405, ['ok' => false, 'error' => 'Method not allowed.']);
}

$body = read_json_body();
$incoming = $body['state'] ?? null;
if (!is_array($incoming)) {
    send_json(400, ['ok' => false, 'error' => 'Payload state wajib berupa objek JSON.']);
}

// Ambil snapshot saat ini untuk perlindungan hak akses non-admin (karyawan & mitra)
$curRow = $pdo->query('SELECT version, state_json FROM app_state_snapshots WHERE id = 1 LIMIT 1')->fetch();
$currentState = ($curRow && is_string($curRow['state_json'])) ? json_decode($curRow['state_json'], true) : null;
if (!is_array($currentState)) {
    $currentState = [];
}

if (!$isManagement) {
    // Non-management hanya boleh memperbarui koleksi aktivitas miliknya sendiri — tidak boleh mengubah pengaturan/master perusahaan.
    if ($role === 'employee') {
        $myEmpId = (string)($sessionUser['karyawanId'] ?? $sessionUser['id'] ?? '');
        $merged = $currentState;
        foreach (['attendance', 'corrections', 'leaveRequests', 'loans'] as $col) {
            if (isset($incoming[$col]) && is_array($incoming[$col])) {
                $others = array_values(array_filter(
                    is_array($currentState[$col] ?? null) ? $currentState[$col] : [],
                    static fn($item) => is_array($item) && (string)($item['karyawanId'] ?? '') !== $myEmpId
                ));
                $mine = array_values(array_filter(
                    $incoming[$col],
                    static fn($item) => is_array($item) && (string)($item['karyawanId'] ?? '') === $myEmpId
                ));
                $merged[$col] = array_merge($others, $mine);
            }
        }
        // Izinkan karyawan memperbarui foto profil miliknya sendiri saja
        if (isset($incoming['employees']) && is_array($incoming['employees']) && is_array($currentState['employees'] ?? null)) {
            $incomingPhoto = null;
            foreach ($incoming['employees'] as $ie) {
                if (is_array($ie) && (string)($ie['id'] ?? '') === $myEmpId) {
                    $incomingPhoto = $ie['photo'] ?? null;
                    break;
                }
            }
            if ($incomingPhoto !== null) {
                $merged['employees'] = array_map(
                    static function ($ce) use ($myEmpId, $incomingPhoto) {
                        if (is_array($ce) && (string)($ce['id'] ?? '') === $myEmpId) {
                            $ce['photo'] = $incomingPhoto;
                        }
                        return $ce;
                    },
                    $currentState['employees']
                );
            }
        }
        $stateToSave = $merged;
    } elseif ($role === 'mitra') {
        $myLocId = (string)($sessionUser['lokasiId'] ?? '');
        $merged = $currentState;
        if (isset($incoming['uccRecords']) && is_array($incoming['uccRecords'])) {
            $others = array_values(array_filter(
                is_array($currentState['uccRecords'] ?? null) ? $currentState['uccRecords'] : [],
                static fn($item) => is_array($item) && (string)($item['lokasiId'] ?? '') !== $myLocId
            ));
            $mine = array_values(array_filter(
                $incoming['uccRecords'],
                static fn($item) => is_array($item) && (string)($item['lokasiId'] ?? '') === $myLocId
            ));
            $merged['uccRecords'] = array_merge($others, $mine);
        }
        $stateToSave = $merged;
    } else {
        send_json(403, ['ok' => false, 'error' => 'Akses penyimpanan ditolak untuk peran ini.']);
    }
} else {
    $stateToSave = $incoming;
}

$nextVersion = ($curRow ? (int)$curRow['version'] : 0) + 1;

try {
    $pdo->beginTransaction();

    // Ekstrak SEMUA foto & dokumen (selfie absensi, profil, KTP, CV, nota, logo) ke folder api/uploads/
    // sehingga database MySQL hanya menyimpan path singkat (media://...) dan tetap ringan.
    $stateToSave = hris_extract_all_state_media($pdo, $cfg, $stateToSave);
    $sanitizedForSnapshot = sanitize_state_for_client($stateToSave);

    // Sinkronkan tabel relasional utama (hashing password dilakukan di sini sebelum dihapus dari snapshot)
    sync_relational_tables($pdo, $stateToSave, $isManagement);

    $stmt = $pdo->prepare(
        'INSERT INTO app_state_snapshots (id, version, state_json, updated_by)
         VALUES (1, :version, :state_json, :updated_by)
         ON DUPLICATE KEY UPDATE
            version = VALUES(version),
            state_json = VALUES(state_json),
            updated_by = VALUES(updated_by)'
    );
    $stmt->execute([
        ':version' => $nextVersion,
        ':state_json' => json_encode($sanitizedForSnapshot, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        ':updated_by' => (string)($sessionUser['name'] ?? 'Sistem'),
    ]);

    $pdo->commit();
    send_json(200, ['ok' => true, 'version' => $nextVersion]);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[HRIS STATE SAVE ERROR] ' . $e->getMessage());
    send_json(500, ['ok' => false, 'error' => 'Gagal menyimpan perubahan ke database MySQL.']);
}
