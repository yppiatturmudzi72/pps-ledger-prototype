import type {
  AppDataState,
  AppSettings,
  DeductionPreset,
  Employee,
  LocationItem,
  PayrollComponentLine,
  PayrollCycleType,
  PayrollPeriod,
  SalaryComponent,
  SalaryComponentCalcType,
  SalaryStructure,
  StaffDeductionPolicy,
  StaffSalaryPackage,
  WorkRule,
} from "./types";
import { DEFAULT_WORK_RULES, resolveLocationDefaultWorkRule } from "./workRules";

export const SALARY_CALC_TYPE_LABELS: Record<SalaryComponentCalcType, string> = {
  fixed_monthly: "Tetap / Bulan (Rp)",
  per_day_present: "Per Hari Hadir (Rp/hari)",
  per_full_day: "Per Hari Penuh (Rp/hari)",
  percent_of_base: "Persentase Upah Pokok (%)",
  manual: "Input Manual (Insidental)",
};

export const PAYROLL_CYCLE_LABELS: Record<PayrollCycleType, string> = {
  monthly: "Bulanan",
  biweekly: "2 Mingguan",
  weekly: "Mingguan",
};

export const DEFAULT_SALARY_COMPONENTS: SalaryComponent[] = [
  {
    id: "cmp-makan",
    kode: "TJ-MKN",
    nama: "Tunjangan Makan",
    kategori: "earning",
    calcType: "per_day_present",
    defaultValue: 15000,
    active: true,
    keterangan: "Dihitung otomatis berdasarkan jumlah hari hadir efektif.",
  },
  {
    id: "cmp-transport",
    kode: "TJ-TRN",
    nama: "Tunjangan Transport",
    kategori: "earning",
    calcType: "per_day_present",
    defaultValue: 10000,
    active: true,
    keterangan: "Uang transport harian kehadiran kerja.",
  },
  {
    id: "cmp-premi",
    kode: "TJ-HDR",
    nama: "Premi Kehadiran Penuh",
    kategori: "earning",
    calcType: "per_full_day",
    defaultValue: 5000,
    active: true,
    keterangan: "Bonus tambahan untuk setiap shift hadir penuh.",
  },
  {
    id: "cmp-jabatan",
    kode: "TJ-JBT",
    nama: "Tunjangan Jabatan / Skill",
    kategori: "earning",
    calcType: "fixed_monthly",
    defaultValue: 200000,
    active: true,
    keterangan: "Tunjangan tetap bulanan untuk posisi tertentu.",
  },
  {
    id: "cmp-bpjs-jht",
    kode: "PT-JHT",
    nama: "BPJS TK — JHT Karyawan",
    kategori: "deduction",
    calcType: "percent_of_base",
    defaultValue: 2,
    active: true,
    keterangan: "Potongan iuran JHT porsi karyawan 2% (skema PKWT / PU).",
  },
  {
    id: "cmp-bpjs-jp",
    kode: "PT-JP",
    nama: "BPJS TK — Jaminan Pensiun",
    kategori: "deduction",
    calcType: "percent_of_base",
    defaultValue: 1,
    active: true,
    keterangan: "Opsional untuk karyawan PKWT/Tetap — 1% dari upah pokok.",
  },
  {
    id: "cmp-bpjs-kes",
    kode: "PT-KES",
    nama: "BPJS Kesehatan Karyawan",
    kategori: "deduction",
    calcType: "percent_of_base",
    defaultValue: 1,
    active: true,
    keterangan: "Potongan iuran BPJS Kesehatan porsi karyawan 1% (skema PKWT / PU).",
  },
  {
    id: "cmp-bpjs-bpu",
    kode: "PT-BPU",
    nama: "BPJS TK — BPU Flat (Otomatis)",
    kategori: "deduction",
    calcType: "fixed_monthly",
    defaultValue: 16800,
    active: true,
    keterangan: "Opsional jika ingin memotong iuran BPU flat Rp 16.800 otomatis lewat Struktur Gaji.",
  },
];

export function isBpjsDeductionName(name: string): boolean {
  const s = (name || "").toLowerCase();
  return (
    s.includes("bpjs") ||
    s.includes("bpu") ||
    s.includes("jht") ||
    s.includes("jaminan pensiun") ||
    s.includes("kesehatan karyawan")
  );
}

export function isRoutineDeductionName(jenis: string): boolean {
  const s = (jenis || "").trim().toLowerCase();
  return s === "admin bank" || isBpjsDeductionName(s);
}

export function getPreviousMonthStr(ym: string): string {
  const parts = (ym || "").split("-");
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return "2026-11";
  const prevM = m === 1 ? 12 : m - 1;
  const prevY = m === 1 ? y - 1 : y;
  return `${prevY}-${String(prevM).padStart(2, "0")}`;
}

export function structureHasBpjs(
  structure: SalaryStructure | null | undefined,
  allComponents: SalaryComponent[] | undefined
): string[] {
  if (!structure || !structure.components?.length) return [];
  const catalog =
    allComponents && allComponents.length > 0 ? allComponents : DEFAULT_SALARY_COMPONENTS;
  const cmpMap = new Map(catalog.map((c) => [c.id, c]));
  const labels: string[] = [];
  for (const item of structure.components) {
    if (!item.active || (Number(item.value) || 0) <= 0) continue;
    const def = cmpMap.get(item.componentId);
    if (!def || !def.active || def.kategori !== "deduction" || def.calcType === "manual") continue;
    if (isBpjsDeductionName(def.nama) || isBpjsDeductionName(def.kode)) {
      labels.push(
        `${def.nama} (${
          def.calcType === "percent_of_base"
            ? `${item.value}%`
            : `Rp ${Number(item.value).toLocaleString("id-ID")}`
        })`
      );
    }
  }
  return labels;
}

export const DEFAULT_STAFF_DEDUCTION_POLICY: StaffDeductionPolicy = {
  deductAlpaProrata: true,
  monthlyWorkingDays: 25,
  bpjsJhtEnabled: true,
  bpjsJhtPercent: 2,
  bpjsKesEnabled: true,
  bpjsKesPercent: 1,
  bpjsJpEnabled: false,
  bpjsJpPercent: 1,
  routineDeductions: [],
};

export function resolveStaffDeductionPolicy(
  settings?: Pick<AppSettings, "staffDeductionPolicy">
): StaffDeductionPolicy {
  const raw = settings?.staffDeductionPolicy;
  if (!raw) {
    return {
      ...DEFAULT_STAFF_DEDUCTION_POLICY,
      routineDeductions: [],
    };
  }
  return {
    deductAlpaProrata: raw.deductAlpaProrata !== false,
    monthlyWorkingDays: Math.max(1, Math.min(31, Math.round(Number(raw.monthlyWorkingDays) || 25))),
    bpjsJhtEnabled: Boolean(raw.bpjsJhtEnabled),
    bpjsJhtPercent: Math.max(0, Number(raw.bpjsJhtPercent) || 0),
    bpjsKesEnabled: Boolean(raw.bpjsKesEnabled),
    bpjsKesPercent: Math.max(0, Number(raw.bpjsKesPercent) || 0),
    bpjsJpEnabled: Boolean(raw.bpjsJpEnabled),
    bpjsJpPercent: Math.max(0, Number(raw.bpjsJpPercent) || 0),
    routineDeductions: Array.isArray(raw.routineDeductions)
      ? raw.routineDeductions.map((r) => ({
          id: r.id,
          nama: (r.nama || "").trim(),
          nominal: Math.max(0, Math.round(Number(r.nominal) || 0)),
          active: r.active !== false,
        }))
      : [],
  };
}

export function isStaffEnrolledBpjs(pkg: StaffSalaryPackage | undefined): boolean {
  if (!pkg) return false;
  if (typeof pkg.enrollBpjs === "boolean") return pkg.enrollBpjs;
  return Boolean(
    (pkg.bpjsJhtPercent || 0) > 0 || (pkg.bpjsKesPercent || 0) > 0 || (pkg.bpjsJpPercent || 0) > 0
  );
}

export function getStaffPackageBpjsLabels(
  pkg: StaffSalaryPackage | undefined,
  policy: StaffDeductionPolicy
): string[] {
  if (!isStaffEnrolledBpjs(pkg)) return [];
  const labels: string[] = [];
  if (policy.bpjsJhtEnabled && policy.bpjsJhtPercent > 0) {
    labels.push(`BPJS TK — JHT Karyawan (${policy.bpjsJhtPercent}%)`);
  }
  if (policy.bpjsJpEnabled && policy.bpjsJpPercent > 0) {
    labels.push(`BPJS TK — Jaminan Pensiun (${policy.bpjsJpPercent}%)`);
  }
  if (policy.bpjsKesEnabled && policy.bpjsKesPercent > 0) {
    labels.push(`BPJS Kesehatan Karyawan (${policy.bpjsKesPercent}%)`);
  }
  return labels;
}

export function computeIndividualStaffPackageLines(
  pkg: StaffSalaryPackage,
  policy: StaffDeductionPolicy
): {
  earningLines: PayrollComponentLine[];
  deductionLines: PayrollComponentLine[];
  tunjanganTotal: number;
  potonganStrukturTotal: number;
} {
  const earningLines: PayrollComponentLine[] = [];
  const deductionLines: PayrollComponentLine[] = [];
  const base = Math.max(0, Math.round(pkg.monthlyBaseSalary || 0));

  for (const alw of pkg.allowances || []) {
    const nom = Math.max(0, Math.round(Number(alw.nominal) || 0));
    const nama = (alw.nama || "").trim();
    if (!nama || nom <= 0) continue;
    earningLines.push({
      id: alw.id,
      kode: "TJ-IND",
      nama,
      kategori: "earning",
      nominal: nom,
      detail: "Tunjangan tetap individual / bulan",
    });
  }

  // Potongan BPJS mengikuti Kebijakan Kantor terpusat jika staff dicentang "Ikut BPJS Kantor"
  if (isStaffEnrolledBpjs(pkg) && base > 0) {
    if (policy.bpjsJhtEnabled && policy.bpjsJhtPercent > 0) {
      deductionLines.push({
        id: "staff-bpjs-jht",
        kode: "PT-JHT",
        nama: "BPJS TK — JHT Karyawan",
        kategori: "deduction",
        nominal: Math.round((base * policy.bpjsJhtPercent) / 100),
        detail: `${policy.bpjsJhtPercent}% × gaji pokok (Kebijakan Kantor)`,
      });
    }
    if (policy.bpjsJpEnabled && policy.bpjsJpPercent > 0) {
      deductionLines.push({
        id: "staff-bpjs-jp",
        kode: "PT-JP",
        nama: "BPJS TK — Jaminan Pensiun",
        kategori: "deduction",
        nominal: Math.round((base * policy.bpjsJpPercent) / 100),
        detail: `${policy.bpjsJpPercent}% × gaji pokok (Kebijakan Kantor)`,
      });
    }
    if (policy.bpjsKesEnabled && policy.bpjsKesPercent > 0) {
      deductionLines.push({
        id: "staff-bpjs-kes",
        kode: "PT-KES",
        nama: "BPJS Kesehatan Karyawan",
        kategori: "deduction",
        nominal: Math.round((base * policy.bpjsKesPercent) / 100),
        detail: `${policy.bpjsKesPercent}% × gaji pokok (Kebijakan Kantor)`,
      });
    }
  }

  // Potongan rutin seragam se-kantor dari Kebijakan Potongan Staff Internal
  for (const rd of policy.routineDeductions || []) {
    if (!rd.active || !rd.nama || rd.nominal <= 0) continue;
    deductionLines.push({
      id: `staff-rd-${rd.id}`,
      kode: "PT-STF",
      nama: rd.nama,
      kategori: "deduction",
      nominal: Math.round(rd.nominal),
      detail: "Potongan rutin kantor / bulan",
    });
  }

  return {
    earningLines,
    deductionLines,
    tunjanganTotal: earningLines.reduce((s, l) => s + l.nominal, 0),
    potonganStrukturTotal: deductionLines.reduce((s, l) => s + l.nominal, 0),
  };
}

export function getStructureBpjsInfo(
  data: Pick<AppDataState, "salaryStructures" | "salaryComponents" | "locations" | "workRules"> & {
    settings?: AppSettings;
  },
  emp: Employee
): { hasBpjs: boolean; structureName: string; labels: string[] } {
  if (emp.isInternalStaff) {
    const policy = resolveStaffDeductionPolicy(data.settings);
    const labels = getStaffPackageBpjsLabels(emp.staffSalaryPackage, policy);
    return {
      hasBpjs: labels.length > 0,
      structureName: "Kebijakan BPJS Staff Internal",
      labels,
    };
  }
  const st = resolveEmployeeSalaryStructure(data, emp);
  const labels = structureHasBpjs(st, data.salaryComponents);
  return {
    hasBpjs: labels.length > 0,
    structureName: st?.nama || "Default Perusahaan",
    labels,
  };
}

export const DEFAULT_DEDUCTION_PRESETS: DeductionPreset[] = [
  { id: "preset-admin-bank", nama: "Admin Bank" },
  { id: "preset-bpu-bpjs", nama: "BPU / BPJS" },
  { id: "preset-seragam", nama: "Seragam" },
  { id: "preset-claim", nama: "Claim" },
];

export function resolveDeductionPresets(presets?: DeductionPreset[]): DeductionPreset[] {
  if (presets !== undefined) return presets;
  return DEFAULT_DEDUCTION_PRESETS;
}

export function getMatchingStructureDeductionLabels(
  data: Pick<AppDataState, "salaryStructures" | "salaryComponents" | "locations" | "workRules"> & {
    settings?: AppSettings;
  },
  emp: Employee,
  jenis: string
): { structureName: string; labels: string[] } {
  const query = (jenis || "").trim().toLowerCase();
  if (query.length < 3) return { structureName: "Default Perusahaan", labels: [] };
  if (emp.isInternalStaff) {
    const policy = resolveStaffDeductionPolicy(data.settings);
    const labels: string[] = [];
    for (const rd of policy.routineDeductions || []) {
      if (!rd.active || rd.nominal <= 0) continue;
      const rdNama = (rd.nama || "").trim().toLowerCase();
      if (!rdNama) continue;
      const isMatch =
        rdNama === query ||
        rdNama.includes(query) ||
        (rdNama.length >= 4 && query.includes(rdNama));
      if (isMatch) {
        labels.push(`${rd.nama} (Rp ${Math.round(rd.nominal).toLocaleString("id-ID")})`);
      }
    }
    return { structureName: "Kebijakan Potongan Staff Internal", labels };
  }
  const st = resolveEmployeeSalaryStructure(data, emp);
  if (!st || !st.components?.length) {
    return { structureName: st?.nama || "Default Perusahaan", labels: [] };
  }
  const catalog =
    data.salaryComponents && data.salaryComponents.length > 0
      ? data.salaryComponents
      : DEFAULT_SALARY_COMPONENTS;
  const cmpMap = new Map(catalog.map((c) => [c.id, c]));
  const labels: string[] = [];

  for (const item of st.components) {
    if (!item.active || (Number(item.value) || 0) <= 0) continue;
    const def = cmpMap.get(item.componentId);
    if (!def || !def.active || def.kategori !== "deduction" || def.calcType === "manual") continue;
    const defNama = (def.nama || "").trim().toLowerCase();
    const defKode = (def.kode || "").trim().toLowerCase();
    const isMatch =
      defNama === query ||
      defKode === query ||
      defNama.includes(query) ||
      (defNama.length >= 4 && query.includes(defNama));
    if (isMatch) {
      labels.push(
        `${def.nama} (${
          def.calcType === "percent_of_base"
            ? `${item.value}%`
            : `Rp ${Number(item.value).toLocaleString("id-ID")}`
        })`
      );
    }
  }
  return { structureName: st.nama || "Default Perusahaan", labels };
}

export function createDefaultStructureForLocation(
  loc: LocationItem,
  workRules: WorkRule[]
): SalaryStructure {
  const defRule = resolveLocationDefaultWorkRule(workRules, loc);
  const isFullPackage = loc.id === "loc-4" || loc.id === "loc-5";

  return {
    id: `str-${loc.id}`,
    kode: `STR-${loc.kode}`,
    nama: `Struktur Gaji — ${loc.nama}`,
    lokasiId: loc.id,
    workRuleId: loc.defaultWorkRuleId || defRule.id || DEFAULT_WORK_RULES[0].id,
    dailyRate: loc.rate12h || 100000,
    overtimeHourlyRate: defRule.overtimeHourlyRate || 15000,
    graceMinutes: loc.graceMinutes ?? defRule.graceMinutes ?? 10,
    latePenaltyMode: loc.latePenaltyMode ?? defRule.latePenaltyMode ?? "per_minute",
    latePenaltyPerMinute: loc.latePenaltyPerMinute ?? defRule.latePenaltyPerMinute ?? 500,
    latePenaltyBlockMinutes: loc.latePenaltyBlockMinutes ?? defRule.latePenaltyBlockMinutes ?? 30,
    latePenaltyPerBlock: loc.latePenaltyPerBlock ?? defRule.latePenaltyPerBlock ?? 15000,
    earlyOutPenaltyEnabled: Boolean(loc.earlyOutPenaltyEnabled ?? defRule.earlyOutPenaltyEnabled),
    components: isFullPackage
      ? [
          { componentId: "cmp-makan", value: 15000, active: true },
          { componentId: "cmp-transport", value: 10000, active: true },
          { componentId: "cmp-premi", value: 5000, active: true },
          { componentId: "cmp-bpjs-jht", value: 2, active: true },
          { componentId: "cmp-bpjs-kes", value: 1, active: true },
        ]
      : [
          { componentId: "cmp-makan", value: 10000, active: true },
          { componentId: "cmp-transport", value: 5000, active: true },
        ],
    isDefaultForLocation: true,
    active: true,
  };
}

export function createDefaultStaffMonthlyStructure(hqLocId = "loc-hq"): SalaryStructure {
  return {
    id: "str-staff-bulanan",
    kode: "STR-STAFF",
    nama: "Struktur Gaji Bulanan — Staff Internal",
    lokasiId: hqLocId,
    salaryType: "monthly_fixed",
    monthlyBaseSalary: 4500000,
    monthlyWorkingDays: 25,
    deductAlpaProrata: true,
    allowOvertime: false,
    workRuleId: "wr-8h-block",
    dailyRate: 180000,
    overtimeHourlyRate: 25000,
    graceMinutes: 15,
    latePenaltyMode: "none",
    latePenaltyPerMinute: 0,
    latePenaltyBlockMinutes: 30,
    latePenaltyPerBlock: 0,
    earlyOutPenaltyEnabled: false,
    components: [
      { componentId: "cmp-jabatan", value: 500000, active: true },
      { componentId: "cmp-makan", value: 20000, active: true },
      { componentId: "cmp-transport", value: 15000, active: true },
      { componentId: "cmp-bpjs-jht", value: 2, active: true },
      { componentId: "cmp-bpjs-kes", value: 1, active: true },
    ],
    isDefaultForLocation: true,
    active: true,
  };
}

export function createDefaultSalaryStructures(
  locations: LocationItem[],
  workRules: WorkRule[]
): SalaryStructure[] {
  const list: SalaryStructure[] = [];
  for (const loc of locations) {
    if (loc.id === "loc-hq") continue; // Staff internal menggunakan Paket Gaji Individual eksplisit, bukan template lokasi
    list.push(createDefaultStructureForLocation(loc, workRules));
  }
  return list;
}

function monthLastDayIso(ym: string): string {
  const [yStr, mStr] = ym.split("-");
  const y = Number(yStr) || 2026;
  const m = Number(mStr) || 12;
  const lastDay = new Date(y, m, 0).getDate();
  return `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
}

function shiftMonthYm(ym: string, delta: number): string {
  const [yStr, mStr] = ym.split("-");
  const d = new Date(Number(yStr) || 2026, (Number(mStr) || 12) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabelId(ym: string): string {
  const months = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
  ];
  const [y, m] = ym.split("-");
  return `${months[Number(m) - 1] || m} ${y}`;
}

function currentLocalYm(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function createDefaultPayrollPeriods(currentPeriod?: string): PayrollPeriod[] {
  const curYm = currentPeriod || currentLocalYm();
  const prevYm = shiftMonthYm(curYm, -1);
  const nextYm = shiftMonthYm(curYm, 1);
  const curLabel = monthLabelId(curYm);
  const prevLabel = monthLabelId(prevYm);
  const curEnd = monthLastDayIso(curYm);
  const prevEnd = monthLastDayIso(prevYm);

  return [
    {
      id: `per-${curYm}-all`,
      kode: `PAY-${curYm}`,
      nama: `${curLabel} — Reguler`,
      periodeBulan: curYm,
      lokasiId: "",
      cycleType: "monthly",
      startDate: `${curYm}-01`,
      endDate: curEnd,
      payDate: `${nextYm}-01`,
      status: "Diproses",
      catatan: "Periode penggajian bulanan standar seluruh perusahaan.",
    },
    {
      id: `per-${curYm}-cmb`,
      kode: `PAY-${curYm}-CMB`,
      nama: `${curLabel} — Combiphar (Cut-off 25)`,
      periodeBulan: curYm,
      lokasiId: "loc-5",
      cycleType: "monthly",
      startDate: `${prevYm}-26`,
      endDate: `${curYm}-25`,
      payDate: `${curYm}-28`,
      status: "Draft",
      catatan: "Siklus cut-off khusus mitra Combiphar tgl 26 s/d 25.",
    },
    {
      id: `per-${prevYm}-all`,
      kode: `PAY-${prevYm}`,
      nama: `${prevLabel} — Reguler`,
      periodeBulan: prevYm,
      lokasiId: "",
      cycleType: "monthly",
      startDate: `${prevYm}-01`,
      endDate: prevEnd,
      payDate: `${curYm}-01`,
      status: "Dibayar",
      lockedBy: "Rina Marlina",
      lockedAt: `${prevEnd} 17:10 WIB`,
      paidAt: `${curYm}-01 09:00 WIB`,
      catatan: `Penggajian ${prevLabel} selesai dicairkan.`,
    },
  ];
}

export function resolveEmployeeSalaryStructure(
  data: Pick<AppDataState, "salaryStructures" | "locations" | "workRules">,
  emp: Employee
): SalaryStructure | null {
  const structures = data.salaryStructures || [];
  if (emp.salaryStructureId) {
    const direct = structures.find((s) => s.id === emp.salaryStructureId && s.active);
    if (direct) return direct;
  }
  const locDefault = structures.find(
    (s) => s.lokasiId === emp.lokasiId && s.isDefaultForLocation && s.active
  );
  if (locDefault) return locDefault;

  const locAny = structures.find((s) => s.lokasiId === emp.lokasiId && s.active);
  if (locAny) return locAny;

  const loc = data.locations.find((l) => l.id === emp.lokasiId);
  if (loc) {
    return createDefaultStructureForLocation(loc, data.workRules || DEFAULT_WORK_RULES);
  }
  return structures[0] || null;
}

export function resolveActivePayrollPeriod(
  data: Pick<AppDataState, "payrollPeriods" | "activePayrollPeriodId">,
  periodId?: string
): PayrollPeriod | null {
  const periods = data.payrollPeriods || [];
  if (periods.length === 0) return null;
  if (periodId) {
    const hit = periods.find((p) => p.id === periodId);
    if (hit) return hit;
  }
  if (data.activePayrollPeriodId) {
    const active = periods.find((p) => p.id === data.activePayrollPeriodId);
    if (active) return active;
  }
  return periods[0];
}

export function computeStructureComponents(
  structure: SalaryStructure | null,
  allComponents: SalaryComponent[] | undefined,
  metrics: {
    hadir: number;
    hariPenuh: number;
    upahPokok: number;
  }
): {
  earningLines: PayrollComponentLine[];
  deductionLines: PayrollComponentLine[];
  tunjanganTotal: number;
  potonganStrukturTotal: number;
} {
  const earningLines: PayrollComponentLine[] = [];
  const deductionLines: PayrollComponentLine[] = [];
  if (!structure || !structure.components?.length) {
    return { earningLines, deductionLines, tunjanganTotal: 0, potonganStrukturTotal: 0 };
  }

  const catalog = allComponents && allComponents.length > 0 ? allComponents : DEFAULT_SALARY_COMPONENTS;
  const cmpMap = new Map(catalog.map((c) => [c.id, c]));

  for (const item of structure.components) {
    if (!item.active) continue;
    const def = cmpMap.get(item.componentId);
    if (!def || !def.active || def.calcType === "manual") continue;

    const val = Math.max(0, Number(item.value) || 0);
    if (val <= 0) continue;

    let nominal = 0;
    let detail = "";

    switch (def.calcType) {
      case "fixed_monthly":
        nominal = metrics.hadir > 0 || metrics.upahPokok > 0 ? Math.round(val) : 0;
        detail = "Tetap bulanan";
        break;
      case "per_day_present":
        nominal = Math.round(metrics.hadir * val);
        detail = `${metrics.hadir} hari × Rp ${val.toLocaleString("id-ID")}`;
        break;
      case "per_full_day":
        nominal = Math.round(metrics.hariPenuh * val);
        detail = `${metrics.hariPenuh} hr penuh × Rp ${val.toLocaleString("id-ID")}`;
        break;
      case "percent_of_base":
        nominal = Math.round((metrics.upahPokok * val) / 100);
        detail = `${val}% × Upah Pokok`;
        break;
      default:
        nominal = 0;
    }

    if (nominal <= 0) continue;

    const line: PayrollComponentLine = {
      id: def.id,
      kode: def.kode,
      nama: def.nama,
      kategori: def.kategori,
      nominal,
      detail,
    };

    if (def.kategori === "earning") {
      earningLines.push(line);
    } else {
      deductionLines.push(line);
    }
  }

  const tunjanganTotal = earningLines.reduce((s, l) => s + l.nominal, 0);
  const potonganStrukturTotal = deductionLines.reduce((s, l) => s + l.nominal, 0);

  return { earningLines, deductionLines, tunjanganTotal, potonganStrukturTotal };
}
