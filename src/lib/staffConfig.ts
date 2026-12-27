import type {
  AppModulePermission,
  AttendanceGpsMode,
  BusinessMode,
  LocationItem,
  SessionUser,
  StaffAccount,
  StaffRoleTemplate,
} from "./types";

export const JABATAN_SUGGESTIONS: string[] = [
  "Admin Perusahaan",
  "HRD / Personalia",
  "Admin Keuangan",
  "Korlap",
  "Supervisor",
  "Kepala Cabang",
  "Admin Operasional",
  "Staff Rekrutmen",
  "Marketing",
  "Driver / Kurir",
];

export const ALL_MODULE_PERMISSIONS: {
  id: AppModulePermission;
  label: string;
  desc: string;
}[] = [
  { id: "overview", label: "Dashboard", desc: "Ringkasan operasional & pengingat absen" },
  { id: "employees", label: "Data Karyawan", desc: "Master karyawan & ACC pendaftaran baru" },
  { id: "absensi", label: "Absensi & Shift", desc: "Input harian, roster shift, koreksi & riwayat" },
  { id: "ucc", label: "UCC & Invoice Mitra", desc: "Rekap kehadiran, UCC & penagihan mitra" },
  { id: "koperasi", label: "Koperasi Kasbon", desc: "Proses & pencairan kasbon karyawan" },
  { id: "payroll", label: "Payroll & Gaji", desc: "Rekap gaji, struktur gaji & potongan" },
  { id: "finance", label: "Keuangan & Laba Rugi", desc: "Kas/bank, piutang AR, operasional, pajak, aset & laporan" },
  { id: "settings", label: "Pengaturan", desc: "Mode bisnis, lokasi, akun staff & backup" },
  { id: "audit", label: "Audit Log", desc: "Riwayat aktivitas perubahan data sistem" },
];

export const ROLE_DEFAULT_PERMISSIONS: Record<StaffRoleTemplate, AppModulePermission[]> = {
  super_admin: ["overview", "employees", "absensi", "ucc", "koperasi", "payroll", "finance", "settings", "audit"],
  hr_admin: ["overview", "employees", "absensi", "ucc"],
  korlap: ["overview", "employees", "absensi", "ucc"],
  finance: ["overview", "employees", "absensi", "ucc", "koperasi", "payroll", "finance", "audit"],
};

export function getStaffRoleMeta(
  role: StaffRoleTemplate,
  businessMode: BusinessMode = "hybrid"
): {
  label: string;
  shortLabel: string;
  desc: string;
  defaultScope: "all" | "scoped";
} {
  const isDirect = businessMode === "direct";
  switch (role) {
    case "super_admin":
      return {
        label: isDirect ? "Owner / Admin Perusahaan" : "Admin Perusahaan",
        shortLabel: "Admin",
        desc: "Akses penuh seluruh lokasi, pengaturan sistem, kelola akun staff & kunci payroll.",
        defaultScope: "all",
      };
    case "hr_admin":
      return {
        label: "Admin HR / Personalia",
        shortLabel: "HRD",
        desc: "Kelola master karyawan, ACC pendaftaran, shift & absensi di seluruh unit (tanpa akses pencairan kasbon/pengaturan).",
        defaultScope: "all",
      };
    case "korlap":
      return {
        label: isDirect ? "Kepala Cabang / Supervisor" : "Korlap / Supervisor Lokasi",
        shortLabel: isDirect ? "Supervisor" : "Korlap",
        desc: isDirect
          ? "Kelola tim, absensi & persetujuan izin khusus cabang/divisi tugasnya."
          : "Kelola karyawan, input absen, koreksi & UCC khusus lokasi tugasnya (tidak bisa lihat gaji staff internal).",
        defaultScope: "scoped",
      };
    case "finance":
      return {
        label: isDirect ? "Admin Keuangan" : "Admin Keuangan & Billing",
        shortLabel: "Keuangan",
        desc: isDirect
          ? "Kelola buku kas/bank, operasional, kasbon koperasi, payroll & laporan laba rugi."
          : "Kelola buku kas/bank, piutang invoice mitra, operasional, kasbon, payroll & laporan laba rugi.",
        defaultScope: "all",
      };
  }
}

export const ATTENDANCE_GPS_MODE_LABELS: Record<
  AttendanceGpsMode,
  { label: string; shortLabel: string; desc: string }
> = {
  locked: {
    label: "Terkunci 1 Lokasi",
    shortLabel: "1 Lokasi",
    desc: "Wajib berada di dalam radius geofence lokasi penempatan utama (Kantor Pusat / Site).",
  },
  multi: {
    label: "Multi-Lokasi (Kantor + Site)",
    shortLabel: "Multi-Lokasi",
    desc: "Boleh absen di lokasi penempatan utama atau di lokasi tambahan yang dipilih.",
  },
  mobile: {
    label: "Mobile / Dinas Luar (Bebas Radius)",
    shortLabel: "Mobile",
    desc: "Tidak diblokir radius geofence, tetap wajib selfie real-time & merekam titik GPS.",
  },
};

export function getEffectivePermissions(session: SessionUser | null): AppModulePermission[] {
  if (!session) return [];
  if (session.role === "employee" || session.role === "mitra") return [];
  if (session.permissions && session.permissions.length > 0) {
    return session.permissions;
  }
  return ROLE_DEFAULT_PERMISSIONS[session.role as StaffRoleTemplate] || [];
}

export function hasModuleAccess(
  session: SessionUser | null,
  mod: AppModulePermission,
  businessMode: BusinessMode = "hybrid"
): boolean {
  if (!session) return false;
  if (mod === "ucc" && businessMode === "direct") return false;
  if (session.role === "super_admin") return true;
  return getEffectivePermissions(session).includes(mod);
}

/** Kembalikan daftar ID lokasi yang dibatasi untuk sesi ini (null = akses semua lokasi). */
export function getSessionScopedLocationIds(session: SessionUser | null): string[] | null {
  if (!session) return null;
  if (session.lokasiIds && session.lokasiIds.length > 0) return session.lokasiIds;
  if (session.role === "korlap" && session.lokasiId) return [session.lokasiId];
  return null;
}

/** Apakah sesi boleh melihat data & gaji Staff Internal (Korlap lokasi dibatasi agar privasi kantor terjaga). */
export function canViewInternalStaff(session: SessionUser | null): boolean {
  if (!session) return false;
  if (session.role === "super_admin" || session.role === "hr_admin" || session.role === "finance") {
    return true;
  }
  return false;
}

export function formatStaffScopeLabel(
  lokasiIds: string[] | undefined,
  locations: LocationItem[],
  role: StaffRoleTemplate
): string {
  const ids = (lokasiIds || []).filter(Boolean);
  if (ids.length === 0) {
    if (role === "finance") return "Koperasi & Payroll";
    return `Semua Lokasi (${locations.length})`;
  }
  const names = ids
    .map((id) => locations.find((l) => l.id === id)?.nama)
    .filter(Boolean) as string[];
  if (names.length === 0) return `Semua Lokasi (${locations.length})`;
  if (names.length === 1) return names[0];
  return `${names[0]} +${names.length - 1} lokasi`;
}

export function createDefaultStaffAccounts(): StaffAccount[] {
  return [
    {
      id: "usr-super",
      username: "3204990101850000",
      password: "54321",
      nama: "Yudi Pratama",
      jabatan: "Admin Perusahaan / Direktur",
      noHp: "081220001001",
      role: "super_admin",
      active: true,
      isSystemDefault: true,
    },
    {
      id: "usr-hr",
      username: "3204990105940001",
      password: "12345",
      nama: "Siti Rahmawati",
      jabatan: "HRD / Personalia",
      noHp: "081220001002",
      role: "hr_admin",
      attendanceGpsMode: "locked",
      linkedEmployeeId: "emp-staff-hr",
      active: true,
      isSystemDefault: true,
    },
    {
      id: "usr-korlap",
      username: "3204990208910002",
      password: "12345",
      nama: "Asep Supriatna",
      jabatan: "Korlap Operasional",
      noHp: "081220001003",
      role: "korlap",
      lokasiIds: ["loc-1"],
      attendanceGpsMode: "multi",
      allowedAttendanceLokasiIds: ["loc-hq", "loc-1"],
      linkedEmployeeId: "emp-staff-korlap",
      active: true,
      isSystemDefault: true,
    },
    {
      id: "usr-finance",
      username: "3204990311930003",
      password: "12345",
      nama: "Rina Marlina",
      jabatan: "Admin Keuangan",
      noHp: "081220001004",
      role: "finance",
      attendanceGpsMode: "locked",
      linkedEmployeeId: "emp-staff-fin",
      active: true,
      isSystemDefault: true,
    },
  ];
}
