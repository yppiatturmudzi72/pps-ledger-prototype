-- ============================================================================
-- HRIS & Payroll Enterprise Database Schema (MySQL 8.0+ / MariaDB 10.4+)
-- File Database Terpisah — Siap Import ke phpMyAdmin / cPanel Hosting
-- Karakter Set: utf8mb4_unicode_ci | Engine: InnoDB
-- Catatan: Bersih dari data dummy (hanya referensi sistem dasar).
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+07:00';
SET FOREIGN_KEY_CHECKS = 0;

-- ----------------------------------------------------------------------------
-- 1. Pengaturan Perusahaan & Kebijakan Sistem
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `company_settings` (
  `id` TINYINT UNSIGNED NOT NULL PRIMARY KEY DEFAULT 1,
  `company_name` VARCHAR(200) NOT NULL DEFAULT 'PT ADHI GUNA LESTARI PERKASA',
  `company_logo` LONGTEXT NULL,
  `company_address` TEXT NULL,
  `company_city` VARCHAR(100) NULL,
  `company_phone` VARCHAR(50) NULL,
  `company_email` VARCHAR(150) NULL,
  `company_npwp` VARCHAR(50) NULL,
  `is_pkp` TINYINT(1) NOT NULL DEFAULT 1,
  `invoice_bank_name` VARCHAR(150) NULL,
  `invoice_bank_account` VARCHAR(80) NULL,
  `invoice_bank_holder` VARCHAR(150) NULL,
  `business_mode` ENUM('direct','outsourcing','hybrid') NOT NULL DEFAULT 'hybrid',
  `koperasi_open_day` TINYINT UNSIGNED NOT NULL DEFAULT 5,
  `koperasi_close_day` TINYINT UNSIGNED NOT NULL DEFAULT 25,
  `weekdays_only` TINYINT(1) NOT NULL DEFAULT 1,
  `override_mode` ENUM('auto','force_open','force_closed') NOT NULL DEFAULT 'auto',
  `limit_percent` DECIMAL(5,2) NOT NULL DEFAULT 60.00,
  `limit_basis` ENUM('gross','net_before_kasbon') NOT NULL DEFAULT 'gross',
  `max_loan_nominal` BIGINT NOT NULL DEFAULT 0,
  `loan_interest_percent` DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  `max_loan_tenor_months` TINYINT UNSIGNED NOT NULL DEFAULT 3,
  `default_annual_leave_quota` TINYINT UNSIGNED NOT NULL DEFAULT 12,
  `pph21_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `pph21_method` ENUM('gross','company_borne') NOT NULL DEFAULT 'gross',
  `min_loan` BIGINT NOT NULL DEFAULT 50000,
  `loan_step` BIGINT NOT NULL DEFAULT 50000,
  `flat_admin_fee` BIGINT NOT NULL DEFAULT 0,
  `payroll_locked` TINYINT(1) NOT NULL DEFAULT 0,
  `payroll_locked_by` VARCHAR(150) NULL,
  `payroll_locked_at` VARCHAR(60) NULL,
  `extra_config_json` LONGTEXT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Master Lokasi / Unit Penempatan & Geofence GPS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `locations` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `kode` VARCHAR(40) NOT NULL,
  `nama` VARCHAR(180) NOT NULL,
  `alamat` TEXT NULL,
  `lat` DECIMAL(10,7) NOT NULL DEFAULT -6.9175000,
  `lng` DECIMAL(10,7) NOT NULL DEFAULT 107.6191000,
  `radius_meters` INT UNSIGNED NOT NULL DEFAULT 150,
  `rate_12h` BIGINT NOT NULL DEFAULT 100000,
  `jam_masuk` VARCHAR(10) NOT NULL DEFAULT '08:00',
  `jam_pulang` VARCHAR(10) NOT NULL DEFAULT '16:00',
  `default_work_rule_id` VARCHAR(64) NULL,
  `grace_minutes` INT UNSIGNED NOT NULL DEFAULT 10,
  `late_penalty_mode` ENUM('none','per_minute','per_block') NOT NULL DEFAULT 'per_minute',
  `late_penalty_per_minute` INT UNSIGNED NOT NULL DEFAULT 500,
  `late_penalty_block_minutes` INT UNSIGNED NOT NULL DEFAULT 30,
  `late_penalty_per_block` INT UNSIGNED NOT NULL DEFAULT 15000,
  `early_out_penalty_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `unit_type` ENUM('internal','mitra') NOT NULL DEFAULT 'mitra',
  `shift_ids_json` TEXT NULL,
  `ucc_config_json` LONGTEXT NULL,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_locations_kode` (`kode`),
  KEY `idx_locations_active` (`active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. Master Shift & Skema Kerja / Upah
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `shifts` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `kode` VARCHAR(30) NOT NULL,
  `nama` VARCHAR(120) NOT NULL,
  `jam_masuk` VARCHAR(10) NOT NULL,
  `jam_pulang` VARCHAR(10) NOT NULL,
  `standard_hours` DECIMAL(5,2) NOT NULL DEFAULT 8.00,
  `cross_day` TINYINT(1) NOT NULL DEFAULT 0,
  `active` TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `work_rules` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `nama` VARCHAR(160) NOT NULL,
  `standard_hours` DECIMAL(5,2) NOT NULL DEFAULT 8.00,
  `daily_rate` BIGINT NOT NULL DEFAULT 100000,
  `use_custom_daily_rate` TINYINT(1) NOT NULL DEFAULT 0,
  `wage_mode` ENUM('hourly','block') NOT NULL DEFAULT 'hourly',
  `half_day_min_hours` DECIMAL(5,2) NOT NULL DEFAULT 4.00,
  `full_day_min_hours` DECIMAL(5,2) NOT NULL DEFAULT 7.50,
  `overtime_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `overtime_hourly_rate` BIGINT NOT NULL DEFAULT 15000,
  `overtime_requires_approval` TINYINT(1) NOT NULL DEFAULT 1,
  `grace_minutes` INT UNSIGNED NOT NULL DEFAULT 10,
  `late_penalty_mode` ENUM('none','per_minute','per_block') NOT NULL DEFAULT 'per_minute',
  `late_penalty_per_minute` INT UNSIGNED NOT NULL DEFAULT 500,
  `late_penalty_block_minutes` INT UNSIGNED NOT NULL DEFAULT 30,
  `late_penalty_per_block` INT UNSIGNED NOT NULL DEFAULT 15000,
  `early_out_penalty_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `active` TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. Akun Pengelola Dashboard (Admin / HR / Korlap / Keuangan) & PIC Mitra
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `staff_accounts` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `username` VARCHAR(64) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `nama` VARCHAR(160) NOT NULL,
  `jabatan` VARCHAR(120) NOT NULL,
  `no_hp` VARCHAR(30) NULL,
  `role` ENUM('super_admin','hr_admin','korlap','finance') NOT NULL DEFAULT 'hr_admin',
  `custom_permissions_json` TEXT NULL,
  `lokasi_ids_json` TEXT NULL,
  `attendance_gps_mode` ENUM('locked','multi','mobile') NULL DEFAULT 'locked',
  `allowed_attendance_lokasi_ids_json` TEXT NULL,
  `linked_employee_id` VARCHAR(64) NULL,
  `photo_data` LONGTEXT NULL,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `is_system_default` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_staff_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `mitra_accounts` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `username` VARCHAR(64) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `nama_pic` VARCHAR(160) NOT NULL,
  `jabatan` VARCHAR(120) NULL,
  `lokasi_id` VARCHAR(64) NULL,
  `photo_data` LONGTEXT NULL,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_mitra_username` (`username`),
  KEY `idx_mitra_lokasi` (`lokasi_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Master Karyawan (Mitra & Staff Internal)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `employees` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `no_id` VARCHAR(64) NULL,
  `nik` VARCHAR(32) NOT NULL,
  `no_kk` VARCHAR(32) NULL,
  `nama` VARCHAR(180) NOT NULL,
  `tempat_lahir` VARCHAR(100) NULL,
  `tgl_lahir` DATE NULL,
  `jenis_kelamin` ENUM('L','P') NULL,
  `agama` VARCHAR(30) NULL,
  `alamat` TEXT NULL,
  `no_hp` VARCHAR(30) NULL,
  `email` VARCHAR(150) NULL,
  `pendidikan` VARCHAR(40) NULL,
  `ibu_kandung` VARCHAR(150) NULL,
  `ptkp_status` VARCHAR(12) NOT NULL DEFAULT 'TK/0',
  `tgl_join` DATE NULL,
  `tgl_keluar` DATE NULL,
  `status_reason` TEXT NULL,
  `lokasi_id` VARCHAR(64) NULL,
  `bagian` VARCHAR(100) NULL,
  `jabatan` VARCHAR(120) NULL,
  `is_internal_staff` TINYINT(1) NOT NULL DEFAULT 0,
  `staff_account_id` VARCHAR(64) NULL,
  `work_rule_id` VARCHAR(64) NULL,
  `default_shift_id` VARCHAR(64) NULL,
  `salary_structure_id` VARCHAR(64) NULL,
  `contract_type` VARCHAR(20) NULL DEFAULT 'PKWT',
  `contract_number` VARCHAR(100) NULL,
  `contract_start_date` DATE NULL,
  `contract_end_date` DATE NULL,
  `annual_leave_quota` TINYINT UNSIGNED NOT NULL DEFAULT 12,
  `bank` VARCHAR(60) NULL,
  `no_rek` VARCHAR(60) NULL,
  `nama_rek` VARCHAR(160) NULL,
  `bpjs_tk_segment` VARCHAR(20) NULL DEFAULT 'none',
  `bpjs_tk_number` VARCHAR(50) NULL,
  `bpjs_kes_status` VARCHAR(30) NULL DEFAULT 'none',
  `bpjs_kes_number` VARCHAR(50) NULL,
  `shirt_size` VARCHAR(10) NULL,
  `status` ENUM('Aktif','Cuti','Resign','Nonaktif','Menunggu ACC','Ditolak') NOT NULL DEFAULT 'Aktif',
  `password_hash` VARCHAR(255) NOT NULL,
  `photo_path` VARCHAR(255) NULL,
  `ktp_path` VARCHAR(255) NULL,
  `cv_path` VARCHAR(255) NULL,
  `staff_salary_package_json` LONGTEXT NULL,
  `extra_profile_json` LONGTEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_emp_nik` (`nik`),
  KEY `idx_emp_lokasi` (`lokasi_id`),
  KEY `idx_emp_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. Jadwal Shift, Absensi, Koreksi & Izin/Cuti
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `shift_schedules` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `karyawan_id` VARCHAR(64) NOT NULL,
  `tanggal` DATE NOT NULL,
  `shift_id` VARCHAR(64) NOT NULL,
  `catatan` VARCHAR(255) NULL,
  UNIQUE KEY `uq_shift_emp_date` (`karyawan_id`, `tanggal`),
  KEY `idx_shift_date` (`tanggal`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `attendance_records` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `karyawan_id` VARCHAR(64) NOT NULL,
  `lokasi_id` VARCHAR(64) NULL,
  `tanggal` DATE NOT NULL,
  `status` VARCHAR(32) NOT NULL,
  `durasi_jam` DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  `nominal_upah` BIGINT NOT NULL DEFAULT 0,
  `nominal_pokok` BIGINT NOT NULL DEFAULT 0,
  `nominal_lembur` BIGINT NOT NULL DEFAULT 0,
  `nominal_denda_telat` BIGINT NOT NULL DEFAULT 0,
  `overtime_hours` DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  `overtime_approved` TINYINT(1) NOT NULL DEFAULT 0,
  `late_minutes` INT UNSIGNED NOT NULL DEFAULT 0,
  `early_out_minutes` INT UNSIGNED NOT NULL DEFAULT 0,
  `shift_id` VARCHAR(64) NULL,
  `shift_nama` VARCHAR(100) NULL,
  `work_rule_id` VARCHAR(64) NULL,
  `metode` VARCHAR(30) NULL DEFAULT 'Admin',
  `jam_masuk` VARCHAR(10) NULL,
  `jam_pulang` VARCHAR(10) NULL,
  `jarak_meter` INT NULL,
  `gps_status` VARCHAR(40) NULL,
  `catatan` TEXT NULL,
  `diinput_oleh` VARCHAR(150) NULL,
  `photo_in_path` VARCHAR(255) NULL,
  `photo_out_path` VARCHAR(255) NULL,
  `extra_meta_json` LONGTEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_att_emp_date` (`karyawan_id`, `tanggal`),
  KEY `idx_att_tanggal` (`tanggal`),
  KEY `idx_att_lokasi` (`lokasi_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `attendance_corrections` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `karyawan_id` VARCHAR(64) NOT NULL,
  `lokasi_id` VARCHAR(64) NULL,
  `tanggal` DATE NOT NULL,
  `status_lama` VARCHAR(32) NULL,
  `status_baru` VARCHAR(32) NOT NULL,
  `alasan` TEXT NULL,
  `status` ENUM('Menunggu','Disetujui','Ditolak') NOT NULL DEFAULT 'Menunggu',
  `alasan_tolak` TEXT NULL,
  `created_at_label` VARCHAR(60) NULL,
  KEY `idx_cor_emp` (`karyawan_id`),
  KEY `idx_cor_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `leave_requests` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `kode` VARCHAR(40) NOT NULL,
  `karyawan_id` VARCHAR(64) NOT NULL,
  `lokasi_id` VARCHAR(64) NULL,
  `jenis` VARCHAR(40) NOT NULL,
  `tanggal_mulai` DATE NOT NULL,
  `tanggal_selesai` DATE NOT NULL,
  `jumlah_hari` INT UNSIGNED NOT NULL DEFAULT 1,
  `alasan` TEXT NULL,
  `status` ENUM('Menunggu','Disetujui','Ditolak','Dibatalkan') NOT NULL DEFAULT 'Menunggu',
  `diproses_oleh` VARCHAR(150) NULL,
  `diproses_pada` VARCHAR(60) NULL,
  `catatan_admin` TEXT NULL,
  `lampiran_json` LONGTEXT NULL,
  `created_at_label` VARCHAR(60) NULL,
  KEY `idx_leave_emp` (`karyawan_id`),
  KEY `idx_leave_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. Payroll, Struktur Gaji, Koperasi Kasbon, Potongan & THR
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `salary_components` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `kode` VARCHAR(40) NOT NULL,
  `nama` VARCHAR(160) NOT NULL,
  `kategori` ENUM('earning','deduction') NOT NULL,
  `calc_type` VARCHAR(32) NOT NULL,
  `default_value` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `keterangan` TEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `salary_structures` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `kode` VARCHAR(40) NOT NULL,
  `nama` VARCHAR(180) NOT NULL,
  `lokasi_id` VARCHAR(64) NULL,
  `salary_type` ENUM('daily','monthly_fixed') NOT NULL DEFAULT 'daily',
  `monthly_base_salary` BIGINT NOT NULL DEFAULT 0,
  `components_json` LONGTEXT NULL,
  `config_json` LONGTEXT NULL,
  `is_default_for_location` TINYINT(1) NOT NULL DEFAULT 0,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  KEY `idx_sal_str_loc` (`lokasi_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payroll_periods` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `kode` VARCHAR(40) NOT NULL,
  `nama` VARCHAR(180) NOT NULL,
  `periode_bulan` CHAR(7) NOT NULL,
  `lokasi_id` VARCHAR(64) NULL,
  `cycle_type` VARCHAR(20) NOT NULL DEFAULT 'monthly',
  `start_date` DATE NOT NULL,
  `end_date` DATE NOT NULL,
  `pay_date` DATE NULL,
  `status` ENUM('Draft','Diproses','Dikunci','Dibayar') NOT NULL DEFAULT 'Draft',
  `locked_by` VARCHAR(150) NULL,
  `locked_at` VARCHAR(60) NULL,
  `paid_at` VARCHAR(60) NULL,
  `catatan` TEXT NULL,
  KEY `idx_pay_per_month` (`periode_bulan`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `loan_requests` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `kode` VARCHAR(40) NOT NULL,
  `karyawan_id` VARCHAR(64) NOT NULL,
  `periode` CHAR(7) NOT NULL,
  `tanggal` DATE NOT NULL,
  `nominal` BIGINT NOT NULL,
  `bunga_nominal` BIGINT NOT NULL DEFAULT 0,
  `total_potong` BIGINT NOT NULL DEFAULT 0,
  `tenor_bulan` TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `keperluan` TEXT NULL,
  `bank` VARCHAR(60) NULL,
  `no_rek` VARCHAR(60) NULL,
  `status` ENUM('Menunggu','Diproses','Dicairkan','Ditolak','Dibatalkan') NOT NULL DEFAULT 'Menunggu',
  `diproses_oleh` VARCHAR(150) NULL,
  `dicairkan_pada` VARCHAR(60) NULL,
  `bukti_tf` VARCHAR(150) NULL,
  `catatan_keuangan` TEXT NULL,
  `installment_schedule_json` LONGTEXT NULL,
  KEY `idx_loan_emp` (`karyawan_id`),
  KEY `idx_loan_periode` (`periode`),
  KEY `idx_loan_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `deduction_records` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `karyawan_id` VARCHAR(64) NOT NULL,
  `periode` CHAR(7) NOT NULL,
  `jenis` VARCHAR(100) NOT NULL,
  `nominal` BIGINT NOT NULL DEFAULT 0,
  `is_system_kasbon` TINYINT(1) NOT NULL DEFAULT 0,
  `pinjaman_id` VARCHAR(64) NULL,
  `keterangan` TEXT NULL,
  KEY `idx_ded_emp_per` (`karyawan_id`, `periode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `thr_records` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `karyawan_id` VARCHAR(64) NOT NULL,
  `tahun` SMALLINT UNSIGNED NOT NULL,
  `periode_bulan` CHAR(7) NOT NULL,
  `nominal_thr` BIGINT NOT NULL DEFAULT 0,
  `include_in_payroll` TINYINT(1) NOT NULL DEFAULT 0,
  `scheme` VARCHAR(24) NULL,
  `status` ENUM('Draft','Dicairkan','Nonaktif') NOT NULL DEFAULT 'Draft',
  `catatan` TEXT NULL,
  `extra_json` LONGTEXT NULL,
  KEY `idx_thr_emp_year` (`karyawan_id`, `tahun`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. UCC & Invoice Mitra
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `ucc_documents` (
  `id` VARCHAR(80) NOT NULL PRIMARY KEY,
  `lokasi_id` VARCHAR(64) NOT NULL,
  `periode` CHAR(7) NOT NULL,
  `nomor_ucc` VARCHAR(80) NOT NULL,
  `status` ENUM('Draft','Menunggu Mitra','Perlu Revisi','Disetujui') NOT NULL DEFAULT 'Draft',
  `invoice_number` VARCHAR(80) NULL,
  `payload_json` LONGTEXT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_ucc_loc_per` (`lokasi_id`, `periode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. Modul Keuangan & Akuntansi Perusahaan
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `finance_accounts` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `kode` VARCHAR(40) NOT NULL,
  `nama` VARCHAR(160) NOT NULL,
  `type` ENUM('bank','cash','ewallet') NOT NULL DEFAULT 'bank',
  `bank_name` VARCHAR(120) NULL,
  `account_number` VARCHAR(80) NULL,
  `account_holder` VARCHAR(160) NULL,
  `opening_balance` BIGINT NOT NULL DEFAULT 0,
  `opening_date` DATE NULL,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `notes` TEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `finance_categories` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `kode` VARCHAR(30) NOT NULL,
  `nama` VARCHAR(160) NOT NULL,
  `group_type` VARCHAR(30) NOT NULL,
  `is_system` TINYINT(1) NOT NULL DEFAULT 0,
  `active` TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `finance_transactions` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `kode` VARCHAR(50) NOT NULL,
  `tanggal` DATE NOT NULL,
  `periode` CHAR(7) NOT NULL,
  `kind` ENUM('in','out','transfer','equity_in','equity_out') NOT NULL,
  `status` VARCHAR(32) NOT NULL,
  `account_id` VARCHAR(64) NULL,
  `to_account_id` VARCHAR(64) NULL,
  `category_id` VARCHAR(64) NULL,
  `lokasi_id` VARCHAR(64) NULL,
  `nominal` BIGINT NOT NULL DEFAULT 0,
  `ppn_nominal` BIGINT NOT NULL DEFAULT 0,
  `counterparty` VARCHAR(180) NULL,
  `description` TEXT NULL,
  `source_type` VARCHAR(40) NULL,
  `source_id` VARCHAR(80) NULL,
  `created_by` VARCHAR(150) NULL,
  `attachment_path` VARCHAR(255) NULL,
  `extra_json` LONGTEXT NULL,
  KEY `idx_ftx_periode` (`periode`),
  KEY `idx_ftx_account` (`account_id`),
  KEY `idx_ftx_tanggal` (`tanggal`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `invoice_payments` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `ucc_id` VARCHAR(80) NOT NULL,
  `lokasi_id` VARCHAR(64) NULL,
  `periode` CHAR(7) NOT NULL,
  `tanggal` DATE NOT NULL,
  `account_id` VARCHAR(64) NULL,
  `nominal_diterima` BIGINT NOT NULL DEFAULT 0,
  `pph23_dipotong` BIGINT NOT NULL DEFAULT 0,
  `biaya_admin` BIGINT NOT NULL DEFAULT 0,
  `notes` TEXT NULL,
  KEY `idx_invpay_ucc` (`ucc_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fixed_assets` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `kode` VARCHAR(40) NOT NULL,
  `nama` VARCHAR(180) NOT NULL,
  `category` VARCHAR(80) NOT NULL,
  `purchase_date` DATE NOT NULL,
  `purchase_cost` BIGINT NOT NULL DEFAULT 0,
  `residual_value` BIGINT NOT NULL DEFAULT 0,
  `useful_life_months` INT UNSIGNED NOT NULL DEFAULT 48,
  `account_id` VARCHAR(64) NULL,
  `lokasi_id` VARCHAR(64) NULL,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `notes` TEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `finance_liabilities` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `kode` VARCHAR(40) NOT NULL,
  `nama` VARCHAR(180) NOT NULL,
  `creditor` VARCHAR(160) NULL,
  `kind` VARCHAR(60) NOT NULL,
  `start_date` DATE NOT NULL,
  `due_date` DATE NULL,
  `principal_total` BIGINT NOT NULL DEFAULT 0,
  `monthly_installment` BIGINT NOT NULL DEFAULT 0,
  `lokasi_id` VARCHAR(64) NULL,
  `payments_json` LONGTEXT NULL,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `notes` TEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `recurring_expenses` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `nama` VARCHAR(180) NOT NULL,
  `category_id` VARCHAR(64) NULL,
  `account_id` VARCHAR(64) NULL,
  `lokasi_id` VARCHAR(64) NULL,
  `nominal` BIGINT NOT NULL DEFAULT 0,
  `due_day` TINYINT UNSIGNED NOT NULL DEFAULT 5,
  `counterparty` VARCHAR(160) NULL,
  `notes` TEXT NULL,
  `active` TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `finance_period_locks` (
  `periode` CHAR(7) NOT NULL PRIMARY KEY,
  `locked` TINYINT(1) NOT NULL DEFAULT 0,
  `locked_by` VARCHAR(150) NULL,
  `locked_at` VARCHAR(60) NULL,
  `notes` TEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 10. Katalog File Media (Foto Selfie, Profil, KTP, CV, Nota disimpan di folder uploads/)
--     Database hanya menyimpan path, jenis/MIME, dimensi & ukuran agar DB tetap ringan.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `media_files` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `category` ENUM('avatar','logo','absensi','ktp','cv','keuangan','dokumen') NOT NULL DEFAULT 'dokumen',
  `storage_path` VARCHAR(255) NOT NULL,
  `mime_type` VARCHAR(100) NOT NULL,
  `extension` VARCHAR(16) NOT NULL,
  `size_bytes` INT UNSIGNED NOT NULL DEFAULT 0,
  `width` INT UNSIGNED NULL,
  `height` INT UNSIGNED NULL,
  `sha256_hash` CHAR(64) NOT NULL,
  `owner_type` VARCHAR(40) NULL,
  `owner_id` VARCHAR(64) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_media_storage_path` (`storage_path`),
  KEY `idx_media_category` (`category`),
  KEY `idx_media_hash` (`sha256_hash`),
  KEY `idx_media_owner` (`owner_type`, `owner_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 11. Audit Log, Sesi API Aman & Snapshot Sinkronisasi SPA
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `time_label` VARCHAR(60) NOT NULL,
  `actor` VARCHAR(160) NOT NULL,
  `role` VARCHAR(80) NOT NULL,
  `modul` VARCHAR(80) NOT NULL,
  `aksi` VARCHAR(120) NOT NULL,
  `target` VARCHAR(255) NULL,
  `detail` TEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_audit_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `api_sessions` (
  `token_hash` CHAR(64) NOT NULL PRIMARY KEY,
  `user_id` VARCHAR(64) NOT NULL,
  `user_role` ENUM('super_admin','hr_admin','korlap','finance','mitra','employee') NOT NULL,
  `username` VARCHAR(64) NOT NULL,
  `display_name` VARCHAR(160) NOT NULL,
  `user_payload_json` TEXT NOT NULL,
  `expires_at` DATETIME NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_sessions_expires` (`expires_at`),
  KEY `idx_sessions_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `app_state_snapshots` (
  `id` TINYINT UNSIGNED NOT NULL PRIMARY KEY DEFAULT 1,
  `version` BIGINT UNSIGNED NOT NULL DEFAULT 1,
  `state_json` LONGTEXT NOT NULL,
  `updated_by` VARCHAR(160) NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 11. Referensi Sistem Dasar (Bukan Data Dummy)
-- ----------------------------------------------------------------------------
INSERT IGNORE INTO `company_settings` (`id`, `company_name`, `invoice_bank_holder`)
VALUES (1, 'PT ADHI GUNA LESTARI PERKASA', 'PT ADHI GUNA LESTARI PERKASA');

INSERT IGNORE INTO `shifts` (`id`, `kode`, `nama`, `jam_masuk`, `jam_pulang`, `standard_hours`, `cross_day`, `active`) VALUES
('shf-pagi-8', 'PG-8', 'Shift Pagi (8 Jam)', '08:00', '16:00', 8.00, 0, 1),
('shf-siang-8', 'SG-8', 'Shift Siang (8 Jam)', '14:00', '22:00', 8.00, 0, 1),
('shf-malam-8', 'ML-8', 'Shift Malam (8 Jam)', '22:00', '06:00', 8.00, 1, 1),
('shf-panjang-12', 'PJ-12', 'Shift Panjang (12 Jam)', '08:00', '20:00', 12.00, 0, 1);

INSERT IGNORE INTO `finance_categories` (`id`, `kode`, `nama`, `group_type`, `is_system`, `active`) VALUES
('cat-inc-invoice', '4-101', 'Pendapatan Jasa Alih Daya (Invoice Mitra)', 'income', 1, 1),
('cat-inc-bunga-koperasi', '4-102', 'Pendapatan Jasa / Bunga Koperasi', 'income', 1, 1),
('cat-inc-other', '4-201', 'Pendapatan Lain-Lain', 'income', 0, 1),
('cat-cogs-payroll', '5-101', 'Beban Gaji & Upah Karyawan Lapangan', 'cogs', 1, 1),
('cat-cogs-bpjs', '5-102', 'Beban BPJS Pemberi Kerja', 'cogs', 1, 1),
('cat-cogs-thr', '5-103', 'Beban THR Karyawan', 'cogs', 1, 1),
('cat-cogs-apd', '5-104', 'Seragam & Perlengkapan APD', 'cogs', 0, 1),
('cat-cogs-ops', '5-105', 'Biaya Operasional Lapangan / Site', 'cogs', 0, 1),
('cat-opex-staff', '6-101', 'Gaji Staff Kantor Pusat', 'opex', 1, 1),
('cat-opex-sewa', '6-102', 'Sewa Kantor & Gedung', 'opex', 0, 1),
('cat-opex-util', '6-103', 'Listrik, Air, Internet & Telepon', 'opex', 0, 1),
('cat-opex-atk', '6-104', 'ATK & Perlengkapan Kantor', 'opex', 0, 1),
('cat-opex-trans', '6-105', 'Transportasi, BBM & Perawatan Kendaraan', 'opex', 0, 1),
('cat-opex-it', '6-106', 'Software, Hosting & IT', 'opex', 0, 1),
('cat-opex-dep', '6-107', 'Beban Penyusutan Aset Tetap', 'opex', 1, 1),
('cat-opex-fin', '6-108', 'Biaya Admin Bank & Bunga Pinjaman', 'opex', 1, 1),
('cat-opex-other', '6-199', 'Biaya Operasional Lain-Lain', 'opex', 0, 1),
('cat-tax-ppn', '7-101', 'Setoran PPN Kurang Bayar', 'tax', 1, 1),
('cat-tax-pph21', '7-102', 'Setoran PPh 21', 'tax', 1, 1),
('cat-tax-pph23', '7-103', 'Kredit / Pemotongan PPh 23', 'tax', 1, 1),
('cat-ast-kasbon', '1-102', 'Piutang Kasbon Koperasi Karyawan', 'asset', 1, 1),
('cat-ast-transfer', '1-103', 'Transfer Antar Rekening / Kas', 'asset', 1, 1),
('cat-ast-capex', '1-201', 'Pembelian Aset Tetap', 'asset', 1, 1),
('cat-lib-pay', '2-101', 'Pembayaran Hutang / Cicilan Pokok', 'liability', 1, 1),
('cat-lib-gaji', '2-102', 'Pembayaran Hutang Gaji', 'liability', 1, 1),
('cat-eq-modal', '3-101', 'Setoran Modal Pemilik', 'equity', 1, 1),
('cat-eq-prive', '3-102', 'Prive / Penarikan Pemilik', 'equity', 1, 1);

SET FOREIGN_KEY_CHECKS = 1;
