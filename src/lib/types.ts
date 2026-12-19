export type Role = "super_admin" | "korlap" | "finance" | "employee";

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
  active: boolean;
}

export type EmployeeStatus = "Aktif" | "Cuti" | "Nonaktif" | "Resign";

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
  bank: string;
  noRek: string;
  status: EmployeeStatus;
  password: string;
}

export interface AttendanceRecord {
  id: string;
  karyawanId: string;
  lokasiId: string;
  tanggal: string;
  status: string; // '6'..'12' | 'Masuk' | 'Libur' | 'Izin' | 'Sakit' | 'Alpa'
  durasiJam: number;
  nominalUpah: number;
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

export type LeaveType = "Izin (Full)" | "Izin Terlambat" | "Sakit" | "Cuti";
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

export interface AppSettings {
  companyName: string;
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

export interface PayrollSummary {
  hadir: number;
  libur: number;
  tidakHadir: number;
  totalHari: number;
  totalJam: number;
  gajiKotor: number;
  potNonKasbon: number;
  potKasbon: number;
  totalPotongan: number;
  gajiBersih: number;
  pots: DeductionRecord[];
  totalKasbonAktif: number;
  maxCap: number;
  sisaLimit: number;
}

export interface AppDataState {
  session: SessionUser | null;
  locations: LocationItem[];
  banks: string[];
  employees: Employee[];
  attendance: AttendanceRecord[];
  corrections: AttendanceCorrection[];
  leaveRequests: LeaveRequest[];
  loans: LoanRequest[];
  deductions: DeductionRecord[];
  settings: AppSettings;
  auditLogs: AuditLog[];
}
