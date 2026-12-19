import type {
  AppDataState,
  Employee,
  LocationItem,
  ShiftAssignment,
  ShiftDefinition,
  WorkRule,
} from "./types";

export const DEFAULT_SHIFTS: ShiftDefinition[] = [
  {
    id: "shf-pagi-8",
    kode: "PG-8",
    nama: "Shift Pagi (8 Jam)",
    jamMasuk: "08:00",
    jamPulang: "16:00",
    standardHours: 8,
    crossDay: false,
    active: true,
  },
  {
    id: "shf-siang-8",
    kode: "SG-8",
    nama: "Shift Siang (8 Jam)",
    jamMasuk: "14:00",
    jamPulang: "22:00",
    standardHours: 8,
    crossDay: false,
    active: true,
  },
  {
    id: "shf-malam-8",
    kode: "ML-8",
    nama: "Shift Malam (8 Jam)",
    jamMasuk: "22:00",
    jamPulang: "06:00",
    standardHours: 8,
    crossDay: true,
    active: true,
  },
  {
    id: "shf-panjang-12",
    kode: "S-12",
    nama: "Shift Panjang (12 Jam)",
    jamMasuk: "08:00",
    jamPulang: "20:00",
    standardHours: 12,
    crossDay: false,
    active: true,
  },
];

export const DEFAULT_WORK_RULES: WorkRule[] = [
  {
    id: "wr-12h-hourly",
    nama: "12 Jam — Proporsional Per Jam",
    standardHours: 12,
    dailyRate: 100000,
    useCustomDailyRate: false,
    wageMode: "hourly",
    halfDayMinHours: 6,
    fullDayMinHours: 12,
    overtimeEnabled: true,
    overtimeHourlyRate: 15000,
    overtimeRequiresApproval: true,
    graceMinutes: 10,
    latePenaltyMode: "per_minute",
    latePenaltyPerMinute: 500,
    latePenaltyBlockMinutes: 30,
    latePenaltyPerBlock: 15000,
    earlyOutPenaltyEnabled: false,
    active: true,
  },
  {
    id: "wr-12h-block",
    nama: "12 Jam — Gaji Blok (6j = Setengah)",
    standardHours: 12,
    dailyRate: 100000,
    useCustomDailyRate: false,
    wageMode: "block",
    halfDayMinHours: 6,
    fullDayMinHours: 12,
    overtimeEnabled: true,
    overtimeHourlyRate: 15000,
    overtimeRequiresApproval: true,
    graceMinutes: 10,
    latePenaltyMode: "per_minute",
    latePenaltyPerMinute: 500,
    latePenaltyBlockMinutes: 30,
    latePenaltyPerBlock: 15000,
    earlyOutPenaltyEnabled: false,
    active: true,
  },
  {
    id: "wr-8h-block",
    nama: "8 Jam — Gaji Blok (4j = Setengah)",
    standardHours: 8,
    dailyRate: 100000,
    useCustomDailyRate: false,
    wageMode: "block",
    halfDayMinHours: 4,
    fullDayMinHours: 8,
    overtimeEnabled: true,
    overtimeHourlyRate: 18000,
    overtimeRequiresApproval: true,
    graceMinutes: 15,
    latePenaltyMode: "per_block",
    latePenaltyPerMinute: 1000,
    latePenaltyBlockMinutes: 30,
    latePenaltyPerBlock: 15000,
    earlyOutPenaltyEnabled: true,
    active: true,
  },
  {
    id: "wr-8h-hourly",
    nama: "8 Jam — Proporsional Per Jam",
    standardHours: 8,
    dailyRate: 100000,
    useCustomDailyRate: false,
    wageMode: "hourly",
    halfDayMinHours: 4,
    fullDayMinHours: 8,
    overtimeEnabled: true,
    overtimeHourlyRate: 15000,
    overtimeRequiresApproval: true,
    graceMinutes: 10,
    latePenaltyMode: "per_minute",
    latePenaltyPerMinute: 1000,
    latePenaltyBlockMinutes: 30,
    latePenaltyPerBlock: 15000,
    earlyOutPenaltyEnabled: false,
    active: true,
  },
];

export function parseTimeToMinutes(hhmm?: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function calcElapsedMinutes(jamMasuk?: string, jamPulang?: string): number {
  const inMin = parseTimeToMinutes(jamMasuk);
  const outMin = parseTimeToMinutes(jamPulang);
  if (inMin === null || outMin === null) return 0;
  let diff = outMin - inMin;
  if (diff < 0) diff += 24 * 60;
  return diff;
}

/** Hitung menit terlambat masuk relatif terhadap jam masuk shift terjadwal (mendukung shift malam lintas hari). */
export function calcLateMinutes(scheduledIn?: string, actualIn?: string): number {
  const sMin = parseTimeToMinutes(scheduledIn);
  const aMin = parseTimeToMinutes(actualIn);
  if (sMin === null || aMin === null) return 0;
  let diff = aMin - sMin;
  // Normalisasi selisih lintas tengah malam ke rentang [-720, +720]
  if (diff < -720) diff += 1440;
  if (diff > 720) diff -= 1440;
  return diff > 0 ? diff : 0;
}

/** Hitung menit pulang lebih awal dari jadwal pulang shift. */
export function calcEarlyOutMinutes(
  scheduledIn?: string,
  scheduledOut?: string,
  actualOut?: string,
  crossDay?: boolean
): number {
  const sIn = parseTimeToMinutes(scheduledIn);
  const sOut = parseTimeToMinutes(scheduledOut);
  const aOut = parseTimeToMinutes(actualOut);
  if (sIn === null || sOut === null || aOut === null) return 0;

  let schedEnd = sOut;
  let actEnd = aOut;
  if (crossDay || sOut <= sIn) {
    schedEnd += 1440;
    if (actEnd < sIn - 120) actEnd += 1440;
  }
  const diff = schedEnd - actEnd;
  return diff > 0 && diff < 720 ? diff : 0;
}

/** Hitung nominal denda keterlambatan & pulang cepat sesuai parameter aturan kerja (toleransi, per menit / per blok menit). */
export function calcLatePenalty(
  rule: WorkRule,
  lateMinutes: number,
  earlyOutMinutes = 0
): {
  billableLateMinutes: number;
  billableEarlyMinutes: number;
  penalty: number;
} {
  const grace = Math.max(0, rule.graceMinutes || 0);
  const billableLateMinutes = lateMinutes > grace ? lateMinutes - grace : 0;
  const billableEarlyMinutes =
    rule.earlyOutPenaltyEnabled && earlyOutMinutes > grace ? earlyOutMinutes - grace : 0;
  const totalBillable = billableLateMinutes + billableEarlyMinutes;

  if (totalBillable <= 0 || rule.latePenaltyMode === "none") {
    return { billableLateMinutes, billableEarlyMinutes, penalty: 0 };
  }

  if (rule.latePenaltyMode === "per_minute") {
    return {
      billableLateMinutes,
      billableEarlyMinutes,
      penalty: Math.round(totalBillable * Math.max(0, rule.latePenaltyPerMinute || 0)),
    };
  }

  // per_block (misal per 30 menit / 15 menit)
  const blockSize = Math.max(1, rule.latePenaltyBlockMinutes || 30);
  const blocks = Math.ceil(totalBillable / blockSize);
  return {
    billableLateMinutes,
    billableEarlyMinutes,
    penalty: Math.round(blocks * Math.max(0, rule.latePenaltyPerBlock || 0)),
  };
}

/** Gabungkan WorkRule dengan tarif harian & aturan denda keterlambatan milik Perusahaan/Lokasi. */
export function resolveWorkRuleForLocation(rule: WorkRule, loc?: LocationItem): WorkRule {
  let resolved: WorkRule = { ...rule };

  // Nominal upah per hari mengikuti Tarif Upah / Hari milik Perusahaan (kecuali skema mengaktifkan tarif khusus)
  if (!resolved.useCustomDailyRate && loc && loc.rate12h > 0) {
    resolved = { ...resolved, dailyRate: loc.rate12h };
  }

  // Terapkan aturan toleransi & denda keterlambatan per perusahaan bila diatur pada Lokasi/Perusahaan
  if (loc && loc.latePenaltyMode !== undefined) {
    resolved = {
      ...resolved,
      graceMinutes: loc.graceMinutes ?? resolved.graceMinutes,
      latePenaltyMode: loc.latePenaltyMode,
      latePenaltyPerMinute: loc.latePenaltyPerMinute ?? resolved.latePenaltyPerMinute,
      latePenaltyBlockMinutes: loc.latePenaltyBlockMinutes ?? resolved.latePenaltyBlockMinutes,
      latePenaltyPerBlock: loc.latePenaltyPerBlock ?? resolved.latePenaltyPerBlock,
      earlyOutPenaltyEnabled: loc.earlyOutPenaltyEnabled ?? resolved.earlyOutPenaltyEnabled,
    };
  }

  return resolved;
}

/** Ambil WorkRule default milik suatu perusahaan/lokasi (sudah digabung tarif harian & denda perusahaan). */
export function resolveLocationDefaultWorkRule(
  workRules: WorkRule[] | undefined,
  loc?: LocationItem
): WorkRule {
  const rules = workRules && workRules.length > 0 ? workRules : DEFAULT_WORK_RULES;
  const baseRule =
    (loc?.defaultWorkRuleId && rules.find((r) => r.id === loc.defaultWorkRuleId)) ||
    rules[0] ||
    DEFAULT_WORK_RULES[0];
  return resolveWorkRuleForLocation(baseRule, loc);
}

/** Ambil WorkRule aktif milik karyawan (Prioritas: Pengecualian Karyawan -> Default Perusahaan -> Skema Pertama). Tarif harian & denda telat otomatis mengikuti Perusahaan kecuali skema memakai tarif khusus. */
export function resolveEmployeeWorkRule(
  workRules: WorkRule[] | undefined,
  locations: LocationItem[],
  emp: Employee
): WorkRule {
  const rules = workRules && workRules.length > 0 ? workRules : DEFAULT_WORK_RULES;
  const loc = locations.find((l) => l.id === emp.lokasiId);
  const overrideRule = emp.workRuleId ? rules.find((r) => r.id === emp.workRuleId) : undefined;
  if (overrideRule) {
    return resolveWorkRuleForLocation(overrideRule, loc);
  }
  return resolveLocationDefaultWorkRule(rules, loc);
}

/** Ambil Shift aktif karyawan pada tanggal tertentu (Prioritas: Roster Harian -> Default Shift Karyawan -> Shift Pertama). */
export function resolveEmployeeShiftForDate(
  data: Pick<AppDataState, "shifts" | "shiftSchedules" | "locations">,
  emp: Employee,
  dateIso: string
): {
  shift: ShiftDefinition;
  isOff: boolean;
  source: "roster" | "default";
} {
  const shifts = data.shifts && data.shifts.length > 0 ? data.shifts : DEFAULT_SHIFTS;
  const schedules: ShiftAssignment[] = data.shiftSchedules || [];
  const roster = schedules.find((s) => s.karyawanId === emp.id && s.tanggal === dateIso);

  if (roster) {
    if (roster.shiftId === "LIBUR") {
      const fallback =
        shifts.find((s) => s.id === emp.defaultShiftId) || shifts[0] || DEFAULT_SHIFTS[0];
      return { shift: fallback, isOff: true, source: "roster" };
    }
    const found = shifts.find((s) => s.id === roster.shiftId);
    if (found) return { shift: found, isOff: false, source: "roster" };
  }

  const defShift =
    (emp.defaultShiftId && shifts.find((s) => s.id === emp.defaultShiftId)) ||
    shifts.find((s) => s.id === "shf-panjang-12") ||
    shifts[0] ||
    DEFAULT_SHIFTS[0];
  return { shift: defShift, isOff: false, source: "default" };
}

/** Ambil daftar shift yang aktif pada suatu lokasi/perusahaan (fallback ke seluruh master shift bila belum diatur). */
export function getShiftsForLocation(
  allShifts: ShiftDefinition[] | undefined,
  loc?: LocationItem
): ShiftDefinition[] {
  const master = allShifts && allShifts.length > 0 ? allShifts : DEFAULT_SHIFTS;
  if (!loc || !Array.isArray(loc.shiftIds) || loc.shiftIds.length === 0) {
    return master;
  }
  const matched = master.filter((s) => loc.shiftIds!.includes(s.id));
  return matched.length > 0 ? matched : master;
}

/** Hitung upah harian berdasarkan WorkRule (Mode Proporsional Per Jam vs Gaji Blok + Toleransi + Lembur Disetujui + Denda Telat). */
export function calcDailyWageByRule(params: {
  rule: WorkRule;
  workedMinutes: number;
  lateMinutes?: number;
  earlyOutMinutes?: number;
  approvedOvertimeHours?: number;
}): {
  status: string;
  payableHours: number;
  blockFactor: number;
  blockLabel?: "Penuh" | "Setengah Hari" | "Kurang Jam";
  nominalPokok: number;
  nominalLembur: number;
  nominalDendaTelat: number;
  nominalUpah: number;
  potentialOvertimeHours: number;
} {
  const { rule, workedMinutes, lateMinutes = 0, earlyOutMinutes = 0, approvedOvertimeHours = 0 } = params;
  const stdMin = Math.max(1, rule.standardHours) * 60;
  const grace = Math.max(0, rule.graceMinutes || 0);
  const exactHours = Math.max(0, Math.round(workedMinutes / 60));
  const potentialOvertimeHours =
    rule.overtimeEnabled && workedMinutes > stdMin
      ? Math.floor((workedMinutes - stdMin) / 60)
      : 0;

  let status = String(exactHours);
  let payableHours = exactHours;
  let blockFactor = 0;
  let blockLabel: "Penuh" | "Setengah Hari" | "Kurang Jam" | undefined;
  let nominalPokok = 0;

  if (rule.wageMode === "block") {
    const fullMin = Math.max(1, rule.fullDayMinHours || rule.standardHours) * 60;
    const halfMin = Math.max(1, rule.halfDayMinHours || Math.floor(rule.standardHours / 2)) * 60;

    if (workedMinutes >= Math.max(halfMin, fullMin - grace)) {
      blockFactor = 1;
      blockLabel = "Penuh";
      status = "Penuh";
      payableHours = rule.standardHours;
      nominalPokok = Math.round(rule.dailyRate);
    } else if (workedMinutes >= halfMin) {
      blockFactor = 0.5;
      blockLabel = "Setengah Hari";
      status = "Setengah Hari";
      // Dipatok ke jam setengah hari (misal 12j blok: kerja 6–11j termasuk 7j terhitung 6 jam; 8j blok: 4–7j terhitung 4 jam)
      payableHours = rule.halfDayMinHours;
      nominalPokok = Math.round(rule.dailyRate * 0.5);
    } else {
      blockFactor = 0;
      blockLabel = "Kurang Jam";
      status = "Kurang Jam";
      payableHours = 0;
      nominalPokok = 0;
    }
  } else {
    // Mode proporsional per jam (lembur tidak dihitung otomatis; capped di jam standar sampai ada approval lembur)
    payableHours = Math.min(rule.standardHours, Math.max(0, exactHours));
    status = payableHours > 0 ? String(payableHours) : "Kurang Jam";
    blockFactor = payableHours >= rule.standardHours ? 1 : payableHours > 0 ? Number((payableHours / rule.standardHours).toFixed(2)) : 0;
    nominalPokok =
      payableHours > 0
        ? Math.round((rule.dailyRate / Math.max(1, rule.standardHours)) * payableHours)
        : 0;
  }

  const nominalLembur =
    rule.overtimeEnabled && approvedOvertimeHours > 0
      ? Math.round(approvedOvertimeHours * Math.max(0, rule.overtimeHourlyRate || 0))
      : 0;

  const { penalty: nominalDendaTelat } = calcLatePenalty(rule, lateMinutes, earlyOutMinutes);
  const nominalUpah = Math.max(0, nominalPokok + nominalLembur - nominalDendaTelat);

  return {
    status,
    payableHours,
    blockFactor,
    blockLabel,
    nominalPokok,
    nominalLembur,
    nominalDendaTelat,
    nominalUpah,
    potentialOvertimeHours,
  };
}

/** Hitung upah dari pilihan status manual/batch Korlap menggunakan WorkRule karyawan. */
export function calcManualStatusWage(rule: WorkRule, status: string, approvedOvertimeHours = 0): {
  durasiJam: number;
  blockFactor: number;
  nominalPokok: number;
  nominalLembur: number;
  nominalUpah: number;
} {
  const nonWorkStatuses = ["Masuk", "Libur", "Izin", "Sakit", "Cuti", "Alpa"];
  if (nonWorkStatuses.includes(status)) {
    return { durasiJam: 0, blockFactor: 0, nominalPokok: 0, nominalLembur: 0, nominalUpah: 0 };
  }

  const nominalLembur =
    rule.overtimeEnabled && approvedOvertimeHours > 0
      ? Math.round(approvedOvertimeHours * Math.max(0, rule.overtimeHourlyRate || 0))
      : 0;

  if (status === "Penuh") {
    const pokok = Math.round(rule.dailyRate);
    return {
      durasiJam: rule.standardHours,
      blockFactor: 1,
      nominalPokok: pokok,
      nominalLembur,
      nominalUpah: pokok + nominalLembur,
    };
  }

  if (status === "Setengah Hari") {
    const pokok = Math.round(rule.dailyRate * 0.5);
    return {
      durasiJam: rule.halfDayMinHours,
      blockFactor: 0.5,
      nominalPokok: pokok,
      nominalLembur,
      nominalUpah: pokok + nominalLembur,
    };
  }

  if (status === "Kurang Jam") {
    return {
      durasiJam: 0,
      blockFactor: 0,
      nominalPokok: 0,
      nominalLembur,
      nominalUpah: nominalLembur,
    };
  }

  const hours = Number.isInteger(Number(status)) ? Number(status) : 0;
  if (hours <= 0) {
    return { durasiJam: 0, blockFactor: 0, nominalPokok: 0, nominalLembur, nominalUpah: nominalLembur };
  }

  const res = calcDailyWageByRule({
    rule,
    workedMinutes: hours * 60,
    approvedOvertimeHours,
  });
  return {
    durasiJam: hours,
    blockFactor: res.blockFactor,
    nominalPokok: res.nominalPokok,
    nominalLembur: res.nominalLembur,
    nominalUpah: res.nominalUpah,
  };
}

/** Ringkasan singkat aturan denda keterlambatan untuk ditampilkan di UI (WorkRule maupun Perusahaan). */
export function formatLatePenaltySummary(
  rule: Partial<
    Pick<
      WorkRule,
      | "graceMinutes"
      | "latePenaltyMode"
      | "latePenaltyPerMinute"
      | "latePenaltyBlockMinutes"
      | "latePenaltyPerBlock"
    >
  >
): string {
  const mode = rule.latePenaltyMode ?? "none";
  if (mode === "none") return "Tanpa denda keterlambatan";
  const grace = Math.max(0, rule.graceMinutes ?? 0);
  const graceTxt = grace > 0 ? `Toleransi ${grace} mnt` : "Tanpa toleransi";
  if (mode === "per_minute") {
    const perMin = Math.max(0, rule.latePenaltyPerMinute ?? 0);
    return `${graceTxt} · Rp ${perMin.toLocaleString("id-ID")}/mnt`;
  }
  const blockMin = Math.max(1, rule.latePenaltyBlockMinutes ?? 30);
  const perBlock = Math.max(0, rule.latePenaltyPerBlock ?? 0);
  return `${graceTxt} · Rp ${perBlock.toLocaleString("id-ID")}/${blockMin} mnt`;
}
