export type Role = "super_admin" | "korlap" | "finance" | "mitra" | "employee";
export type BusinessMode = "direct" | "outsourcing" | "hybrid";
export type LocationUnitType = "internal" | "mitra";

export interface SessionUser {
  id: string;
  username: string;
  name: string;
  role: Role;
  roleLabel: string;
  scopeLabel: string;
  lokasiId?: string;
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
  active: boolean;
}

export type EmployeeStatus = "Aktif" | "Cuti" | "Nonaktif" | "Resign" | "Menunggu ACC" | "Ditolak";

export interface Employee {
  id: string;
  nik: string;
  noKk: string;
  nama: string;
  tempatLahir: string;
  tglLahir: string;
  alamat: string;
  noHp: string;
  pendidikan: string;
  ibuKandung: string;
  tglJoin: string;
  lokasiId: string;
  workRuleId?: string;
  salaryStructureId?: string;
  defaultShiftId?: string;
  bank: string;
  noRek: string;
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

export interface LoanRequest {
  id: string;
  kode: string;
  karyawanId: string;
  periode: string;
  nominal: number;
  biayaAdmin: number;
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
  attendanceReminderMode?: "shift" | "custom";
  attendanceReminderTime?: string;
  attendanceReminderBufferMinutes?: number;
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
  periodId?: string;
  periodLabel?: string;
  periodRange?: string;
  totalKasbonAktif: number;
  maxCap: number;
  sisaLimit: number;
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
  mitraAccounts?: MitraAccount[];
  uccRecords?: UccDocumentRecord[];
  settings: AppSettings;
  auditLogs: AuditLog[];
}
