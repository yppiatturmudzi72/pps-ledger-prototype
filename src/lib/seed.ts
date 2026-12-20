import type {
  AppDataState,
  AppSettings,
  AttendanceCorrection,
  AttendanceRecord,
  AuditLog,
  DeductionRecord,
  Employee,
  LeaveRequest,
  LoanRequest,
  LocationItem,
  MitraAccount,
  PayrollSummary,
  SessionUser,
  ShiftAssignment,
  UccDocumentRecord,
} from "./types";
import {
  DEFAULT_SHIFTS,
  DEFAULT_WORK_RULES,
  calcDailyWageByRule,
  resolveEmployeeShiftForDate,
  resolveEmployeeWorkRule,
} from "./workRules";
import {
  calculateLocationUcc,
  createPresetUccConfig,
  makeDefaultInvoiceNumber,
  makeDefaultUccNumber,
} from "./ucc";
import {
  DEFAULT_SALARY_COMPONENTS,
  computeStructureComponents,
  createDefaultPayrollPeriods,
  createDefaultSalaryStructures,
  getStructureBpjsInfo,
  resolveActivePayrollPeriod,
  resolveEmployeeSalaryStructure,
} from "./payrollConfig";

export const CURRENT_PERIOD = "2026-12";
export const TODAY_DATE = "2026-12-16"; // Rabu, 16 Desember 2026
export const DEFAULT_COMPANY_LOGO = "./logo-mark.png";

export function resolveCompanyLogo(logo?: string | null): string {
  const trimmed = (logo || "").trim();
  return trimmed.length > 0 ? trimmed : DEFAULT_COMPANY_LOGO;
}

export interface DemoAccountInfo {
  username: string;
  password: string;
  user: SessionUser;
  hint: string;
}

export const STAFF_ACCOUNTS: DemoAccountInfo[] = [
  {
    username: "admin",
    password: "54321",
    hint: "Akses penuh 8 lokasi, pengaturan & audit perusahaan",
    user: {
      id: "usr-super",
      username: "admin",
      name: "Yudi Pratama",
      role: "super_admin",
      roleLabel: "Admin Perusahaan",
      scopeLabel: "Semua Lokasi (8)",
    },
  },
  {
    username: "korlap",
    password: "12345",
    hint: "Kelola karyawan, absen & koreksi DC JNT",
    user: {
      id: "usr-korlap",
      username: "korlap",
      name: "Asep Supriatna",
      role: "korlap",
      roleLabel: "Korlap / Admin HR",
      scopeLabel: "DC JNT KATAPANG",
      lokasiId: "loc-1",
    },
  },
  {
    username: "keuangan",
    password: "12345",
    hint: "Proses/cairkan kasbon, potongan & payroll",
    user: {
      id: "usr-finance",
      username: "keuangan",
      name: "Rina Marlina",
      role: "finance",
      roleLabel: "Admin Keuangan",
      scopeLabel: "Koperasi & Payroll",
    },
  },
];

export const DEMO_EMPLOYEE_LOGIN = {
  username: "3204011205960001",
  password: "12345",
  name: "Budi Santoso",
  roleLabel: "Karyawan",
  hint: "Absen foto GPS pabrik, dashboard interaktif, slip & kasbon",
};

export function createSeedData(): AppDataState {
  const baseLocations: LocationItem[] = [
    { id: "loc-1", kode: "JNT-KTP", nama: "DC JNT KATAPANG", alamat: "Jl. Terusan Kopo Km 11, Katapang, Kab. Bandung", lat: -6.99325, lng: 107.56214, radiusMeters: 150, rate12h: 100000, jamMasuk: "08:00", jamPulang: "20:00", shiftIds: ["shf-pagi-8", "shf-siang-8", "shf-malam-8", "shf-panjang-12"], defaultWorkRuleId: "wr-12h-hourly", graceMinutes: 10, latePenaltyMode: "per_minute", latePenaltyPerMinute: 500, latePenaltyBlockMinutes: 30, latePenaltyPerBlock: 15000, earlyOutPenaltyEnabled: false, unitType: "mitra", active: true },
    { id: "loc-2", kode: "SBT-BDG", nama: "SETIA BUSANA TEX", alamat: "Jl. Raya Banjaran Km 12, Baleendah, Kab. Bandung", lat: -7.01248, lng: 107.61942, radiusMeters: 200, rate12h: 100000, jamMasuk: "08:00", jamPulang: "16:00", shiftIds: ["shf-pagi-8", "shf-siang-8", "shf-malam-8"], defaultWorkRuleId: "wr-8h-block", graceMinutes: 15, latePenaltyMode: "per_block", latePenaltyPerMinute: 1000, latePenaltyBlockMinutes: 30, latePenaltyPerBlock: 15000, earlyOutPenaltyEnabled: true, unitType: "mitra", active: true },
    { id: "loc-3", kode: "LKJ-CMH", nama: "LKJ", alamat: "Jl. Industri Cimahi Selatan No. 18, Cimahi", lat: -6.90612, lng: 107.53588, radiusMeters: 150, rate12h: 100000, jamMasuk: "08:00", jamPulang: "16:00", shiftIds: ["shf-pagi-8", "shf-siang-8", "shf-malam-8"], defaultWorkRuleId: "wr-8h-block", graceMinutes: 15, latePenaltyMode: "per_block", latePenaltyPerMinute: 500, latePenaltyBlockMinutes: 30, latePenaltyPerBlock: 10000, earlyOutPenaltyEnabled: false, unitType: "mitra", active: true },
    { id: "loc-4", kode: "CAM-SEC", nama: "CAM SECURITY", alamat: "Jl. Raya Padalarang No. 88, Bandung Barat", lat: -6.84291, lng: 107.47935, radiusMeters: 200, rate12h: 105000, jamMasuk: "08:00", jamPulang: "20:00", shiftIds: ["shf-pagi-8", "shf-malam-8", "shf-panjang-12"], defaultWorkRuleId: "wr-12h-block", graceMinutes: 5, latePenaltyMode: "per_minute", latePenaltyPerMinute: 1000, latePenaltyBlockMinutes: 30, latePenaltyPerBlock: 25000, earlyOutPenaltyEnabled: true, unitType: "mitra", active: true },
    { id: "loc-5", kode: "CMB-PDL", nama: "COMBIPHAR", alamat: "Jl. Raya Simpang No. 383, Padalarang, Bandung Barat", lat: -6.85114, lng: 107.49261, radiusMeters: 250, rate12h: 110000, jamMasuk: "08:00", jamPulang: "16:00", shiftIds: ["shf-pagi-8", "shf-siang-8", "shf-malam-8", "shf-panjang-12"], defaultWorkRuleId: "wr-8h-block", graceMinutes: 10, latePenaltyMode: "per_block", latePenaltyPerMinute: 1000, latePenaltyBlockMinutes: 30, latePenaltyPerBlock: 20000, earlyOutPenaltyEnabled: true, unitType: "mitra", active: true },
    { id: "loc-6", kode: "RYL-SRG", nama: "ROYAL", alamat: "Jl. Raya Soreang-Banjaran Km 3, Soreang", lat: -7.02684, lng: 107.53192, radiusMeters: 150, rate12h: 100000, jamMasuk: "08:00", jamPulang: "20:00", shiftIds: ["shf-pagi-8", "shf-siang-8", "shf-panjang-12"], defaultWorkRuleId: "wr-12h-hourly", graceMinutes: 10, latePenaltyMode: "per_minute", latePenaltyPerMinute: 500, latePenaltyBlockMinutes: 30, latePenaltyPerBlock: 15000, earlyOutPenaltyEnabled: false, unitType: "mitra", active: true },
    { id: "loc-7", kode: "AMD-BDG", nama: "AMIDIS", alamat: "Jl. Soekarno-Hatta No. 720, Gedebage, Bandung", lat: -6.94218, lng: 107.68452, radiusMeters: 200, rate12h: 100000, jamMasuk: "08:00", jamPulang: "16:00", shiftIds: ["shf-pagi-8", "shf-siang-8", "shf-malam-8"], defaultWorkRuleId: "wr-8h-block", graceMinutes: 15, latePenaltyMode: "per_block", latePenaltyPerMinute: 500, latePenaltyBlockMinutes: 30, latePenaltyPerBlock: 15000, earlyOutPenaltyEnabled: false, unitType: "mitra", active: true },
    { id: "loc-8", kode: "MSK-KTP", nama: "MASKINDO (UNIT INTERNAL)", alamat: "Kawasan Industri Katapang Blok C2, Kab. Bandung", lat: -6.99874, lng: 107.55409, radiusMeters: 150, rate12h: 100000, jamMasuk: "08:00", jamPulang: "16:00", shiftIds: ["shf-pagi-8", "shf-siang-8", "shf-malam-8"], defaultWorkRuleId: "wr-8h-block", graceMinutes: 10, latePenaltyMode: "per_minute", latePenaltyPerMinute: 750, latePenaltyBlockMinutes: 30, latePenaltyPerBlock: 15000, earlyOutPenaltyEnabled: false, unitType: "internal", active: true },
  ];

  const locations: LocationItem[] = baseLocations.map((loc) => {
    const baseCfg =
      loc.id === "loc-5" || loc.id === "loc-4"
        ? createPresetUccConfig(loc, "full_unit_cost")
        : createPresetUccConfig(loc, "simple_mandays");

    if (loc.id === "loc-1") {
      return {
        ...loc,
        uccConfig: {
          ...baseCfg,
          contractNumber: "PKS/AGLP-JNT/2026/014",
          topDays: 14,
          slaTargetHeadcount: 4,
          slaMinAttendancePercent: 95,
          customSlaClauses: [
            {
              id: "sla-jnt-1",
              label: "SLA Penggantian Personel",
              target: "Maks. 2 hari kerja sejak pemberitahuan tertulis",
              active: true,
            },
            {
              id: "sla-jnt-2",
              label: "SLA Persetujuan UCC",
              target: "Maks. 3 hari kerja sejak pengajuan berkas",
              active: true,
            },
          ],
        },
      };
    }

    if (loc.id === "loc-5") {
      return {
        ...loc,
        uccConfig: {
          ...baseCfg,
          contractNumber: "PO-CMB/2026/XII/0089",
          mitraNpwp: "01.308.442.7-441.000",
          topDays: 30,
          slaTargetHeadcount: 2,
          slaMinAttendancePercent: 98,
          customSlaClauses: [
            {
              id: "sla-cmb-1",
              label: "Kepatuhan Seragam & APD",
              target: "100% wajib lengkap selama jam operasional pabrik",
              active: true,
            },
            {
              id: "sla-cmb-2",
              label: "SLA Penggantian Personel",
              target: "Maks. 1x24 jam untuk posisi kritikal shift",
              active: true,
            },
            {
              id: "sla-cmb-3",
              label: "SLA Verifikasi & Approval UCC",
              target: "Maks. 3 hari kerja setelah periode cut-off",
              active: true,
            },
          ],
        },
      };
    }

    return {
      ...loc,
      uccConfig: baseCfg,
    };
  });

  const banks = ["BCA", "BRI", "BNI", "Mandiri", "BTN", "SeaBank", "Bank Jago", "NeoBank"];

  const shifts = DEFAULT_SHIFTS.map((s) => ({ ...s }));
  const workRules = DEFAULT_WORK_RULES.map((w) => ({ ...w }));

  const employees: Employee[] = [
    { id: "emp-1", nik: "3204011205960001", noKk: "3204011205960091", nama: "Budi Santoso", tempatLahir: "Bandung", tglLahir: "1996-05-12", alamat: "Jl. Terusan Kopo No. 14, Katapang, Kab. Bandung", noHp: "081220110001", pendidikan: "SMA/SMK", ibuKandung: "Siti Aminah", tglJoin: "2024-02-01", lokasiId: "loc-1", defaultShiftId: "shf-panjang-12", bank: "SeaBank", noRek: "901204558101", status: "Aktif", password: "12345" },
    { id: "emp-2", nik: "3204012308980002", noKk: "3204012308980092", nama: "Rendra Pratama", tempatLahir: "Cimahi", tglLahir: "1998-08-23", alamat: "Kp. Sukamaju RT 02/05, Pangauban, Katapang", noHp: "081220110002", pendidikan: "SMA/SMK", ibuKandung: "Yuyun Yuningsih", tglJoin: "2024-05-10", lokasiId: "loc-1", defaultShiftId: "shf-panjang-12", bank: "BTN", noRek: "0014201500821", status: "Aktif", password: "12345" },
    { id: "emp-3", nik: "3204021411950003", noKk: "3204021411950093", nama: "Nadia Kusuma", tempatLahir: "Bandung", tglLahir: "1995-11-14", alamat: "Perum Soreang Indah Blok C4, Soreang", noHp: "081220110003", pendidikan: "D3", ibuKandung: "Lilis Suryani", tglJoin: "2023-11-01", lokasiId: "loc-1", workRuleId: "wr-8h-block", defaultShiftId: "shf-pagi-8", bank: "BCA", noRek: "2820419920", status: "Aktif", password: "12345" },
    { id: "emp-4", nik: "3204030903990004", noKk: "3204030903990094", nama: "Fajar Nugroho", tempatLahir: "Garut", tglLahir: "1999-03-09", alamat: "Kp. Cibodas RT 01/03, Kutawaringin", noHp: "081220110004", pendidikan: "SMA/SMK", ibuKandung: "Eni Rohaeni", tglJoin: "2025-01-15", lokasiId: "loc-1", workRuleId: "wr-8h-block", defaultShiftId: "shf-siang-8", bank: "BRI", noRek: "040701028819501", status: "Aktif", password: "12345" },
    { id: "emp-5", nik: "3204041707940005", noKk: "3204041707940095", nama: "Hendra Wijaya", tempatLahir: "Bandung", tglLahir: "1994-07-17", alamat: "Jl. Raya Banjaran No. 88, Banjaran", noHp: "081220110005", pendidikan: "SMA/SMK", ibuKandung: "Tati Kartini", tglJoin: "2023-08-20", lokasiId: "loc-2", defaultShiftId: "shf-pagi-8", bank: "Mandiri", noRek: "1300018829410", status: "Aktif", password: "12345" },
    { id: "emp-6", nik: "3204052901970006", noKk: "3204052901970096", nama: "Dina Marlina", tempatLahir: "Sumedang", tglLahir: "1997-01-29", alamat: "Kp. Bojong Citepus RT 04/02, Dayeuhkolot", noHp: "081220110006", pendidikan: "SMA/SMK", ibuKandung: "Nining Kurniasih", tglJoin: "2024-06-03", lokasiId: "loc-2", workRuleId: "wr-8h-hourly", defaultShiftId: "shf-siang-8", bank: "SeaBank", noRek: "901204558106", status: "Aktif", password: "12345" },
    { id: "emp-7", nik: "3204060509930007", noKk: "3204060509930097", nama: "Agus Setiawan", tempatLahir: "Cianjur", tglLahir: "1993-09-05", alamat: "Jl. Raya Padalarang No. 41, Padalarang", noHp: "081220110007", pendidikan: "SMA/SMK", ibuKandung: "Imas Masitoh", tglJoin: "2023-04-12", lokasiId: "loc-4", defaultShiftId: "shf-panjang-12", bank: "BRI", noRek: "040701028819507", status: "Aktif", password: "12345" },
    { id: "emp-8", nik: "3204071812960008", noKk: "3204071812960098", nama: "Siti Rahmawati", tempatLahir: "Bandung", tglLahir: "1996-12-18", alamat: "Kp. Ciburuy RT 03/07, Padalarang", noHp: "081220110008", pendidikan: "S1", ibuKandung: "Dedeh Rosidah", tglJoin: "2024-01-08", lokasiId: "loc-5", defaultShiftId: "shf-pagi-8", bank: "BCA", noRek: "2820419988", status: "Aktif", password: "12345" },
    { id: "emp-9", nik: "3204082104980009", noKk: "3204082104980099", nama: "Rizky Ramadhan", tempatLahir: "Tasikmalaya", tglLahir: "1998-04-21", alamat: "Jl. Industri Cimareme No. 9, Ngamprah", noHp: "081220110009", pendidikan: "SMA/SMK", ibuKandung: "Ai Nurjanah", tglJoin: "2024-09-01", lokasiId: "loc-5", workRuleId: "wr-8h-hourly", defaultShiftId: "shf-malam-8", bank: "Bank Jago", noRek: "104488291009", status: "Aktif", password: "12345" },
    { id: "emp-10", nik: "3204091106950010", noKk: "3204091106950100", nama: "Taufik Hidayat", tempatLahir: "Bandung", tglLahir: "1995-06-11", alamat: "Kp. Cingcin RT 02/04, Soreang", noHp: "081220110010", pendidikan: "SMA/SMK", ibuKandung: "Euis Komalasari", tglJoin: "2024-03-18", lokasiId: "loc-6", defaultShiftId: "shf-panjang-12", bank: "BTN", noRek: "0014201500890", status: "Aktif", password: "12345" },
    { id: "emp-11", nik: "3204100402970011", noKk: "3204100402970101", nama: "Wulan Sari", tempatLahir: "Bandung", tglLahir: "1997-02-04", alamat: "Jl. Moch. Toha Km 5, Baleendah", noHp: "081220110011", pendidikan: "D3", ibuKandung: "Yeti Rohayati", tglJoin: "2023-10-05", lokasiId: "loc-3", defaultShiftId: "shf-pagi-8", bank: "NeoBank", noRek: "880019283711", status: "Cuti", password: "12345" },
    { id: "emp-12", nik: "3204111510920012", noKk: "3204111510920102", nama: "Dedi Kurniawan", tempatLahir: "Bandung", tglLahir: "1992-10-15", alamat: "Kp. Cangkuang RT 01/02, Cangkuang", noHp: "081220110012", pendidikan: "SMA/SMK", ibuKandung: "Cicih Sukaesih", tglJoin: "2022-07-01", lokasiId: "loc-1", defaultShiftId: "shf-panjang-12", bank: "BRI", noRek: "040701028819512", status: "Resign", password: "12345" },
  ];

  // Roster mingguan (Senin 14 Des – Minggu 20 Des 2026) yang menampilkan rotasi beda shift dalam 1 minggu
  const shiftSchedules: ShiftAssignment[] = [
    // Budi Santoso (DC JNT): Sen–Rab Shift Panjang 12j, Kam–Jum Shift Pagi 8j, Sab Shift Siang 8j, Min Libur
    { id: "sch-emp1-14", karyawanId: "emp-1", tanggal: "2026-12-14", shiftId: "shf-panjang-12", updatedBy: "Asep Supriatna" },
    { id: "sch-emp1-15", karyawanId: "emp-1", tanggal: "2026-12-15", shiftId: "shf-panjang-12", updatedBy: "Asep Supriatna" },
    { id: "sch-emp1-16", karyawanId: "emp-1", tanggal: "2026-12-16", shiftId: "shf-panjang-12", updatedBy: "Asep Supriatna" },
    { id: "sch-emp1-17", karyawanId: "emp-1", tanggal: "2026-12-17", shiftId: "shf-pagi-8", updatedBy: "Asep Supriatna" },
    { id: "sch-emp1-18", karyawanId: "emp-1", tanggal: "2026-12-18", shiftId: "shf-pagi-8", updatedBy: "Asep Supriatna" },
    { id: "sch-emp1-19", karyawanId: "emp-1", tanggal: "2026-12-19", shiftId: "shf-siang-8", updatedBy: "Asep Supriatna" },
    { id: "sch-emp1-20", karyawanId: "emp-1", tanggal: "2026-12-20", shiftId: "LIBUR", updatedBy: "Asep Supriatna" },
    // Nadia Kusuma (DC JNT, Gaji Blok 8j): Sen–Sel Pagi, Rab–Kam Siang, Jum–Sab Malam, Min Libur
    { id: "sch-emp3-14", karyawanId: "emp-3", tanggal: "2026-12-14", shiftId: "shf-pagi-8", updatedBy: "Asep Supriatna" },
    { id: "sch-emp3-15", karyawanId: "emp-3", tanggal: "2026-12-15", shiftId: "shf-pagi-8", updatedBy: "Asep Supriatna" },
    { id: "sch-emp3-16", karyawanId: "emp-3", tanggal: "2026-12-16", shiftId: "shf-siang-8", updatedBy: "Asep Supriatna" },
    { id: "sch-emp3-17", karyawanId: "emp-3", tanggal: "2026-12-17", shiftId: "shf-siang-8", updatedBy: "Asep Supriatna" },
    { id: "sch-emp3-18", karyawanId: "emp-3", tanggal: "2026-12-18", shiftId: "shf-malam-8", updatedBy: "Asep Supriatna" },
    { id: "sch-emp3-19", karyawanId: "emp-3", tanggal: "2026-12-19", shiftId: "shf-malam-8", updatedBy: "Asep Supriatna" },
    { id: "sch-emp3-20", karyawanId: "emp-3", tanggal: "2026-12-20", shiftId: "LIBUR", updatedBy: "Asep Supriatna" },
    // Fajar Nugroho (DC JNT, Gaji Blok 8j): Sen–Rab Siang, Kam–Sab Malam, Min Libur
    { id: "sch-emp4-14", karyawanId: "emp-4", tanggal: "2026-12-14", shiftId: "shf-siang-8", updatedBy: "Asep Supriatna" },
    { id: "sch-emp4-15", karyawanId: "emp-4", tanggal: "2026-12-15", shiftId: "shf-siang-8", updatedBy: "Asep Supriatna" },
    { id: "sch-emp4-16", karyawanId: "emp-4", tanggal: "2026-12-16", shiftId: "shf-siang-8", updatedBy: "Asep Supriatna" },
    { id: "sch-emp4-17", karyawanId: "emp-4", tanggal: "2026-12-17", shiftId: "shf-malam-8", updatedBy: "Asep Supriatna" },
    { id: "sch-emp4-18", karyawanId: "emp-4", tanggal: "2026-12-18", shiftId: "shf-malam-8", updatedBy: "Asep Supriatna" },
    { id: "sch-emp4-19", karyawanId: "emp-4", tanggal: "2026-12-19", shiftId: "shf-malam-8", updatedBy: "Asep Supriatna" },
    { id: "sch-emp4-20", karyawanId: "emp-4", tanggal: "2026-12-20", shiftId: "LIBUR", updatedBy: "Asep Supriatna" },
  ];

  const attendance: AttendanceRecord[] = [];
  const shiftCtx = { shifts, shiftSchedules, locations };

  for (let day = 1; day <= 16; day++) {
    const dStr = `2026-12-${String(day).padStart(2, "0")}`;
    const dow = new Date(`${dStr}T00:00:00`).getDay();
    employees.forEach((emp, idx) => {
      if (emp.status === "Resign") return;
      // Biarkan akun demo Budi Santoso belum absen pada hari ini agar langsung bisa uji Absen Foto + GPS
      if (emp.id === "emp-1" && day === 16) return;
      const rule = resolveEmployeeWorkRule(workRules, locations, emp);
      const { shift, isOff } = resolveEmployeeShiftForDate(shiftCtx, emp, dStr);

      let isSpecial = false;
      let status = String(rule.standardHours);
      let jamMasuk = shift.jamMasuk;
      let jamPulang = shift.jamPulang;
      let workedMinutes = rule.standardHours * 60;
      let lateMinutes = 0;
      let earlyOutMinutes = 0;
      let approvedOt = 0;
      let catatan = "";

      if (emp.status === "Cuti") {
        isSpecial = true;
        status = "Cuti";
        jamMasuk = "-";
        jamPulang = "-";
        catatan = "Cuti tahunan disetujui";
      } else if (isOff || dow === 0 || (dow === 6 && idx % 2 === 1)) {
        isSpecial = true;
        status = "Libur";
        jamMasuk = "-";
        jamPulang = "-";
      } else if (emp.id === "emp-1" && day === 14) {
        isSpecial = true;
        status = "Alpa";
        jamMasuk = "-";
        jamPulang = "-";
        catatan = "Belum terdata korlap";
      } else if (emp.id === "emp-2" && day === 12) {
        workedMinutes = 8 * 60;
        jamPulang = "16:00";
        catatan = "Pulang lebih awal (izin keluarga)";
      } else if (emp.id === "emp-3" && day === 12) {
        // Contoh Gaji Blok 8 jam kerja 6 jam -> tetap terhitung Setengah Hari (0,5)
        workedMinutes = 6 * 60;
        jamPulang = "14:00";
        catatan = "Kerja 6 jam — Gaji Blok terhitung Setengah Hari (50%)";
      } else if (emp.id === "emp-3" && day === 15) {
        // Contoh Lembur disetujui 2 jam
        workedMinutes = 10 * 60;
        jamPulang = "18:00";
        approvedOt = 2;
        catatan = "Lembur 2 jam disetujui Korlap (rekap pengiriman)";
      } else if (emp.id === "emp-4" && day === 11) {
        // Contoh Gaji Blok 8 jam kerja 3 jam (<4 jam) -> Kurang Jam (tidak terhitung setengah)
        workedMinutes = 3 * 60;
        jamPulang = "17:00";
        catatan = "Kerja 3 jam (<4 jam minimal) — tidak terhitung setengah hari";
      } else if (emp.id === "emp-4" && day === 15) {
        // Contoh terlambat 25 menit pada aturan denda per 30 menit (toleransi 15 menit -> 1 blok)
        workedMinutes = 8 * 60;
        jamMasuk = "14:25";
        jamPulang = "22:25";
        lateMinutes = 25;
        catatan = "Terlambat 25 menit (melewati toleransi 15 menit)";
      } else if (emp.id === "emp-6" && day === 10) {
        isSpecial = true;
        status = "Sakit";
        jamMasuk = "-";
        jamPulang = "-";
        catatan = "Surat dokter klinik";
      }

      if (isSpecial) {
        attendance.push({
          id: `att-${emp.id}-${dStr}`,
          karyawanId: emp.id,
          lokasiId: emp.lokasiId,
          tanggal: dStr,
          status,
          durasiJam: 0,
          nominalUpah: 0,
          nominalPokok: 0,
          nominalLembur: 0,
          nominalDendaTelat: 0,
          overtimeHours: 0,
          overtimeApproved: false,
          lateMinutes: 0,
          earlyOutMinutes: 0,
          shiftId: shift.id,
          shiftName: shift.nama,
          workRuleId: rule.id,
          wageMode: rule.wageMode,
          blockFactor: 0,
          jamMasuk,
          jamPulang,
          catatan,
        });
        return;
      }

      const calc = calcDailyWageByRule({
        rule,
        workedMinutes,
        lateMinutes,
        earlyOutMinutes,
        approvedOvertimeHours: approvedOt,
      });

      attendance.push({
        id: `att-${emp.id}-${dStr}`,
        karyawanId: emp.id,
        lokasiId: emp.lokasiId,
        tanggal: dStr,
        status: calc.status,
        durasiJam: calc.payableHours,
        nominalUpah: calc.nominalUpah,
        nominalPokok: calc.nominalPokok,
        nominalLembur: calc.nominalLembur,
        nominalDendaTelat: calc.nominalDendaTelat,
        overtimeHours: approvedOt,
        overtimeApproved: approvedOt > 0,
        lateMinutes,
        earlyOutMinutes,
        shiftId: shift.id,
        shiftName: shift.nama,
        workRuleId: rule.id,
        wageMode: rule.wageMode,
        blockFactor: calc.blockFactor,
        jamMasuk,
        jamPulang,
        catatan,
      });
    });
  }

  const corrections: AttendanceCorrection[] = [
    {
      id: "kor-1",
      karyawanId: "emp-1",
      lokasiId: "loc-1",
      tanggal: "2026-12-14",
      statusLama: "Alpa",
      statusDiajukan: "12",
      alasan: "Hadir shift penuh 08:00-20:00 di jalur sortir B, nama terlewat saat rekap sore.",
      status: "Menunggu",
      alasanTolak: "",
      createdAt: "2026-12-15 09:15",
    },
    {
      id: "kor-2",
      karyawanId: "emp-2",
      lokasiId: "loc-1",
      tanggal: "2026-12-12",
      statusLama: "8",
      statusDiajukan: "10",
      alasan: "Pulang pukul 18:00 setelah serah terima shift, bukan 16:00.",
      status: "Menunggu",
      alasanTolak: "",
      createdAt: "2026-12-15 11:40",
    },
  ];

  const loans: LoanRequest[] = [
    {
      id: "ksb-101",
      kode: "KSB-2612-001",
      karyawanId: "emp-1",
      periode: CURRENT_PERIOD,
      nominal: 300000,
      biayaAdmin: 0,
      diterima: 300000,
      limitSaatAjuan: 720000,
      bank: "SeaBank",
      noRek: "901204558101",
      tanggal: "2026-12-08",
      status: "Dicairkan",
      buktiTransfer: "bukti_tf_ksb101_seabank.jpg",
      alasanTolak: "",
      catatan: "Kebutuhan sekolah anak",
      dicairkanAt: "2026-12-08 14:22",
    },
    {
      id: "ksb-102",
      kode: "KSB-2612-002",
      karyawanId: "emp-5",
      periode: CURRENT_PERIOD,
      nominal: 400000,
      biayaAdmin: 0,
      diterima: 400000,
      limitSaatAjuan: 780000,
      bank: "Mandiri",
      noRek: "1300018829410",
      tanggal: "2026-12-10",
      status: "Dicairkan",
      buktiTransfer: "bukti_tf_ksb102_mandiri.jpg",
      alasanTolak: "",
      catatan: "Biaya servis motor",
      dicairkanAt: "2026-12-10 15:05",
    },
    {
      id: "ksb-103",
      kode: "KSB-2612-003",
      karyawanId: "emp-2",
      periode: CURRENT_PERIOD,
      nominal: 250000,
      biayaAdmin: 0,
      diterima: 250000,
      limitSaatAjuan: 700000,
      bank: "BTN",
      noRek: "0014201500821",
      tanggal: "2026-12-15",
      status: "Diproses",
      buktiTransfer: "",
      alasanTolak: "",
      catatan: "Kebutuhan bulanan",
      dicairkanAt: "",
    },
    {
      id: "ksb-104",
      kode: "KSB-2612-004",
      karyawanId: "emp-8",
      periode: CURRENT_PERIOD,
      nominal: 500000,
      biayaAdmin: 0,
      diterima: 500000,
      limitSaatAjuan: 858000,
      bank: "BCA",
      noRek: "2820419988",
      tanggal: "2026-12-16",
      status: "Menunggu",
      buktiTransfer: "",
      alasanTolak: "",
      catatan: "Biaya obat orang tua",
      dicairkanAt: "",
    },
    {
      id: "ksb-105",
      kode: "KSB-2612-005",
      karyawanId: "emp-4",
      periode: CURRENT_PERIOD,
      nominal: 900000,
      biayaAdmin: 0,
      diterima: 900000,
      limitSaatAjuan: 650000,
      bank: "BRI",
      noRek: "040701028819501",
      tanggal: "2026-12-11",
      status: "Ditolak",
      buktiTransfer: "",
      alasanTolak: "Nominal melebihi batas limit gaji berjalan saat pengajuan.",
      catatan: "Renovasi rumah",
      dicairkanAt: "",
    },
  ];

  const salaryComponents = DEFAULT_SALARY_COMPONENTS.map((c) => ({ ...c }));
  const salaryStructures = createDefaultSalaryStructures(locations, workRules);
  const payrollPeriods = createDefaultPayrollPeriods();

  const deductions: DeductionRecord[] = [];
  employees
    .filter((e) => e.status !== "Resign")
    .forEach((emp) => {
      const bpjsInfo = getStructureBpjsInfo(
        { salaryStructures, salaryComponents, locations, workRules },
        emp
      );
      // Periode bulan lalu (2026-11) untuk mendukung fitur "Salin Potongan Rutin dari Bulan Lalu"
      deductions.push({
        id: `pot-${emp.id}-adm-2026-11`,
        karyawanId: emp.id,
        periode: "2026-11",
        jenis: "Admin Bank",
        nominal: 2500,
        isSystemKasbon: false,
        pinjamanId: null,
        keterangan: "Biaya transfer payroll Nov 2026",
      });
      if (!bpjsInfo.hasBpjs) {
        deductions.push({
          id: `pot-${emp.id}-bpu-2026-11`,
          karyawanId: emp.id,
          periode: "2026-11",
          jenis: "BPU / BPJS",
          nominal: 16800,
          isSystemKasbon: false,
          pinjamanId: null,
          keterangan: "Iuran BPJS BPU Nov 2026",
        });
      }

      // Periode berjalan (2026-12)
      deductions.push({
        id: `pot-${emp.id}-adm`,
        karyawanId: emp.id,
        periode: CURRENT_PERIOD,
        jenis: "Admin Bank",
        nominal: 2500,
        isSystemKasbon: false,
        pinjamanId: null,
        keterangan: "Biaya transfer payroll",
      });
      // Anti-dobel: hanya beri potongan BPU manual bila struktur gaji belum memotong BPJS otomatis
      if (!bpjsInfo.hasBpjs) {
        deductions.push({
          id: `pot-${emp.id}-bpu`,
          karyawanId: emp.id,
          periode: CURRENT_PERIOD,
          jenis: "BPU / BPJS",
          nominal: 16800,
          isSystemKasbon: false,
          pinjamanId: null,
          keterangan: "Iuran BPJS Ketenagakerjaan (BPU)",
        });
      }
      if (["emp-1", "emp-2", "emp-4", "emp-6", "emp-9"].includes(emp.id)) {
        deductions.push({
          id: `pot-${emp.id}-srg`,
          karyawanId: emp.id,
          periode: CURRENT_PERIOD,
          jenis: "Seragam",
          nominal: 25000,
          isSystemKasbon: false,
          pinjamanId: null,
          keterangan: "Cicilan seragam kerja",
        });
      }
    });

  loans
    .filter((l) => l.status === "Dicairkan")
    .forEach((l) => {
      deductions.push({
        id: `pot-ksb-${l.id}`,
        karyawanId: l.karyawanId,
        periode: l.periode,
        jenis: "Kasbon Koperasi",
        nominal: l.nominal + l.biayaAdmin,
        isSystemKasbon: true,
        pinjamanId: l.id,
        keterangan: `Auto-sync pencairan ${l.kode} (${l.tanggal})`,
      });
    });

  const settings: AppSettings = {
    companyName: "PT ADHI GUNA LESTARI PERKASA",
    companyAddress: "Jl. Terusan Kopo No. 118, Katapang, Kab. Bandung, Jawa Barat 40921",
    companyCity: "Bandung",
    companyPhone: "(022) 5891-4420",
    companyEmail: "finance@adhigunalestari.co.id",
    companyNpwp: "02.481.920.3-445.000",
    isPkp: true,
    invoiceBankName: "Bank Mandiri (KCP Bandung Kopo)",
    invoiceBankAccount: "130-00-2481920-5",
    invoiceBankHolder: "PT ADHI GUNA LESTARI PERKASA",
    businessMode: "hybrid",
    koperasiOpenDay: 5,
    koperasiCloseDay: 25,
    weekdaysOnly: true,
    overrideMode: "auto",
    limitPercent: 60,
    minLoan: 50000,
    loanStep: 50000,
    flatAdminFee: 0,
    payrollLocked: false,
    payrollLockedBy: "",
    payrollLockedAt: "",
  };

  const auditLogs: AuditLog[] = [
    { id: "log-1", time: "2026-12-16 09:02 WIB", actor: "Rina Marlina", role: "Admin Keuangan", modul: "Koperasi", aksi: "Proses Kasbon", target: "KSB-2612-003 (Rendra Pratama)", detail: "Status Menunggu -> Diproses (Rp 250.000)" },
    { id: "log-2", time: "2026-12-15 17:45 WIB", actor: "Asep Supriatna", role: "Korlap / Admin HR", modul: "Absensi", aksi: "Simpan Batch Harian", target: "DC JNT KATAPANG (2026-12-15)", detail: "4 karyawan aktif tersimpan (3x 12 Jam, 1x 10 Jam)" },
    { id: "log-3", time: "2026-12-10 15:05 WIB", actor: "Rina Marlina", role: "Admin Keuangan", modul: "Koperasi", aksi: "Cairkan Kasbon", target: "KSB-2612-002 (Hendra Wijaya)", detail: "Rp 400.000 dicairkan + bukti TF + auto-sync Potongan Gaji" },
    { id: "log-4", time: "2026-12-08 14:22 WIB", actor: "Rina Marlina", role: "Admin Keuangan", modul: "Koperasi", aksi: "Cairkan Kasbon", target: "KSB-2612-001 (Budi Santoso)", detail: "Rp 300.000 dicairkan + bukti TF + auto-sync Potongan Gaji" },
    { id: "log-5", time: "2026-12-05 08:10 WIB", actor: "Yudi Pratama", role: "Admin Perusahaan", modul: "Potongan", aksi: "Isi Potongan Massal", target: "Periode 2026-12", detail: "Admin Bank Rp 2.500 & BPU Rp 16.800 untuk 11 karyawan" },
  ];

  const leaveRequests: LeaveRequest[] = [
    {
      id: "lv-1",
      kode: "IZN-2612-001",
      karyawanId: "emp-1",
      lokasiId: "loc-1",
      jenis: "Izin (Full)",
      tanggalMulai: "2026-12-11",
      tanggalSelesai: "2026-12-11",
      jumlahHari: 1,
      alasan: "Mengurus perpanjangan dokumen keluarga di kecamatan.",
      status: "Disetujui",
      createdAt: "2026-12-10 18:15 WIB",
      updatedAt: "2026-12-10 20:05 WIB",
    },
    {
      id: "lv-2",
      kode: "IZN-2612-002",
      karyawanId: "emp-1",
      lokasiId: "loc-1",
      jenis: "Cuti",
      tanggalMulai: "2026-12-21",
      tanggalSelesai: "2026-12-23",
      jumlahHari: 3,
      alasan: "Cuti tahunan untuk acara keluarga di kampung halaman.",
      status: "Diproses",
      createdAt: "2026-12-15 11:20 WIB",
      updatedAt: "2026-12-16 08:30 WIB",
    },
    {
      id: "lv-3",
      kode: "IZN-2612-003",
      karyawanId: "emp-2",
      lokasiId: "loc-1",
      jenis: "Izin Terlambat",
      tanggalMulai: "2026-12-17",
      tanggalSelesai: "2026-12-17",
      jumlahHari: 1,
      jamDatang: "09:30",
      alasan: "Mengantar anak pemeriksaan rutin pagi di puskesmas.",
      status: "Menunggu",
      createdAt: "2026-12-16 07:10 WIB",
    },
    {
      id: "lv-4",
      kode: "LMB-2612-001",
      karyawanId: "emp-1",
      lokasiId: "loc-1",
      jenis: "Lembur",
      tanggalMulai: "2026-12-15",
      tanggalSelesai: "2026-12-15",
      jumlahHari: 1,
      lemburJam: 2,
      lemburMulai: "20:00",
      lemburSelesai: "22:00",
      estimasiUpahLembur: 30000,
      alasan: "Bantu bongkar muat paket tambahan akhir bulan di jalur sortir B.",
      status: "Menunggu",
      createdAt: "2026-12-15 22:05 WIB",
    },
    {
      id: "lv-5",
      kode: "SHF-2612-001",
      karyawanId: "emp-3",
      lokasiId: "loc-1",
      jenis: "Tukar Shift",
      tanggalMulai: "2026-12-17",
      tanggalSelesai: "2026-12-17",
      jumlahHari: 1,
      shiftSebelumnyaId: "shf-siang-8",
      shiftDimintaId: "shf-pagi-8",
      alasan: "Mohon pindah dari Shift Siang ke Shift Pagi karena ada keperluan keluarga sore hari.",
      status: "Menunggu",
      createdAt: "2026-12-16 08:15 WIB",
    },
  ];

  const mitraAccounts: MitraAccount[] = [
    {
      id: "mtr-jnt",
      username: "mitra_jnt",
      password: "12345",
      namaPic: "Rudi Hartono",
      jabatan: "Operations Lead DC JNT",
      lokasiId: "loc-1",
      active: true,
    },
    {
      id: "mtr-cmb",
      username: "mitra_combiphar",
      password: "12345",
      namaPic: "Dewi Anggraini",
      jabatan: "HRGA Site Coordinator",
      lokasiId: "loc-5",
      active: true,
    },
  ];

  const draftState: AppDataState = {
    session: null,
    locations,
    shifts,
    workRules,
    shiftSchedules,
    salaryComponents,
    salaryStructures,
    payrollPeriods,
    activePayrollPeriodId: payrollPeriods[0]?.id || "per-2026-12-all",
    banks,
    employees,
    attendance,
    corrections,
    leaveRequests,
    loans,
    deductions,
    mitraAccounts,
    uccRecords: [],
    settings,
    auditLogs,
  };

  const loc1 = locations.find((l) => l.id === "loc-1")!;
  const loc5 = locations.find((l) => l.id === "loc-5")!;
  const loc5Snapshot = {
    ...calculateLocationUcc(draftState, loc5, CURRENT_PERIOD),
    capturedAt: "2026-12-16 10:15 WIB",
  };

  const uccRecords: UccDocumentRecord[] = [
    {
      id: `ucc-loc-1-${CURRENT_PERIOD}`,
      lokasiId: "loc-1",
      periode: CURRENT_PERIOD,
      nomorUcc: makeDefaultUccNumber(loc1.kode, CURRENT_PERIOD),
      status: "Menunggu Mitra",
      submittedBy: "Asep Supriatna",
      submittedAt: "2026-12-16 08:45 WIB",
      disputes: [],
    },
    {
      id: `ucc-loc-5-${CURRENT_PERIOD}`,
      lokasiId: "loc-5",
      periode: CURRENT_PERIOD,
      nomorUcc: makeDefaultUccNumber(loc5.kode, CURRENT_PERIOD),
      status: "Disetujui",
      submittedBy: "Yudi Pratama",
      submittedAt: "2026-12-15 16:20 WIB",
      approvedBy: "Dewi Anggraini",
      approvedAt: "2026-12-16 10:15 WIB",
      disputes: [],
      snapshot: loc5Snapshot,
      invoiceNumber: makeDefaultInvoiceNumber(loc5.kode, CURRENT_PERIOD),
      invoiceIssuedBy: "Rina Marlina",
      invoiceIssuedAt: "2026-12-16 11:00 WIB",
    },
  ];

  return {
    ...draftState,
    uccRecords,
  };
}

export function fmtRp(n: number): string {
  return "Rp " + Math.round(Number(n) || 0).toLocaleString("id-ID");
}

export function fmtDateId(iso: string): string {
  if (!iso || iso.length < 10) return "-";
  const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${Number(d)} ${months[Number(m) - 1] || m} ${y}`;
}

export function calcUpah(locations: LocationItem[], lokasiId: string, status: string): number {
  const hours = Number.isInteger(Number(status)) ? Number(status) : 0;
  if (hours <= 0) return 0;
  const loc = locations.find((l) => l.id === lokasiId);
  const rate = loc ? loc.rate12h : 100000;
  return Math.round((rate / 12) * hours);
}

export function getPayrollSummary(
  data: AppDataState,
  empId: string,
  periode = CURRENT_PERIOD,
  periodId?: string
): PayrollSummary {
  const emp = data.employees.find((e) => e.id === empId);
  const periodObj = periodId
    ? resolveActivePayrollPeriod(data, periodId)
    : resolveActivePayrollPeriod(data);
  const useCustomRange = Boolean(periodId && periodObj);
  const effectiveMonth = useCustomRange && periodObj ? periodObj.periodeBulan : periode;

  const att = data.attendance.filter((a) => {
    if (a.karyawanId !== empId) return false;
    if (useCustomRange && periodObj) {
      return a.tanggal >= periodObj.startDate && a.tanggal <= periodObj.endDate;
    }
    return a.tanggal.startsWith(effectiveMonth);
  });

  let hadir = 0;
  let hariPenuh = 0;
  let hariSetengah = 0;
  let hariKurangJam = 0;
  let libur = 0;
  let tidakHadir = 0;
  let totalJam = 0;
  let totalJamLembur = 0;
  let totalMenitTelat = 0;
  let upahPokok = 0;
  let upahLembur = 0;
  let dendaTelat = 0;

  att.forEach((a) => {
    const pokok = a.nominalPokok !== undefined ? a.nominalPokok : a.nominalUpah;
    const lembur = a.nominalLembur || 0;
    const denda = a.nominalDendaTelat || 0;
    const otHrs = a.overtimeApproved ? (a.overtimeHours || 0) : 0;

    totalJamLembur += otHrs;
    totalMenitTelat += (a.lateMinutes || 0) + (a.earlyOutMinutes || 0);
    upahLembur += lembur;
    dendaTelat += denda;

    if (a.status === "Kurang Jam") {
      hariKurangJam++;
      totalJam += a.durasiJam;
      upahPokok += pokok;
    } else if (a.durasiJam > 0) {
      hadir++;
      totalJam += a.durasiJam;
      upahPokok += pokok;
      if (a.status === "Setengah Hari" || a.blockFactor === 0.5) {
        hariSetengah++;
      } else {
        hariPenuh++;
      }
    } else if (a.status === "Libur" || a.status === "Masuk") {
      if (a.status === "Libur") libur++;
    } else {
      tidakHadir++;
    }
  });

  const structure = emp ? resolveEmployeeSalaryStructure(data, emp) : null;
  const { earningLines, deductionLines, tunjanganTotal, potonganStrukturTotal } =
    computeStructureComponents(structure, data.salaryComponents, {
      hadir,
      hariPenuh,
      upahPokok,
    });

  const gajiKotor = upahPokok + upahLembur + tunjanganTotal;
  const pots = data.deductions.filter((d) => d.karyawanId === empId && d.periode === effectiveMonth);
  const potNonKasbon = pots.filter((p) => !p.isSystemKasbon).reduce((s, p) => s + p.nominal, 0);
  const potKasbon = pots.filter((p) => p.isSystemKasbon).reduce((s, p) => s + p.nominal, 0);
  const totalPotongan = dendaTelat + potonganStrukturTotal + potNonKasbon + potKasbon;
  const gajiBersih = Math.max(0, gajiKotor - totalPotongan);

  const activeLoans = data.loans.filter(
    (l) => l.karyawanId === empId && l.periode === effectiveMonth && ["Menunggu", "Diproses", "Dicairkan"].includes(l.status)
  );
  const totalKasbonAktif = activeLoans.reduce((s, l) => s + l.nominal, 0);
  const step = data.settings.loanStep || 50000;
  const maxCap = Math.floor((gajiKotor * (data.settings.limitPercent / 100)) / step) * step;
  const sisaLimit = Math.max(0, Math.floor((maxCap - totalKasbonAktif) / step) * step);

  return {
    hadir,
    hariPenuh,
    hariSetengah,
    hariKurangJam,
    libur,
    tidakHadir,
    totalHari: att.length,
    totalJam,
    totalJamLembur,
    totalMenitTelat,
    upahPokok,
    upahLembur,
    tunjanganTotal,
    dendaTelat,
    gajiKotor,
    potonganStrukturTotal,
    potNonKasbon,
    potKasbon,
    totalPotongan,
    gajiBersih,
    pots,
    earningLines,
    deductionLines,
    structureId: structure?.id,
    structureName: structure?.nama,
    periodId: periodObj?.id,
    periodLabel: periodObj?.nama || fmtMonthId(effectiveMonth),
    periodRange: periodObj ? `${fmtDateId(periodObj.startDate)} – ${fmtDateId(periodObj.endDate)}` : undefined,
    totalKasbonAktif,
    maxCap,
    sisaLimit,
  };
}

export function getKoperasiSchedule(settings: AppSettings): { open: boolean; reason: string } {
  if (settings.overrideMode === "force_open") {
    return { open: true, reason: "Dibuka manual oleh Admin Perusahaan (Override)." };
  }
  if (settings.overrideMode === "force_closed") {
    return { open: false, reason: "Ditutup sementara oleh Admin Perusahaan (Override)." };
  }
  const d = new Date(`${TODAY_DATE}T10:00:00`);
  const dayOfMonth = d.getDate();
  const dow = d.getDay();
  if (settings.weekdaysOnly && (dow === 0 || dow === 6)) {
    return { open: false, reason: "Koperasi tutup pada hari Sabtu & Minggu." };
  }
  if (dayOfMonth < settings.koperasiOpenDay || dayOfMonth > settings.koperasiCloseDay) {
    return { open: false, reason: `Koperasi buka tanggal ${settings.koperasiOpenDay}–${settings.koperasiCloseDay} setiap bulan.` };
  }
  return {
    open: true,
    reason: `Buka (Tgl ${settings.koperasiOpenDay}–${settings.koperasiCloseDay}, ${settings.weekdaysOnly ? "Senin–Jumat" : "Setiap Hari"})`,
  };
}

export function terbilang(n: number): string {
  const angka = ["", "Satu", "Dua", "Tiga", "Empat", "Lima", "Enam", "Tujuh", "Delapan", "Sembilan", "Sepuluh", "Sebelas"];
  const val = Math.floor(Math.abs(n));
  if (val === 0) return "Nol Rupiah";
  const conv = (x: number): string => {
    if (x < 12) return angka[x];
    if (x < 20) return conv(x - 10) + " Belas";
    if (x < 100) return conv(Math.floor(x / 10)) + " Puluh" + (x % 10 ? " " + conv(x % 10) : "");
    if (x < 200) return "Seratus" + (x - 100 ? " " + conv(x - 100) : "");
    if (x < 1000) return conv(Math.floor(x / 100)) + " Ratus" + (x % 100 ? " " + conv(x % 100) : "");
    if (x < 2000) return "Seribu" + (x - 1000 ? " " + conv(x - 1000) : "");
    if (x < 1000000) return conv(Math.floor(x / 1000)) + " Ribu" + (x % 1000 ? " " + conv(x % 1000) : "");
    if (x < 1000000000) return conv(Math.floor(x / 1000000)) + " Juta" + (x % 1000000 ? " " + conv(x % 1000000) : "");
    return String(x);
  };
  return conv(val) + " Rupiah";
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escCell = (v: string | number) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [headers.map(escCell).join(","), ...rows.map((r) => r.map(escCell).join(","))].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Hitung jarak Haversine antara dua titik koordinat (dalam meter). */
export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/** Hitung durasi kerja otomatis dari jam masuk ("HH:mm") sampai waktu pulang saat ini. */
export function calcAutoShiftDuration(
  jamMasuk: string | undefined,
  now: Date
): {
  elapsedMinutes: number;
  elapsedLabel: string;
  payableHours: number;
} {
  const match = /^(\d{1,2}):(\d{2})$/.exec((jamMasuk || "").trim());
  if (!match) {
    return { elapsedMinutes: 60, elapsedLabel: "1 jam", payableHours: 1 };
  }
  const inH = Number(match[1]);
  const inM = Number(match[2]);
  const inTotal = inH * 60 + inM;
  const outTotal = now.getHours() * 60 + now.getMinutes();
  let diffMin = outTotal - inTotal;
  if (diffMin < 0) diffMin += 24 * 60;

  const jam = Math.floor(diffMin / 60);
  const menit = diffMin % 60;
  const elapsedLabel =
    jam > 0
      ? menit > 0
        ? `${jam} jam ${menit} menit`
        : `${jam} jam`
      : `${Math.max(1, menit)} menit`;

  // Jam terhitung untuk payroll: dibulatkan ke jam terdekat, minimal 1 jam & maksimal 12 jam
  const payableHours = Math.min(12, Math.max(1, Math.round(diffMin / 60)));
  return { elapsedMinutes: diffMin, elapsedLabel, payableHours };
}

/** Hitung jumlah hari inklusif antara tanggalMulai dan tanggalSelesai ("YYYY-MM-DD"). */
export function countDaysInclusive(startIso: string, endIso: string): number {
  if (!startIso || !endIso) return 1;
  const s = new Date(`${startIso}T00:00:00`);
  const e = new Date(`${endIso}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 1;
  const diff = Math.round((e.getTime() - s.getTime()) / 86400000);
  return Math.max(1, diff + 1);
}

/** Tambahkan sejumlah hari pada tanggal ISO ("YYYY-MM-DD"). */
export function addDaysIso(iso: string, addDays: number): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  d.setDate(d.getDate() + addDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Format "YYYY-MM" menjadi nama bulan Indonesia (misal "Desember 2026"). */
export function fmtMonthId(ym: string): string {
  if (!ym || ym.length < 7) return "-";
  const months = [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
  ];
  const [y, m] = ym.split("-");
  return `${months[Number(m) - 1] || m} ${y}`;
}


