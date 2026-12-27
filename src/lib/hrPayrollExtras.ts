import type {
  AppDataState,
  BpjsKesStatus,
  BpjsTkSegment,
  ContractType,
  Employee,
  GenderCode,
  LoanInstallmentItem,
  PtkpStatus,
  ReligionType,
  ShirtSize,
} from "./types";
import { resolveEmployeeSalaryStructure } from "./payrollConfig";
import { resolveEmployeeWorkRule } from "./workRules";

export const PTKP_OPTIONS: { value: PtkpStatus; label: string; terCategory: "A" | "B" | "C" }[] = [
  { value: "TK/0", label: "TK/0 — Tidak Kawin, 0 Tanggungan (TER A)", terCategory: "A" },
  { value: "TK/1", label: "TK/1 — Tidak Kawin, 1 Tanggungan (TER A)", terCategory: "A" },
  { value: "K/0", label: "K/0 — Kawin, 0 Tanggungan (TER A)", terCategory: "A" },
  { value: "TK/2", label: "TK/2 — Tidak Kawin, 2 Tanggungan (TER B)", terCategory: "B" },
  { value: "TK/3", label: "TK/3 — Tidak Kawin, 3 Tanggungan (TER B)", terCategory: "B" },
  { value: "K/1", label: "K/1 — Kawin, 1 Tanggungan (TER B)", terCategory: "B" },
  { value: "K/2", label: "K/2 — Kawin, 2 Tanggungan (TER B)", terCategory: "B" },
  { value: "K/3", label: "K/3 — Kawin, 3 Tanggungan (TER C)", terCategory: "C" },
];

export const CONTRACT_TYPE_LABELS: Record<ContractType, string> = {
  PKWT: "PKWT (Kontrak)",
  PKWTT: "PKWTT (Tetap)",
  Harian: "Harian Lepas",
};

export const RELIGION_OPTIONS: ReligionType[] = [
  "Islam",
  "Kristen",
  "Katolik",
  "Hindu",
  "Buddha",
  "Konghucu",
];

export const GENDER_OPTIONS: { value: GenderCode; label: string }[] = [
  { value: "L", label: "Laki-laki (L)" },
  { value: "P", label: "Perempuan (P)" },
];

export const SHIRT_SIZE_OPTIONS: ShirtSize[] = ["S", "M", "L", "XL", "XXL", "XXXL"];

export const BPJS_TK_SEGMENT_OPTIONS: { value: BpjsTkSegment; label: string; shortLabel: string }[] = [
  { value: "none", label: "Belum Terdaftar", shortLabel: "Belum" },
  { value: "PU", label: "PU — Penerima Upah (JKK, JKM, JHT, JP)", shortLabel: "PU" },
  { value: "BPU", label: "BPU — Bukan Penerima Upah (JKK & JKM)", shortLabel: "BPU" },
];

export const BPJS_KES_STATUS_OPTIONS: { value: BpjsKesStatus; label: string; shortLabel: string }[] = [
  { value: "none", label: "Belum Terdaftar", shortLabel: "Belum" },
  { value: "PPU", label: "PPU — Ditanggung Perusahaan (4% + 1%)", shortLabel: "PPU" },
  { value: "Mandiri/PBI", label: "Mandiri / PBI", shortLabel: "Mandiri/PBI" },
];

export function calcAgeYears(tglLahir?: string, refDateIso?: string): number | null {
  if (!tglLahir || tglLahir.length < 10) return null;
  const birth = new Date(`${tglLahir.slice(0, 10)}T00:00:00`);
  const ref = refDateIso && refDateIso.length >= 10 ? new Date(`${refDateIso.slice(0, 10)}T00:00:00`) : new Date();
  if (Number.isNaN(birth.getTime()) || Number.isNaN(ref.getTime()) || ref < birth) return null;
  let years = ref.getFullYear() - birth.getFullYear();
  const mDiff = ref.getMonth() - birth.getMonth();
  if (mDiff < 0 || (mDiff === 0 && ref.getDate() < birth.getDate())) {
    years -= 1;
  }
  return Math.max(0, years);
}

export function formatTenureText(tglJoin?: string, refDateIso?: string, tglKeluar?: string): string {
  if (!tglJoin || tglJoin.length < 10) return "-";
  const endRef = tglKeluar && tglKeluar.length >= 10 ? tglKeluar : refDateIso || new Date().toISOString().slice(0, 10);
  const start = new Date(`${tglJoin.slice(0, 10)}T00:00:00`);
  const end = new Date(`${endRef.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return "-";
  let totalMonths = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
  if (end.getDate() < start.getDate()) totalMonths -= 1;
  totalMonths = Math.max(0, totalMonths);
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  if (years === 0 && months === 0) {
    const days = Math.max(0, Math.round((end.getTime() - start.getTime()) / 86400000));
    return `${days} hr`;
  }
  if (years === 0) return `${months} bln`;
  if (months === 0) return `${years} thn`;
  return `${years} thn ${months} bln`;
}

/** Tambah N bulan ke periode YYYY-MM -> YYYY-MM */
export function addMonthsToPeriod(periodYYYYMM: string, offsetMonths: number): string {
  const [yStr, mStr] = periodYYYYMM.split("-");
  const y = Number(yStr) || 2026;
  const m = (Number(mStr) || 1) - 1;
  const d = new Date(y, m + offsetMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Tambah N bulan ke tanggal ISO YYYY-MM-DD -> YYYY-MM-DD */
export function addMonthsToIsoDate(isoDate: string, months: number): string {
  const base = isoDate && isoDate.length >= 10 ? new Date(`${isoDate.slice(0, 10)}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return isoDate;
  const d = new Date(base.getFullYear(), base.getMonth() + months, base.getDate());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Hitung selisih hari (end - start) dalam hari bulat */
export function diffDaysIso(startIso: string, endIso: string): number {
  const a = new Date(`${startIso.slice(0, 10)}T00:00:00`).getTime();
  const b = new Date(`${endIso.slice(0, 10)}T00:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86400000);
}

/** Hitung masa kerja penuh (bulan) dari tanggal join hingga tanggal acuan */
export function calcTenureMonths(tglJoin: string, refDateIso: string): number {
  if (!tglJoin || tglJoin.length < 10) return 0;
  const start = new Date(`${tglJoin.slice(0, 10)}T00:00:00`);
  const end = new Date(`${refDateIso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return 0;
  let months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
  if (end.getDate() < start.getDate()) {
    months -= 1;
  }
  return Math.max(0, months);
}

export type ContractExpiryLevel = "expired" | "critical" | "warning" | "ok" | "permanent" | "unset";

export interface ContractStatusInfo {
  contractType: ContractType;
  startDate?: string;
  endDate?: string;
  daysRemaining: number | null;
  level: ContractExpiryLevel;
  label: string;
}

/** Evaluasi status kontrak & sisa hari menjelang habis kontrak (H-30 / H-7 / Expired) */
export function getEmployeeContractStatus(emp: Employee, todayIso: string): ContractStatusInfo {
  const type: ContractType = emp.contractType || (emp.isInternalStaff ? "PKWTT" : "PKWT");
  const startDate = emp.contractStartDate || emp.tglJoin;
  const endDate = emp.contractEndDate;

  if (type === "PKWTT") {
    return {
      contractType: "PKWTT",
      startDate,
      endDate: undefined,
      daysRemaining: null,
      level: "permanent",
      label: "Tetap (PKWTT)",
    };
  }

  if (!endDate || endDate.length < 10) {
    return {
      contractType: type,
      startDate,
      endDate: undefined,
      daysRemaining: null,
      level: "unset",
      label: `${type} • Belum diatur`,
    };
  }

  const days = diffDaysIso(todayIso, endDate);
  if (days < 0) {
    return {
      contractType: type,
      startDate,
      endDate,
      daysRemaining: days,
      level: "expired",
      label: `Habis ${Math.abs(days)} hr lalu`,
    };
  }
  if (days === 0) {
    return {
      contractType: type,
      startDate,
      endDate,
      daysRemaining: 0,
      level: "critical",
      label: "Habis Hari Ini",
    };
  }
  if (days <= 7) {
    return {
      contractType: type,
      startDate,
      endDate,
      daysRemaining: days,
      level: "critical",
      label: `H-${days} Habis`,
    };
  }
  if (days <= 30) {
    return {
      contractType: type,
      startDate,
      endDate,
      daysRemaining: days,
      level: "warning",
      label: `H-${days} Habis`,
    };
  }
  return {
    contractType: type,
    startDate,
    endDate,
    daysRemaining: days,
    level: "ok",
    label: `${type} • Sisa ${days} hr`,
  };
}

export interface AnnualLeaveBalance {
  year: number;
  quota: number;
  usedApproved: number;
  pendingDays: number;
  remaining: number;
  availableForNewRequest: number;
}

/** Hitung kuota & saldo cuti tahunan karyawan tanpa double-counting antara LeaveRequest & Attendance manual */
export function getAnnualLeaveBalance(
  data: AppDataState,
  empId: string,
  year: number
): AnnualLeaveBalance {
  const emp = data.employees.find((e) => e.id === empId);
  const defaultQuota = Math.max(0, Math.round(data.settings.defaultAnnualLeaveQuota ?? 12));
  const quota =
    emp && typeof emp.annualLeaveQuota === "number" && emp.annualLeaveQuota >= 0
      ? Math.round(emp.annualLeaveQuota)
      : defaultQuota;

  const yearPrefix = `${year}-`;
  const approvedDates = new Set<string>();
  let usedFromRequests = 0;
  let pendingDays = 0;

  (data.leaveRequests || []).forEach((req) => {
    if (req.karyawanId !== empId || req.jenis !== "Cuti") return;
    if (!req.tanggalMulai.startsWith(yearPrefix) && !req.tanggalSelesai.startsWith(yearPrefix)) return;

    // Hitung hari cuti dalam tahun yang dimaksud
    const start = req.tanggalMulai < `${year}-01-01` ? `${year}-01-01` : req.tanggalMulai;
    const end = req.tanggalSelesai > `${year}-12-31` ? `${year}-12-31` : req.tanggalSelesai;
    const daysInYear = Math.max(0, diffDaysIso(start, end) + 1);
    if (daysInYear <= 0) return;

    if (req.status === "Disetujui") {
      usedFromRequests += daysInYear;
      const startDate = new Date(`${start}T00:00:00`);
      for (let i = 0; i < daysInYear; i++) {
        const cur = new Date(startDate.getTime() + i * 86400000);
        const iso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, "0")}-${String(cur.getDate()).padStart(2, "0")}`;
        approvedDates.add(iso);
      }
    } else if (req.status === "Menunggu" || req.status === "Diproses") {
      pendingDays += daysInYear;
    }
  });

  // Tambah hari absensi manual bertipe "Cuti" yang belum tercatat via pengajuan disetujui
  let extraManualCutiDays = 0;
  data.attendance.forEach((a) => {
    if (
      a.karyawanId === empId &&
      a.status === "Cuti" &&
      a.tanggal.startsWith(yearPrefix) &&
      !approvedDates.has(a.tanggal)
    ) {
      extraManualCutiDays += 1;
    }
  });

  const usedApproved = usedFromRequests + extraManualCutiDays;
  const remaining = Math.max(0, quota - usedApproved);
  const availableForNewRequest = Math.max(0, quota - usedApproved - pendingDays);

  return {
    year,
    quota,
    usedApproved,
    pendingDays,
    remaining,
    availableForNewRequest,
  };
}

// --- PPh 21 TER Bulanan (PP 58/2023 & PMK 168/2023) ---
// Setiap tuple adalah [batasAtasBrutoRupiah, tarifPersen]
const TER_A_BRACKETS: [number, number][] = [
  [5_400_000, 0],
  [5_650_000, 0.25],
  [5_950_000, 0.5],
  [6_300_000, 0.75],
  [6_750_000, 1.0],
  [7_500_000, 1.25],
  [8_550_000, 1.5],
  [9_650_000, 1.75],
  [10_050_000, 2.0],
  [10_350_000, 2.25],
  [10_700_000, 2.5],
  [11_050_000, 3.0],
  [11_600_000, 3.5],
  [12_500_000, 4.0],
  [13_750_000, 5.0],
  [15_100_000, 6.0],
  [16_950_000, 7.0],
  [19_750_000, 8.0],
  [24_150_000, 9.0],
  [26_450_000, 10.0],
  [28_000_000, 11.0],
  [30_050_000, 12.0],
  [32_400_000, 13.0],
  [35_400_000, 14.0],
  [39_100_000, 15.0],
  [43_850_000, 16.0],
  [47_800_000, 17.0],
  [51_400_000, 18.0],
  [56_300_000, 19.0],
  [62_200_000, 20.0],
  [68_600_000, 21.0],
  [77_500_000, 22.0],
  [89_000_000, 23.0],
  [103_000_000, 24.0],
  [125_000_000, 25.0],
  [157_000_000, 26.0],
  [206_000_000, 27.0],
  [337_000_000, 28.0],
  [454_000_000, 29.0],
  [550_000_000, 30.0],
  [695_000_000, 31.0],
  [910_000_000, 32.0],
  [1_400_000_000, 33.0],
  [Infinity, 34.0],
];

const TER_B_BRACKETS: [number, number][] = [
  [6_200_000, 0],
  [6_500_000, 0.25],
  [6_850_000, 0.5],
  [7_300_000, 0.75],
  [9_200_000, 1.0],
  [10_750_000, 1.5],
  [11_250_000, 2.0],
  [11_600_000, 2.5],
  [12_600_000, 3.0],
  [13_600_000, 4.0],
  [14_950_000, 5.0],
  [16_400_000, 6.0],
  [18_450_000, 7.0],
  [21_850_000, 8.0],
  [26_000_000, 9.0],
  [27_700_000, 10.0],
  [29_350_000, 11.0],
  [31_450_000, 12.0],
  [33_950_000, 13.0],
  [37_100_000, 14.0],
  [41_100_000, 15.0],
  [45_800_000, 16.0],
  [49_500_000, 17.0],
  [53_800_000, 18.0],
  [58_500_000, 19.0],
  [64_000_000, 20.0],
  [71_000_000, 21.0],
  [80_000_000, 22.0],
  [93_000_000, 23.0],
  [109_000_000, 24.0],
  [129_000_000, 25.0],
  [163_000_000, 26.0],
  [211_000_000, 27.0],
  [374_000_000, 28.0],
  [459_000_000, 29.0],
  [555_000_000, 30.0],
  [704_000_000, 31.0],
  [957_000_000, 32.0],
  [1_405_000_000, 33.0],
  [Infinity, 34.0],
];

const TER_C_BRACKETS: [number, number][] = [
  [6_600_000, 0],
  [6_950_000, 0.25],
  [7_350_000, 0.5],
  [7_800_000, 0.75],
  [8_850_000, 1.0],
  [9_800_000, 1.25],
  [10_950_000, 1.5],
  [11_200_000, 1.75],
  [12_050_000, 2.0],
  [12_950_000, 3.0],
  [14_150_000, 4.0],
  [15_550_000, 5.0],
  [17_050_000, 6.0],
  [19_500_000, 7.0],
  [22_700_000, 8.0],
  [26_600_000, 9.0],
  [28_100_000, 10.0],
  [30_100_000, 11.0],
  [32_600_000, 12.0],
  [35_400_000, 13.0],
  [38_900_000, 14.0],
  [43_000_000, 15.0],
  [47_400_000, 16.0],
  [51_200_000, 17.0],
  [55_800_000, 18.0],
  [60_400_000, 19.0],
  [66_700_000, 20.0],
  [74_500_000, 21.0],
  [83_200_000, 22.0],
  [95_600_000, 23.0],
  [110_000_000, 24.0],
  [134_000_000, 25.0],
  [169_000_000, 26.0],
  [221_000_000, 27.0],
  [390_000_000, 28.0],
  [463_000_000, 29.0],
  [561_000_000, 30.0],
  [709_000_000, 31.0],
  [965_000_000, 32.0],
  [1_419_000_000, 33.0],
  [Infinity, 34.0],
];

export function getTerCategory(ptkp: PtkpStatus = "TK/0"): "A" | "B" | "C" {
  if (ptkp === "K/3") return "C";
  if (ptkp === "TK/2" || ptkp === "TK/3" || ptkp === "K/1" || ptkp === "K/2") return "B";
  return "A";
}

export function calcPph21Ter(
  grossMonthly: number,
  ptkp: PtkpStatus = "TK/0"
): { kategori: "A" | "B" | "C"; ratePercent: number; taxNominal: number } {
  const gross = Math.max(0, Math.round(grossMonthly || 0));
  const kategori = getTerCategory(ptkp);
  if (gross <= 0) return { kategori, ratePercent: 0, taxNominal: 0 };

  const brackets =
    kategori === "C" ? TER_C_BRACKETS : kategori === "B" ? TER_B_BRACKETS : TER_A_BRACKETS;
  const hit = brackets.find(([limit]) => gross <= limit) || brackets[brackets.length - 1];
  const ratePercent = hit[1];
  const taxNominal = Math.round((gross * ratePercent) / 100);
  return { kategori, ratePercent, taxNominal };
}

// --- Kalkulasi THR Keagamaan (Permenaker 6/2016 & PP 36/2021) ---
export interface ThrCalcPreview {
  masaKerjaBulan: number;
  eligible: boolean;
  isFull: boolean;
  basisUpah: number;
  nominalThr: number;
  formulaNote: string;
}

export function calcEmployeeThrPreview(
  data: AppDataState,
  emp: Employee,
  refDateIso: string
): ThrCalcPreview {
  const masaKerjaBulan = calcTenureMonths(emp.tglJoin, refDateIso);

  // Basis 1 bulan upah = gaji pokok + tunjangan tetap
  let basisUpah = 0;
  if (emp.isInternalStaff && emp.staffSalaryPackage && emp.staffSalaryPackage.monthlyBaseSalary > 0) {
    const fixedAllow = (emp.staffSalaryPackage.allowances || []).reduce((s, a) => s + (a.nominal || 0), 0);
    basisUpah = Math.round(emp.staffSalaryPackage.monthlyBaseSalary + fixedAllow);
  } else {
    const struct = resolveEmployeeSalaryStructure(data, emp);
    if (struct?.salaryType === "monthly_fixed" && (struct.monthlyBaseSalary || 0) > 0) {
      const fixedAllow = (struct.components || [])
        .filter((ci) => ci.active)
        .reduce((s, ci) => {
          const comp = (data.salaryComponents || []).find((c) => c.id === ci.componentId);
          if (!comp || comp.kategori !== "earning" || comp.calcType !== "fixed_monthly") return s;
          return s + (ci.value || 0);
        }, 0);
      basisUpah = Math.round((struct.monthlyBaseSalary || 0) + fixedAllow);
    } else {
      const rule = resolveEmployeeWorkRule(data.workRules, data.locations, emp);
      const daily = struct?.dailyRate || rule.dailyRate || 0;
      const workingDays = struct?.monthlyWorkingDays || 25;
      basisUpah = Math.round(daily * workingDays);
    }
  }

  if (masaKerjaBulan < 1) {
    return {
      masaKerjaBulan,
      eligible: false,
      isFull: false,
      basisUpah,
      nominalThr: 0,
      formulaNote: "Masa kerja < 1 bulan (belum berhak THR)",
    };
  }

  if (masaKerjaBulan >= 12) {
    return {
      masaKerjaBulan,
      eligible: true,
      isFull: true,
      basisUpah,
      nominalThr: basisUpah,
      formulaNote: "Penuh (100% × 1 bulan upah)",
    };
  }

  const nominalThr = Math.round((masaKerjaBulan / 12) * basisUpah);
  return {
    masaKerjaBulan,
    eligible: true,
    isFull: false,
    basisUpah,
    nominalThr,
    formulaNote: `Prorata (${masaKerjaBulan}/12 × 1 bulan upah)`,
  };
}

/** Susun jadwal cicilan kasbon multi-bulan yang totalnya persis sama dengan totalPotong */
export function buildLoanInstallmentSchedule(
  startPeriode: string,
  totalPotong: number,
  tenorMonths: number
): { tenor: number; installmentPerMonth: number; schedule: LoanInstallmentItem[] } {
  const tenor = Math.max(1, Math.min(6, Math.round(tenorMonths || 1)));
  const total = Math.max(0, Math.round(totalPotong || 0));
  if (tenor === 1) {
    return {
      tenor: 1,
      installmentPerMonth: total,
      schedule: [{ periode: startPeriode, ke: 1, nominal: total, status: "Terjadwal" }],
    };
  }
  const baseInstallment = Math.floor(total / tenor / 1000) * 1000;
  const perMonth = baseInstallment > 0 ? baseInstallment : Math.floor(total / tenor);
  const schedule: LoanInstallmentItem[] = [];
  let allocated = 0;
  for (let i = 0; i < tenor; i++) {
    const isLast = i === tenor - 1;
    const nominal = isLast ? Math.max(0, total - allocated) : perMonth;
    allocated += nominal;
    schedule.push({
      periode: addMonthsToPeriod(startPeriode, i),
      ke: i + 1,
      nominal,
      status: "Terjadwal",
    });
  }
  return {
    tenor,
    installmentPerMonth: perMonth,
    schedule,
  };
}
