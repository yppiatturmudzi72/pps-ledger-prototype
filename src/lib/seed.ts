import type {
  AppDataState,
  AppSettings,
  LocationItem,
  PayrollSummary,
  SessionUser,
} from "./types";
import {
  DEFAULT_SHIFTS,
  DEFAULT_WORK_RULES,
} from "./workRules";
import {
  DEFAULT_SALARY_COMPONENTS,
  DEFAULT_STAFF_DEDUCTION_POLICY,
  computeIndividualStaffPackageLines,
  computeStructureComponents,
  createDefaultPayrollPeriods,
  resolveActivePayrollPeriod,
  resolveEmployeeSalaryStructure,
  resolveStaffDeductionPolicy,
} from "./payrollConfig";
import { createDefaultStaffAccounts } from "./staffConfig";
import { calcPph21Ter } from "./hrPayrollExtras";
import {
  DEFAULT_FINANCE_CATEGORIES,
  DEFAULT_FINANCE_SETTINGS,
} from "./finance";

/** Kembalikan tanggal lokal hari ini dalam format "YYYY-MM-DD" (tanpa geser timezone UTC). */
export function getLocalTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const TODAY_DATE = getLocalTodayIso();
export const CURRENT_PERIOD = TODAY_DATE.slice(0, 7);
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
    username: "3204990101850000",
    password: "54321",
    hint: "Akses penuh pengaturan, karyawan, payroll & keuangan perusahaan",
    user: {
      id: "usr-super",
      username: "3204990101850000",
      name: "Admin Perusahaan",
      role: "super_admin",
      roleLabel: "Admin Perusahaan",
      scopeLabel: "Semua Lokasi",
    },
  },
];

export function createSeedData(): AppDataState {
  const shifts = DEFAULT_SHIFTS.map((s) => ({ ...s }));
  const workRules = DEFAULT_WORK_RULES.map((r) => ({ ...r }));
  const salaryComponents = DEFAULT_SALARY_COMPONENTS.map((c) => ({ ...c }));
  const payrollPeriods = createDefaultPayrollPeriods(CURRENT_PERIOD);
  const banks = ["BCA", "BRI", "BNI", "Mandiri", "BTN", "SeaBank", "Bank Jago", "NeoBank"];
  const staffAccounts = createDefaultStaffAccounts();
  const financeCategories = DEFAULT_FINANCE_CATEGORIES.map((c) => ({ ...c }));

  const settings: AppSettings = {
    companyName: "PT ADHI GUNA LESTARI PERKASA",
    companyAddress: "",
    companyCity: "",
    companyPhone: "",
    companyEmail: "",
    companyNpwp: "",
    isPkp: true,
    invoiceBankName: "",
    invoiceBankAccount: "",
    invoiceBankHolder: "PT ADHI GUNA LESTARI PERKASA",
    businessMode: "hybrid",
    koperasiOpenDay: 5,
    koperasiCloseDay: 25,
    weekdaysOnly: true,
    overrideMode: "auto",
    limitPercent: 60,
    limitBasis: "gross",
    maxLoanNominal: 0,
    loanInterestPercent: 0,
    maxLoanTenorMonths: 3,
    defaultAnnualLeaveQuota: 12,
    pph21Enabled: false,
    pph21Method: "gross",
    minLoan: 50000,
    loanStep: 50000,
    flatAdminFee: 0,
    payrollLocked: false,
    payrollLockedBy: "",
    payrollLockedAt: "",
    staffDeductionPolicy: {
      ...DEFAULT_STAFF_DEDUCTION_POLICY,
      routineDeductions: [],
    },
  };

  return {
    session: null,
    locations: [],
    shifts,
    workRules,
    shiftSchedules: [],
    salaryComponents,
    salaryStructures: [],
    payrollPeriods,
    activePayrollPeriodId: payrollPeriods[0]?.id || `per-${CURRENT_PERIOD}-all`,
    banks,
    employees: [],
    attendance: [],
    corrections: [],
    leaveRequests: [],
    loans: [],
    deductions: [],
    thrRecords: [],
    staffAccounts,
    mitraAccounts: [],
    uccRecords: [],
    settings,
    auditLogs: [],
    financeAccounts: [],
    financeCategories,
    financeTransactions: [],
    invoicePayments: [],
    fixedAssets: [],
    financeLiabilities: [],
    recurringExpenses: [],
    financePeriodLocks: [],
    financeSettings: { ...DEFAULT_FINANCE_SETTINGS },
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

  const alpaDays = att.filter((a) => a.status === "Alpa").length;
  let monthlyBaseSalary: number | undefined;
  let potonganAlpa = 0;
  let isAllInOvertime = false;
  let isMonthlyFixed = false;
  let isIndividualStaffPackage = false;
  let structureId: string | undefined;
  let structureName: string | undefined;
  let earningLines: ReturnType<typeof computeStructureComponents>["earningLines"] = [];
  let deductionLines: ReturnType<typeof computeStructureComponents>["deductionLines"] = [];
  let tunjanganTotal = 0;
  let potonganStrukturTotal = 0;

  if (emp?.isInternalStaff) {
    // Staff Internal: Gaji Pokok & Tunjangan bersifat Individual (eksplisit tanpa fallback),
    // sedangkan Aturan Potongan (Alpa Prorata, BPJS, Potongan Rutin) terpusat di Kebijakan Kantor.
    isIndividualStaffPackage = true;
    isMonthlyFixed = true;
    const pkg = emp.staffSalaryPackage;
    const policy = resolveStaffDeductionPolicy(data.settings);
    if (pkg && pkg.monthlyBaseSalary > 0) {
      structureName = "Paket Gaji Individual";
      monthlyBaseSalary = Math.max(0, Math.round(pkg.monthlyBaseSalary));
      const workingDays = policy.monthlyWorkingDays;
      potonganAlpa =
        policy.deductAlpaProrata && alpaDays > 0
          ? Math.round((monthlyBaseSalary / workingDays) * alpaDays)
          : 0;
      upahPokok = Math.max(0, monthlyBaseSalary - potonganAlpa);
      if (!pkg.allowOvertime) {
        upahLembur = 0;
        isAllInOvertime = true;
      } else {
        upahLembur = Math.round(totalJamLembur * Math.max(0, Math.round(pkg.overtimeHourlyRate || 0)));
      }
      const pkgLines = computeIndividualStaffPackageLines(pkg, policy);
      earningLines = pkgLines.earningLines;
      deductionLines = pkgLines.deductionLines;
      tunjanganTotal = pkgLines.tunjanganTotal;
      potonganStrukturTotal = pkgLines.potonganStrukturTotal;
    } else {
      // Eksplisit 0 jika paket belum dikonfigurasi (anti-ambigu / anti-fallback diam-diam)
      structureName = "Paket Gaji Belum Diatur";
      monthlyBaseSalary = 0;
      upahPokok = 0;
      upahLembur = 0;
      tunjanganTotal = 0;
      potonganStrukturTotal = 0;
    }
  } else {
    const structure = emp ? resolveEmployeeSalaryStructure(data, emp) : null;
    structureId = structure?.id;
    structureName = structure?.nama;
    isMonthlyFixed = structure?.salaryType === "monthly_fixed";

    if (isMonthlyFixed && structure) {
      monthlyBaseSalary = Math.max(0, Math.round(structure.monthlyBaseSalary || 0));
      const workingDays = Math.max(1, Math.round(structure.monthlyWorkingDays || 25));
      const deductProrata = structure.deductAlpaProrata !== false;
      potonganAlpa =
        deductProrata && alpaDays > 0
          ? Math.round((monthlyBaseSalary / workingDays) * alpaDays)
          : 0;
      upahPokok = Math.max(0, monthlyBaseSalary - potonganAlpa);
      if (structure.allowOvertime === false) {
        upahLembur = 0;
        isAllInOvertime = true;
      }
    }

    const compResult = computeStructureComponents(structure, data.salaryComponents, {
      hadir,
      hariPenuh,
      upahPokok,
    });
    earningLines = compResult.earningLines;
    deductionLines = compResult.deductionLines;
    tunjanganTotal = compResult.tunjanganTotal;
    potonganStrukturTotal = compResult.potonganStrukturTotal;
  }

  // THR yang digabung ke slip periode berjalan (menghormati skema per-karyawan & kebijakan masing-masing kelompok)
  const thrNominal = (data.thrRecords || [])
    .filter(
      (t) =>
        t.karyawanId === empId &&
        t.periodeBulan === effectiveMonth &&
        t.includeInPayroll &&
        t.status !== "Nonaktif" &&
        t.scheme !== "disabled"
    )
    .reduce((s, t) => s + Math.max(0, Math.round(t.nominalThr || 0)), 0);

  const gajiKotor = upahPokok + upahLembur + tunjanganTotal + thrNominal;

  // PPh 21 Skema TER (PMK 168/2023)
  const ptkpStatus = emp?.ptkpStatus || "TK/0";
  const pph21Method = data.settings.pph21Method || "gross";
  const pph21Calc = data.settings.pph21Enabled
    ? calcPph21Ter(gajiKotor, ptkpStatus)
    : { kategori: calcPph21Ter(0, ptkpStatus).kategori, ratePercent: 0, taxNominal: 0 };
  const pph21Nominal = pph21Calc.taxNominal;
  const pph21Deduction = data.settings.pph21Enabled && pph21Method === "gross" ? pph21Nominal : 0;

  const pots = data.deductions.filter((d) => d.karyawanId === empId && d.periode === effectiveMonth);
  const potNonKasbon = pots.filter((p) => !p.isSystemKasbon).reduce((s, p) => s + p.nominal, 0);
  const potKasbon = pots.filter((p) => p.isSystemKasbon).reduce((s, p) => s + p.nominal, 0);
  const totalPotongan = dendaTelat + potonganStrukturTotal + potNonKasbon + potKasbon + pph21Deduction;
  const gajiBersih = Math.max(0, gajiKotor - totalPotongan);

  const gajiBersihSebelumKasbon = Math.max(
    0,
    gajiKotor - dendaTelat - potonganStrukturTotal - potNonKasbon - pph21Deduction
  );
  const activeLoans = data.loans.filter(
    (l) => l.karyawanId === empId && ["Menunggu", "Diproses", "Dicairkan"].includes(l.status)
  );
  const totalKasbonAktif = activeLoans.reduce((s, l) => {
    if (l.periode === effectiveMonth) {
      // Untuk pinjaman baru bulan ini: jika multi-tenor, beban aktif bulan ini adalah cicilan bulan ini atau pokok
      const instThisMonth = l.installmentSchedule?.find((inst) => inst.periode === effectiveMonth);
      return s + (instThisMonth ? instThisMonth.nominal : l.nominal);
    }
    // Pinjaman bulan sebelumnya dengan cicilan jatuh tempo di bulan ini
    const instDue = l.installmentSchedule?.find((inst) => inst.periode === effectiveMonth);
    return s + (instDue ? instDue.nominal : 0);
  }, 0);
  const step = data.settings.loanStep || 50000;
  const limitBasis = data.settings.limitBasis || "gross";
  const basisGajiLimit = limitBasis === "net_before_kasbon" ? gajiBersihSebelumKasbon : gajiKotor;
  const rawPercentCap = Math.floor((basisGajiLimit * (data.settings.limitPercent / 100)) / step) * step;
  const maxLoanNominal = Math.max(0, Number(data.settings.maxLoanNominal) || 0);
  const maxCap =
    maxLoanNominal > 0
      ? Math.min(rawPercentCap, Math.floor(maxLoanNominal / step) * step)
      : rawPercentCap;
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
    gajiBersihSebelumKasbon,
    limitBasis,
    basisGajiLimit,
    maxLoanNominal,
    potonganStrukturTotal,
    potNonKasbon,
    potKasbon,
    totalPotongan,
    gajiBersih,
    pots,
    earningLines,
    deductionLines,
    structureId,
    structureName,
    salaryType: isMonthlyFixed ? "monthly_fixed" : "daily",
    isIndividualStaffPackage,
    monthlyBaseSalary,
    alpaDays,
    potonganAlpa,
    isAllInOvertime,
    periodId: periodObj?.id,
    periodLabel: periodObj?.nama || fmtMonthId(effectiveMonth),
    periodRange: periodObj ? `${fmtDateId(periodObj.startDate)} – ${fmtDateId(periodObj.endDate)}` : undefined,
    totalKasbonAktif,
    maxCap,
    sisaLimit,
    thrNominal,
    ptkpStatus,
    pph21Kategori: pph21Calc.kategori,
    pph21RatePercent: pph21Calc.ratePercent,
    pph21Nominal,
    pph21Method,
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

/** Kembalikan tanggal Senin ("YYYY-MM-DD") untuk minggu yang memuat `iso`. */
export function getWeekMondayIso(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  const dow = d.getDay(); // 0=Min, 1=Sen, ..., 6=Sab
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  d.setDate(d.getDate() + diffToMonday);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Format rentang minggu pendek Indonesia, misal "21 – 27 Des 2026". */
export function fmtWeekRangeShort(mondayIso: string): string {
  const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const sundayIso = addDaysIso(mondayIso, 6);
  const [sy, sm, sd] = mondayIso.split("-");
  const [ey, em, ed] = sundayIso.split("-");
  const smName = months[Number(sm) - 1] || sm;
  const emName = months[Number(em) - 1] || em;
  if (sy === ey && sm === em) {
    return `${Number(sd)} – ${Number(ed)} ${emName} ${ey}`;
  }
  if (sy === ey) {
    return `${Number(sd)} ${smName} – ${Number(ed)} ${emName} ${ey}`;
  }
  return `${Number(sd)} ${smName} ${sy} – ${Number(ed)} ${emName} ${ey}`;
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
