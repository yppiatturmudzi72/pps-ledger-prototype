export type Role = "super_admin" | "hr_admin" | "korlap" | "finance" | "mitra" | "employee";
export type StaffRoleTemplate = "super_admin" | "hr_admin" | "korlap" | "finance";
export type BusinessMode = "direct" | "outsourcing" | "hybrid";
export type LocationUnitType = "internal" | "mitra";
export type AttendanceGpsMode = "locked" | "multi" | "mobile";
export type SalaryBaseType = "daily" | "monthly_fixed";

export type AppModulePermission =
  | "overview"
  | "employees"
  | "absensi"
  | "ucc"
  | "koperasi"
  | "payroll"
  | "finance"
  | "settings"
  | "audit";

export interface StaffAccount {
  id: string;
  username: string;
  password: string;
  nama: string;
  jabatan: string;
  noHp?: string;
  role: StaffRoleTemplate;
  customPermissions?: AppModulePermission[];
  lokasiIds?: string[]; // Kosong / undefined = semua lokasi
  attendanceGpsMode?: AttendanceGpsMode;
  allowedAttendanceLokasiIds?: string[];
  linkedEmployeeId?: string;
  active: boolean;
  photo?: string;
  isSystemDefault?: boolean;
}

export interface SessionUser {
  id: string;
  username: string;
  name: string;
  role: Role;
  roleLabel: string;
  jabatan?: string;
  scopeLabel: string;
  lokasiId?: string;
  lokasiIds?: string[];
  permissions?: AppModulePermission[];
  karyawanId?: string;
}

export type WageMode = "hourly" | "block";
export type LatePenaltyMode = "none" | "per_minute" | "per_block";

export type UccComponentCalcType =
  | "per_day"
  | "per_hour"
  | "per_ot_hour"
  | "flat_per_head"
  | "percent_of_base";

export type ManagementFeeMode = "none" | "percent" | "flat_per_head";
export type PpnMode = "none" | "fee_only" | "total";
export type UccStatus = "Draft" | "Menunggu Mitra" | "Perlu Revisi" | "Disetujui";

export interface UccComponentItem {
  id: string;
  nama: string;
  calcType: UccComponentCalcType;
  value: number;
  active: boolean;
  catatan?: string;
}

export interface UccSigners {
  vendorTitle: string;
  vendorName: string;
  mitraTitle: string;
  mitraName: string;
}

export interface UccSlaClause {
  id: string;
  label: string;
  target: string;
  active: boolean;
}

export interface UccConfig {
  documentTitle: string;
  invoiceTitle: string;
  cutoffLabel: string;
  showPricingToMitra: boolean;
  showPhotoGpsToMitra: boolean;
  billingDailyRate: number;
  billingOvertimeRate: number;
  components: UccComponentItem[];
  managementFeeMode: ManagementFeeMode;
  managementFeeValue: number;
  ppnMode: PpnMode;
  ppnPercent: number;
  pph23Enabled: boolean;
  pph23Percent: number;
  signers: UccSigners;
  // Kontrak & SLA Mitra (semua opsional — otomatis tampil di dokumen hanya jika diisi)
  contractNumber?: string;
  mitraNpwp?: string;
  topDays?: number;
  slaTargetHeadcount?: number;
  slaMinAttendancePercent?: number;
  customSlaClauses?: UccSlaClause[];
}

export interface MitraAccount {
  id: string;
  username: string;
  password: string;
  namaPic: string;
  jabatan: string;
  lokasiId: string;
  active: boolean;
  photo?: string;
}

export interface UccDisputeNote {
  id: string;
  karyawanId?: string;
  karyawanNama: string;
  tanggal: string;
  catatanMitra: string;
  createdBy: string;
  createdAt: string;
  resolved: boolean;
  tanggapanVendor?: string;
  resolvedAt?: string;
}

export interface UccEmployeeLine {
  karyawanId: string;
  nik: string;
  nama: string;
  statusKaryawan: EmployeeStatus;
  hariHadir: number;
  hariPenuh: number;
  hariSetengah: number;
  hariKurangJam: number;
  hariEfektif: number;
  hariTidakHadir: number;
  totalJamKerja: number;
  totalJamLembur: number;
  totalMenitTelat: number;
  baseBilling: number;
  otBilling: number;
  customComponentsTotal: number;
  componentBreakdown: { id: string; nama: string; nominal: number }[];
  totalPersonelBilling: number;
}

export interface UccComponentSummary {
  id: string;
  nama: string;
  calcType: UccComponentCalcType;
  value: number;
  catatan?: string;
  nominal: number;
}

export interface UccCalculationResult {
  lokasiId: string;
  lokasiNama: string;
  lokasiKode: string;
  periode: string;
  headcount: number;
  totalHariHadir: number;
  totalHariPenuh: number;
  totalHariSetengah: number;
  totalHariEfektif: number;
  totalJamKerja: number;
  totalJamLembur: number;
  baseBillingTotal: number;
  otBillingTotal: number;
  componentSummaries: UccComponentSummary[];
  customComponentsTotal: number;
  subtotalDirectCost: number;
  managementFeeMode: ManagementFeeMode;
  managementFeeValue: number;
  managementFeeNominal: number;
  dppTotal: number;
  ppnMode: PpnMode;
  ppnPercent: number;
  ppnBase: number;
  ppnNominal: number;
  grandTotal: number;
  pph23Enabled: boolean;
  pph23Percent: number;
  pph23Nominal: number;
  netPayableAfterPph23: number;
  lines: UccEmployeeLine[];
  capturedAt?: string;
}

export interface UccDocumentRecord {
  id: string;
  lokasiId: string;
  periode: string;
  nomorUcc: string;
  status: UccStatus;
  submittedBy?: string;
  submittedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  disputes: UccDisputeNote[];
  snapshot?: UccCalculationResult;
  invoiceNumber?: string;
  invoiceIssuedBy?: string;
  invoiceIssuedAt?: string;
}

export interface ShiftDefinition {
  id: string;
  kode: string;
  nama: string;
  jamMasuk: string;
  jamPulang: string;
  standardHours: number;
  crossDay: boolean;
  active: boolean;
}

export interface WorkRule {
  id: string;
  nama: string;
  standardHours: number;
  dailyRate: number;
  useCustomDailyRate?: boolean;
  wageMode: WageMode;
  halfDayMinHours: number;
  fullDayMinHours: number;
  overtimeEnabled: boolean;
  overtimeHourlyRate: number;
  overtimeRequiresApproval: boolean;
  graceMinutes: number;
  latePenaltyMode: LatePenaltyMode;
  latePenaltyPerMinute: number;
  latePenaltyBlockMinutes: number;
  latePenaltyPerBlock: number;
  earlyOutPenaltyEnabled: boolean;
  active: boolean;
}

export interface ShiftAssignment {
  id: string;
  karyawanId: string;
  tanggal: string; // YYYY-MM-DD
  shiftId: string; // ShiftDefinition.id or "LIBUR"
  updatedBy?: string;
}

export interface LocationItem {
  id: string;
  kode: string;
  nama: string;
  alamat: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  rate12h: number;
  jamMasuk: string;
  jamPulang: string;
  shiftIds?: string[];
  defaultWorkRuleId?: string;
  graceMinutes?: number;
  latePenaltyMode?: LatePenaltyMode;
  latePenaltyPerMinute?: number;
  latePenaltyBlockMinutes?: number;
  latePenaltyPerBlock?: number;
  earlyOutPenaltyEnabled?: boolean;
  unitType?: LocationUnitType;
  uccConfig?: UccConfig;
  attendanceRuleNote?: string;
  active: boolean;
}

export type EmployeeStatus = "Aktif" | "Cuti" | "Nonaktif" | "Resign" | "Menunggu ACC" | "Ditolak";
export type ContractType = "PKWT" | "PKWTT" | "Harian";
export type PtkpStatus = "TK/0" | "TK/1" | "TK/2" | "TK/3" | "K/0" | "K/1" | "K/2" | "K/3";
export type Pph21Method = "gross" | "company_borne";
export type GenderCode = "L" | "P";
export type ReligionType = "Islam" | "Kristen" | "Katolik" | "Hindu" | "Buddha" | "Konghucu";
export type ShirtSize = "S" | "M" | "L" | "XL" | "XXL" | "XXXL";
export type BpjsTkSegment = "none" | "PU" | "BPU";
export type BpjsKesStatus = "none" | "PPU" | "Mandiri/PBI";

export interface Employee {
  id: string;
  noId?: string; // No. ID karyawan (pengganti No. Scan)
  nik: string;
  noKk: string;
  nama: string;
  tempatLahir: string;
  tglLahir: string;
  alamat: string;
  noHp: string;
  email?: string;
  pendidikan: string;
  agama?: ReligionType;
  jenisKelamin?: GenderCode;
  ibuKandung: string;
  tglJoin: string;
  tglKeluar?: string; // Tanggal OFF / Resign / Nonaktif
  lokasiId: string;
  bagian?: string; // Divisi / Bagian kerja
  jabatan?: string;
  isInternalStaff?: boolean;
  staffAccountId?: string;
  attendanceGpsMode?: AttendanceGpsMode;
  allowedAttendanceLokasiIds?: string[];
  workRuleId?: string;
  salaryStructureId?: string;
  staffSalaryPackage?: StaffSalaryPackage;
  defaultShiftId?: string;
  bank: string;
  noRek: string;
  namaRek?: string; // Nama pemilik di rekening bank
  ukuranBaju?: ShirtSize;
  seragamSudah?: boolean; // Status seragam sudah diterima
  nameTagSudah?: boolean; // Status name tag sudah diterima
  bpjsTkSegment?: BpjsTkSegment; // none | PU (PKWT/PKWTT) | BPU (Harian JKK & JKM)
  bpjsTkNumber?: string; // No. KPJ / BPJS Ketenagakerjaan
  bpjsKesStatus?: BpjsKesStatus; // none | PPU | Mandiri/PBI
  bpjsKesNumber?: string; // No. Kartu BPJS Kesehatan
  status: EmployeeStatus;
  statusReason?: string;
  password: string;
  photo?: string;
  cvFileName?: string;
  cvDataUrl?: string;
  cvSize?: number;
  ktpFileName?: string;
  ktpDataUrl?: string;
  ktpSize?: number;
  ktpMimeType?: string;
  registeredAt?: string;
  // Manajemen Kontrak, Pajak PTKP & Kuota Cuti Tahunan
  contractType?: ContractType;
  contractNumber?: string;
  contractStartDate?: string; // YYYY-MM-DD
  contractEndDate?: string; // YYYY-MM-DD (untuk PKWT/Harian)
  ptkpStatus?: PtkpStatus;
  annualLeaveQuota?: number; // Override kuota cuti tahunan (default mengikuti pengaturan perusahaan, 12 hari)
}

export interface AttendanceRecord {
  id: string;
  karyawanId: string;
  lokasiId: string;
  tanggal: string;
  status: string; // '6'..'12' | 'Penuh' | 'Setengah Hari' | 'Kurang Jam' | 'Masuk' | 'Libur' | 'Izin' | 'Sakit' | 'Cuti' | 'Alpa'
  durasiJam: number;
  nominalUpah: number; // Upah bersih hari itu = max(0, nominalPokok + nominalLembur - nominalDendaTelat)
  nominalPokok?: number;
  nominalLembur?: number;
  nominalDendaTelat?: number;
  overtimeHours?: number;
  overtimeApproved?: boolean;
  lateMinutes?: number;
  earlyOutMinutes?: number;
  shiftId?: string;
  shiftName?: string;
  workRuleId?: string;
  wageMode?: WageMode;
  blockFactor?: number; // 1 | 0.5 | 0
  jamMasuk: string;
  jamPulang: string;
  catatan: string;
  checkInMethod?: "batch" | "photo_gps";
  photoIn?: string;
  photoOut?: string;
  latIn?: number;
  lngIn?: number;
  distanceIn?: number;
  latOut?: number;
  lngOut?: number;
  distanceOut?: number;
  isSimulatedGps?: boolean;
  manualOverride?: boolean;
  manualOverrideBy?: string;
  manualOverrideAt?: string;
  manualOverrideReason?: string;
  manualOverrideLocked?: boolean;
  archivedEvidence?: {
    status?: string;
    jamMasuk?: string;
    jamPulang?: string;
    photoIn?: string;
    photoOut?: string;
    latIn?: number;
    lngIn?: number;
    distanceIn?: number;
    latOut?: number;
    lngOut?: number;
    distanceOut?: number;
    catatan?: string;
  };
}

export interface AttendanceCorrection {
  id: string;
  karyawanId: string;
  lokasiId: string;
  tanggal: string;
  statusLama: string;
  statusDiajukan: string;
  alasan: string;
  status: "Menunggu" | "Disetujui" | "Ditolak";
  alasanTolak: string;
  createdAt: string;
}

export type LeaveType =
  | "Izin (Full)"
  | "Izin Terlambat"
  | "Sakit"
  | "Cuti"
  | "Lembur"
  | "Tukar Shift";

export type LeaveRequestStatus = "Menunggu" | "Diproses" | "Disetujui" | "Ditolak" | "Dibatalkan";

export interface LeaveRequest {
  id: string;
  kode: string;
  karyawanId: string;
  lokasiId: string;
  jenis: LeaveType;
  tanggalMulai: string;
  tanggalSelesai: string;
  jumlahHari: number;
  jamDatang?: string;
  lemburJam?: number;
  lemburMulai?: string;
  lemburSelesai?: string;
  estimasiUpahLembur?: number;
  shiftDimintaId?: string;
  shiftSebelumnyaId?: string;
  alasan: string;
  lampiran?: string;
  status: LeaveRequestStatus;
  alasanTolak?: string;
  createdAt: string;
  updatedAt?: string;
}

export type LoanStatus = "Menunggu" | "Diproses" | "Dicairkan" | "Ditolak" | "Dibatalkan";

export type LoanLimitBasis = "gross" | "net_before_kasbon";

export interface LoanInstallmentItem {
  periode: string; // YYYY-MM
  ke: number;
  nominal: number;
  status: "Terjadwal" | "Dipotong";
}

export interface LoanRequest {
  id: string;
  kode: string;
  karyawanId: string;
  periode: string;
  nominal: number;
  biayaAdmin: number;
  bungaPercent?: number;
  bungaNominal?: number;
  totalPotong?: number; // Pokok + Bunga yang dipotong di Payroll (Admin dipotong di awal transfer)
  tenorMonths?: number; // 1 = lunas 1 periode, 2..6 = cicilan multi-bulan
  installmentPerMonth?: number; // Cicilan rata-rata per bulan
  installmentSchedule?: LoanInstallmentItem[];
  diterima: number;
  limitSaatAjuan: number;
  bank: string;
  noRek: string;
  tanggal: string;
  status: LoanStatus;
  buktiTransfer: string;
  alasanTolak: string;
  catatan: string;
  dicairkanAt: string;
}

export type ThrPolicyMode = "disabled" | "permenaker" | "custom";

export interface ThrRecord {
  id: string;
  karyawanId: string;
  tahun: number;
  periodeBulan: string; // YYYY-MM
  basisUpah: number;
  masaKerjaBulan: number;
  nominalThr: number;
  includeInPayroll: boolean;
  isCustomNominal?: boolean;
  scheme?: ThrPolicyMode; // "permenaker" | "custom" | "disabled"
  status: "Draft" | "Dicairkan" | "Nonaktif";
  catatan?: string;
  createdAt: string;
  paidAt?: string;
}

export interface DeductionRecord {
  id: string;
  karyawanId: string;
  periode: string;
  jenis: string;
  nominal: number;
  isSystemKasbon: boolean;
  pinjamanId: string | null;
  keterangan: string;
}

export interface DeductionPreset {
  id: string;
  nama: string;
  defaultNominal?: number;
}

export interface AppSettings {
  companyName: string;
  // Logo perusahaan kustom (Data URL hasil unggahan di Pengaturan; kosong = pakai logo bawaan)
  companyLogo?: string;
  // Profil Kop Surat, Legalitas & Rekening Invoice (semua opsional — tampil di cetakan hanya jika diisi)
  companyAddress?: string;
  companyCity?: string;
  companyPhone?: string;
  companyEmail?: string;
  companyNpwp?: string;
  isPkp?: boolean;
  invoiceBankName?: string;
  invoiceBankAccount?: string;
  invoiceBankHolder?: string;
  businessMode?: BusinessMode;
  koperasiOpenDay: number;
  koperasiCloseDay: number;
  weekdaysOnly: boolean;
  overrideMode: "auto" | "force_open" | "force_closed";
  limitPercent: number;
  limitBasis?: LoanLimitBasis;
  maxLoanNominal?: number; // Opsional batas plafon nominal maksimal (Rp); 0 = tanpa batas nominal
  loanInterestPercent?: number; // Tarif bunga / jasa koperasi flat (%) per pengajuan
  maxLoanTenorMonths?: number; // Maksimal tenor cicilan kasbon (1..6 bulan; default 3)
  defaultAnnualLeaveQuota?: number; // Kuota cuti tahunan bawaan (default 12 hari/tahun)
  pph21Enabled?: boolean; // Aktifkan perhitungan otomatis PPh 21 skema TER (PMK 168/2023)
  pph21Method?: Pph21Method; // "gross" (potong karyawan) | "company_borne" (ditanggung perusahaan)
  thrPolicyMode?: ThrPolicyMode; // Legacy global fallback
  thrPolicyInternal?: ThrPolicyMode; // Kebijakan default THR khusus Staff Internal
  thrPolicyMitra?: ThrPolicyMode; // Kebijakan default THR khusus Karyawan Mitra
  thrDefaultFlatNominal?: number; // Legacy global flat fallback
  thrDefaultFlatInternal?: number; // Nominal flat acuan Staff Internal saat mode = "custom"
  thrDefaultFlatMitra?: number; // Nominal flat acuan Karyawan Mitra saat mode = "custom"
  minLoan: number;
  loanStep: number;
  flatAdminFee: number;
  payrollLocked: boolean;
  payrollLockedBy: string;
  payrollLockedAt: string;
  lastBackupAt?: string;
  lastBackupFile?: string;
  accountPhotos?: Record<string, string>;
  accountPasswords?: Record<string, string>;
  deductionPresets?: DeductionPreset[];
  staffDeductionPolicy?: StaffDeductionPolicy;
  attendanceReminderMode?: "shift" | "custom";
  attendanceReminderTime?: string;
  attendanceReminderBufferMinutes?: number;
  attendanceRuleNote?: string;
}

export interface AuditLog {
  id: string;
  time: string;
  actor: string;
  role: string;
  modul: string;
  aksi: string;
  target: string;
  detail: string;
}

export type SalaryComponentCategory = "earning" | "deduction";

export type SalaryComponentCalcType =
  | "fixed_monthly"
  | "per_day_present"
  | "per_full_day"
  | "percent_of_base"
  | "manual";

export interface SalaryComponent {
  id: string;
  kode: string;
  nama: string;
  kategori: SalaryComponentCategory;
  calcType: SalaryComponentCalcType;
  defaultValue: number;
  active: boolean;
  keterangan?: string;
}

export interface StaffCustomAllowance {
  id: string;
  nama: string;
  nominal: number;
}

export interface StaffRoutineDeduction {
  id: string;
  nama: string;
  nominal: number;
  active: boolean;
}

/** Kebijakan potongan & aturan seragam untuk seluruh Staff Internal (cukup diatur di 1 tempat). */
export interface StaffDeductionPolicy {
  deductAlpaProrata: boolean;
  monthlyWorkingDays: number;
  bpjsJhtEnabled: boolean;
  bpjsJhtPercent: number;
  bpjsKesEnabled: boolean;
  bpjsKesPercent: number;
  bpjsJpEnabled: boolean;
  bpjsJpPercent: number;
  routineDeductions: StaffRoutineDeduction[];
}

export interface StaffSalaryPackage {
  /** Gaji pokok bulanan wajib diisi secara eksplisit per staff (> 0), tanpa fallback template */
  monthlyBaseSalary: number;
  /** Tunjangan tetap khusus orang ini (kosong = Rp 0) */
  allowances: StaffCustomAllowance[];
  /** Aturan lembur per orang: false = All-in, true = dibayar per jam */
  allowOvertime: boolean;
  overtimeHourlyRate: number;
  /** 1 saklar sederhana: ikut potongan BPJS sesuai Kebijakan Kantor (default true) */
  enrollBpjs?: boolean;
  /** Legacy fields (dipertahankan opsional untuk migrasi data lama; perhitungan aktif memakai StaffDeductionPolicy terpusat) */
  deductAlpaProrata?: boolean;
  monthlyWorkingDays?: number;
  bpjsJhtPercent?: number;
  bpjsJpPercent?: number;
  bpjsKesPercent?: number;
}

export interface SalaryStructureComponentItem {
  componentId: string;
  value: number;
  active: boolean;
}

export interface SalaryStructure {
  id: string;
  kode: string;
  nama: string;
  lokasiId?: string;
  salaryType?: SalaryBaseType; // "daily" (default) | "monthly_fixed" (staff bulanan tetap)
  monthlyBaseSalary?: number;
  monthlyWorkingDays?: number; // Pembagi prorata alpa (default 25)
  deductAlpaProrata?: boolean; // Potong prorata saat Alpa (default true)
  allowOvertime?: boolean; // true = dapat lembur/jam, false = All-in (tanpa lembur)
  workRuleId: string;
  dailyRate: number;
  overtimeHourlyRate: number;
  graceMinutes: number;
  latePenaltyMode: LatePenaltyMode;
  latePenaltyPerMinute: number;
  latePenaltyBlockMinutes: number;
  latePenaltyPerBlock: number;
  earlyOutPenaltyEnabled: boolean;
  components: SalaryStructureComponentItem[];
  isDefaultForLocation?: boolean;
  active: boolean;
}

export type PayrollCycleType = "monthly" | "biweekly" | "weekly";
export type PayrollPeriodStatus = "Draft" | "Diproses" | "Terkunci" | "Dibayar";

export interface PayrollPeriod {
  id: string;
  kode: string;
  nama: string;
  periodeBulan: string; // YYYY-MM
  lokasiId?: string; // "" or undefined = semua perusahaan
  cycleType: PayrollCycleType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  payDate: string; // YYYY-MM-DD
  status: PayrollPeriodStatus;
  lockedBy?: string;
  lockedAt?: string;
  paidAt?: string;
  catatan?: string;
}

export interface PayrollComponentLine {
  id: string;
  kode: string;
  nama: string;
  kategori: SalaryComponentCategory;
  nominal: number;
  detail: string;
}

export interface PayrollSummary {
  hadir: number;
  hariPenuh: number;
  hariSetengah: number;
  hariKurangJam: number;
  libur: number;
  tidakHadir: number;
  totalHari: number;
  totalJam: number;
  totalJamLembur: number;
  totalMenitTelat: number;
  upahPokok: number;
  upahLembur: number;
  tunjanganTotal: number;
  dendaTelat: number;
  gajiKotor: number;
  potonganStrukturTotal: number;
  potNonKasbon: number;
  potKasbon: number;
  totalPotongan: number;
  gajiBersih: number;
  pots: DeductionRecord[];
  earningLines: PayrollComponentLine[];
  deductionLines: PayrollComponentLine[];
  structureId?: string;
  structureName?: string;
  salaryType?: SalaryBaseType;
  isIndividualStaffPackage?: boolean;
  monthlyBaseSalary?: number;
  alpaDays?: number;
  potonganAlpa?: number;
  isAllInOvertime?: boolean;
  periodId?: string;
  periodLabel?: string;
  periodRange?: string;
  totalKasbonAktif: number;
  gajiBersihSebelumKasbon: number;
  limitBasis: LoanLimitBasis;
  basisGajiLimit: number;
  maxLoanNominal: number;
  maxCap: number;
  sisaLimit: number;
  // THR & PPh 21 (TER PMK 168/2023)
  thrNominal?: number;
  ptkpStatus?: PtkpStatus;
  pph21Kategori?: "A" | "B" | "C";
  pph21RatePercent?: number;
  pph21Nominal?: number;
  pph21Method?: Pph21Method;
}

export type FinanceAccountType = "cash" | "bank" | "ewallet";

export interface FinanceAccount {
  id: string;
  kode: string;
  nama: string;
  type: FinanceAccountType;
  bankName?: string;
  accountNumber?: string;
  accountHolder?: string;
  openingBalance: number;
  openingDate: string; // YYYY-MM-DD
  active: boolean;
  notes?: string;
}

export type FinanceCategoryGroup =
  | "income"
  | "cogs"
  | "opex"
  | "tax"
  | "asset"
  | "liability"
  | "equity";

export interface FinanceCategory {
  id: string;
  kode: string;
  nama: string;
  group: FinanceCategoryGroup;
  isSystem?: boolean;
  active: boolean;
  description?: string;
}

export type FinanceTxKind = "in" | "out" | "transfer" | "equity_in" | "equity_out";
export type FinanceTxStatus = "Draft" | "Menunggu Approval" | "Disetujui" | "Dibayar" | "Ditolak";
export type FinanceTxSourceType =
  | "manual"
  | "reimbursement"
  | "recurring"
  | "transfer"
  | "equity"
  | "tax_settlement"
  | "bpjs_settlement"
  | "payroll_settlement"
  | "asset_purchase"
  | "liability_payment"
  | "reconciliation"
  | "invoice_payment"
  | "loan_disbursement";

export interface FinanceTransaction {
  id: string;
  kode: string;
  tanggal: string; // YYYY-MM-DD
  periode: string; // YYYY-MM
  kind: FinanceTxKind;
  status: FinanceTxStatus;
  accountId: string;
  toAccountId?: string; // Khusus transfer antar akun
  categoryId: string;
  lokasiId?: string; // Opsional untuk laba rugi per mitra / lokasi
  nominal: number; // Nominal utama (gross/pokok)
  ppnNominal?: number; // PPN Masukan (untuk out) atau Keluaran (untuk in non-UCC)
  pphNominal?: number; // Potongan PPh bila ada
  description: string;
  counterparty?: string; // Vendor / Pelanggan / Nama Karyawan pengaju
  attachmentName?: string;
  attachmentDataUrl?: string;
  sourceType: FinanceTxSourceType;
  sourceId?: string;
  createdBy: string;
  createdAt: string;
  approvedBy?: string;
  approvedAt?: string;
  paidAt?: string;
  rejectReason?: string;
  isLocked?: boolean;
}

export interface InvoicePayment {
  id: string;
  uccRecordId: string;
  lokasiId: string;
  periode: string; // Periode invoice (YYYY-MM)
  invoiceNumber: string;
  tanggalBayar: string; // YYYY-MM-DD
  periodeBayar: string; // YYYY-MM
  accountId: string;
  nominalKas: number; // Uang riil masuk ke rekening
  pph23Nominal: number; // Potongan PPh 23 klien
  bankFeeOrAdjustment: number; // Biaya bank / denda SLA / pembulatan
  buktiPotongNo?: string;
  buktiPotongDate?: string;
  referenceNo?: string;
  attachmentName?: string;
  attachmentDataUrl?: string;
  notes?: string;
  createdBy: string;
  createdAt: string;
}

export type FixedAssetCategory =
  | "Kendaraan"
  | "Elektronik & IT"
  | "Furnitur"
  | "Mesin & Peralatan"
  | "Inventaris Seragam";

export interface FixedAsset {
  id: string;
  kode: string;
  nama: string;
  category: FixedAssetCategory;
  purchaseDate: string; // YYYY-MM-DD
  purchaseCost: number;
  residualValue: number;
  usefulLifeMonths: number;
  accountId?: string; // Kosong jika aset lama sebelum sistem dipakai
  lokasiId?: string;
  recordPurchaseCashOut?: boolean; // true = sudah otomatis dicatat di kas keluar
  active: boolean;
  notes?: string;
}

export interface LiabilityPayment {
  id: string;
  tanggal: string;
  periode: string;
  accountId: string;
  principalNominal: number;
  interestNominal: number;
  notes?: string;
  createdBy: string;
  createdAt: string;
}

export interface FinanceLiability {
  id: string;
  kode: string;
  nama: string;
  creditor: string;
  kind: "Hutang Usaha" | "Pinjaman Bank" | "Leasing Kendaraan" | "Lainnya";
  startDate: string;
  dueDate?: string;
  principalTotal: number;
  monthlyInstallment?: number;
  lokasiId?: string;
  payments: LiabilityPayment[];
  notes?: string;
  active: boolean;
}

export interface RecurringExpense {
  id: string;
  nama: string;
  categoryId: string;
  accountId: string;
  lokasiId?: string;
  nominal: number;
  dueDay: number; // 1..28
  counterparty?: string;
  notes?: string;
  active: boolean;
}

export interface FinancePeriodLock {
  periode: string; // YYYY-MM
  locked: boolean;
  lockedBy: string;
  lockedAt: string;
  notes?: string;
}

export interface FinanceSettings {
  autoApproveLimit: number; // Di bawah atau sama dengan nilai ini, Finance boleh langsung bayar
  defaultInvoiceAccountId: string;
  defaultPayrollAccountId: string;
  defaultLoanAccountId: string;
  defaultOperatingAccountId: string;
}

export interface AppDataState {
  session: SessionUser | null;
  locations: LocationItem[];
  shifts: ShiftDefinition[];
  workRules: WorkRule[];
  shiftSchedules: ShiftAssignment[];
  salaryComponents?: SalaryComponent[];
  salaryStructures?: SalaryStructure[];
  payrollPeriods?: PayrollPeriod[];
  activePayrollPeriodId?: string;
  banks: string[];
  employees: Employee[];
  attendance: AttendanceRecord[];
  corrections: AttendanceCorrection[];
  leaveRequests: LeaveRequest[];
  loans: LoanRequest[];
  deductions: DeductionRecord[];
  thrRecords?: ThrRecord[];
  staffAccounts?: StaffAccount[];
  mitraAccounts?: MitraAccount[];
  uccRecords?: UccDocumentRecord[];
  financeAccounts?: FinanceAccount[];
  financeCategories?: FinanceCategory[];
  financeTransactions?: FinanceTransaction[];
  invoicePayments?: InvoicePayment[];
  fixedAssets?: FixedAsset[];
  financeLiabilities?: FinanceLiability[];
  recurringExpenses?: RecurringExpense[];
  financePeriodLocks?: FinancePeriodLock[];
  financeSettings?: FinanceSettings;
  settings: AppSettings;
  auditLogs: AuditLog[];
}
