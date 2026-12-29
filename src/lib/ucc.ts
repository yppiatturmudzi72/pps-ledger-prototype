import type {
  AppDataState,
  LocationItem,
  ManagementFeeMode,
  PpnMode,
  UccCalculationResult,
  UccComponentCalcType,
  UccComponentSummary,
  UccConfig,
  UccEmployeeLine,
} from "./types";
import { resolveEmployeeWorkRule } from "./workRules";

export const UCC_CALC_TYPE_LABELS: Record<UccComponentCalcType, string> = {
  per_day: "Per Hari Efektif",
  per_hour: "Per Jam Kerja",
  per_ot_hour: "Per Jam Lembur",
  flat_per_head: "Tetap / Personel / Bulan",
  percent_of_base: "% dari Upah Dasar Billing",
};

export const MANAGEMENT_FEE_LABELS: Record<ManagementFeeMode, string> = {
  none: "Tanpa Management Fee",
  percent: "Persentase (%) dari Subtotal",
  flat_per_head: "Nominal Tetap per Personel",
};

export const PPN_MODE_LABELS: Record<PpnMode, string> = {
  none: "Tanpa PPN",
  fee_only: "PPN atas Management Fee saja",
  total: "PPN atas Total Tagihan (DPP)",
};

export function createPresetUccConfig(
  loc: Pick<LocationItem, "nama" | "kode" | "rate12h">,
  preset: "simple_mandays" | "full_unit_cost"
): UccConfig {
  const baseWorkerRate = Math.max(50000, Number(loc.rate12h) || 100000);
  // Margin billing default realistis di atas tarif upah karyawan (lapis 2)
  const billingDailyRate = Math.round((baseWorkerRate * 1.25) / 1000) * 1000;

  if (preset === "simple_mandays") {
    return {
      documentTitle: "BERITA ACARA KEHADIRAN & UCC (MAN-DAYS)",
      invoiceTitle: "PROFORMA INVOICE PENAGIHAN JASA TENAGA KERJA",
      cutoffLabel: "Tanggal 1 – Akhir Bulan",
      showPricingToMitra: true,
      showPhotoGpsToMitra: true,
      billingDailyRate,
      billingOvertimeRate: 22000,
      components: [
        {
          id: "cmp-transport",
          nama: "Tunjangan Transport & Makan",
          calcType: "per_day",
          value: 15000,
          active: true,
          catatan: "Dibayarkan sesuai hari hadir efektif",
        },
      ],
      managementFeeMode: "percent",
      managementFeeValue: 8,
      ppnMode: "fee_only",
      ppnPercent: 11,
      pph23Enabled: true,
      pph23Percent: 2,
      signers: {
        vendorTitle: "Koordinator Operasional Vendor",
        vendorName: "Admin Perusahaan",
        mitraTitle: `PIC Operasional ${loc.nama}`,
        mitraName: `PIC ${loc.nama}`,
      },
    };
  }

  return {
    documentTitle: "UNIT COST CALCULATION (UCC) & BERITA ACARA KEHADIRAN",
    invoiceTitle: "PROFORMA INVOICE JASA ALIH DAYA (OUTSOURCING)",
    cutoffLabel: "Tanggal 1 – Akhir Bulan",
    showPricingToMitra: true,
    showPhotoGpsToMitra: true,
    billingDailyRate,
    billingOvertimeRate: 25000,
    components: [
      {
        id: "cmp-bpjs-tk",
        nama: "Provisi BPJS Ketenagakerjaan (JKK, JKM, JHT, JP)",
        calcType: "percent_of_base",
        value: 6.24,
        active: true,
        catatan: "Sesuai ketentuan BPJS Ketenagakerjaan",
      },
      {
        id: "cmp-bpjs-kes",
        nama: "Provisi BPJS Kesehatan (4%)",
        calcType: "percent_of_base",
        value: 4,
        active: true,
        catatan: "Tanggungan pemberi kerja",
      },
      {
        id: "cmp-thr",
        nama: "Provisi THR (1/12)",
        calcType: "percent_of_base",
        value: 8.33,
        active: true,
        catatan: "Cadangan Tunjangan Hari Raya bulanan",
      },
      {
        id: "cmp-apd",
        nama: "Seragam & Perlengkapan APD",
        calcType: "flat_per_head",
        value: 45000,
        active: true,
        catatan: "Amortisasi seragam & sepatu safety per bulan",
      },
    ],
    managementFeeMode: "percent",
    managementFeeValue: 10,
    ppnMode: "fee_only",
    ppnPercent: 11,
    pph23Enabled: true,
    pph23Percent: 2,
    signers: {
      vendorTitle: "Project Manager / Operasional",
      vendorName: "Admin Perusahaan",
      mitraTitle: `HR / User Representative ${loc.nama}`,
      mitraName: `PIC ${loc.nama}`,
    },
    contractNumber: "",
    mitraNpwp: "",
    topDays: 14,
    slaTargetHeadcount: 0,
    slaMinAttendancePercent: 0,
    customSlaClauses: [],
  };
}

export function resolveLocationUccConfig(loc: LocationItem): UccConfig {
  if (loc.uccConfig) {
    return {
      ...createPresetUccConfig(loc, "simple_mandays"),
      ...loc.uccConfig,
      components: Array.isArray(loc.uccConfig.components) ? loc.uccConfig.components : [],
      customSlaClauses: Array.isArray(loc.uccConfig.customSlaClauses)
        ? loc.uccConfig.customSlaClauses
        : [],
      signers: {
        vendorTitle: loc.uccConfig.signers?.vendorTitle || "Operasional Vendor",
        vendorName: loc.uccConfig.signers?.vendorName || "Admin Perusahaan",
        mitraTitle: loc.uccConfig.signers?.mitraTitle || `PIC ${loc.nama}`,
        mitraName: loc.uccConfig.signers?.mitraName || `PIC ${loc.nama}`,
      },
    };
  }
  return createPresetUccConfig(loc, "simple_mandays");
}

function evalComponentNominal(
  calcType: UccComponentCalcType,
  value: number,
  metrics: {
    effectiveDays: number;
    workHours: number;
    otHours: number;
    headcount: number;
    baseBilling: number;
  }
): number {
  const v = Math.max(0, Number(value) || 0);
  if (v === 0) return 0;
  switch (calcType) {
    case "per_day":
      return Math.round(metrics.effectiveDays * v);
    case "per_hour":
      return Math.round(metrics.workHours * v);
    case "per_ot_hour":
      return Math.round(metrics.otHours * v);
    case "flat_per_head":
      return Math.round(metrics.headcount * v);
    case "percent_of_base":
      return Math.round(metrics.baseBilling * (v / 100));
    default:
      return 0;
  }
}

export function calculateLocationUcc(
  data: AppDataState,
  loc: LocationItem,
  periode: string
): UccCalculationResult {
  const cfg = resolveLocationUccConfig(loc);
  const activeComponents = cfg.components.filter((c) => c.active);

  // Personel yang masuk perhitungan UCC: karyawan aktif/cuti di lokasi ini atau yang memiliki absensi pada periode ini
  const periodAttLoc = data.attendance.filter(
    (a) => a.lokasiId === loc.id && a.tanggal.startsWith(periode)
  );
  const attEmpIds = new Set(periodAttLoc.map((a) => a.karyawanId));
  const locEmps = data.employees.filter(
    (e) =>
      !e.isInternalStaff &&
      ((e.lokasiId === loc.id && e.status !== "Resign" && e.status !== "Nonaktif") ||
        attEmpIds.has(e.id))
  );

  const lines: UccEmployeeLine[] = locEmps.map((emp) => {
    const empAtt = periodAttLoc.filter((a) => a.karyawanId === emp.id);
    const rule = resolveEmployeeWorkRule(data.workRules, data.locations, emp);

    let hariHadir = 0;
    let hariPenuh = 0;
    let hariSetengah = 0;
    let hariKurangJam = 0;
    let hariEfektif = 0;
    let hariTidakHadir = 0;
    let totalJamKerja = 0;
    let totalJamLembur = 0;
    let totalMenitTelat = 0;

    empAtt.forEach((a) => {
      const otHrs = a.overtimeApproved ? a.overtimeHours || 0 : 0;
      totalJamLembur += otHrs;
      totalMenitTelat += (a.lateMinutes || 0) + (a.earlyOutMinutes || 0);

      if (a.status === "Kurang Jam") {
        hariKurangJam++;
        totalJamKerja += a.durasiJam;
      } else if (a.durasiJam > 0) {
        hariHadir++;
        totalJamKerja += a.durasiJam;
        if (a.status === "Setengah Hari" || a.blockFactor === 0.5) {
          hariSetengah++;
          hariEfektif += 0.5;
        } else if (a.wageMode === "hourly" && rule.standardHours > 0) {
          const frac = Math.min(1, a.durasiJam / rule.standardHours);
          if (frac >= 0.99) hariPenuh++;
          else hariSetengah++;
          hariEfektif += frac;
        } else {
          hariPenuh++;
          hariEfektif += 1;
        }
      } else if (a.status !== "Libur" && a.status !== "Masuk") {
        hariTidakHadir++;
      }
    });

    const hariEfektifRounded = Math.round(hariEfektif * 100) / 100;
    const baseBilling = Math.round(hariEfektifRounded * (cfg.billingDailyRate || 0));
    const otBilling = Math.round(totalJamLembur * (cfg.billingOvertimeRate || 0));
    const isCountedHead = hariHadir > 0 || emp.status === "Aktif" ? 1 : 0;

    const componentBreakdown = activeComponents.map((cmp) => ({
      id: cmp.id,
      nama: cmp.nama,
      nominal: evalComponentNominal(cmp.calcType, cmp.value, {
        effectiveDays: hariEfektifRounded,
        workHours: totalJamKerja,
        otHours: totalJamLembur,
        headcount: isCountedHead,
        baseBilling,
      }),
    }));

    const customComponentsTotal = componentBreakdown.reduce((s, c) => s + c.nominal, 0);
    const totalPersonelBilling = baseBilling + otBilling + customComponentsTotal;

    return {
      karyawanId: emp.id,
      nik: emp.nik,
      nama: emp.nama,
      statusKaryawan: emp.status,
      hariHadir,
      hariPenuh,
      hariSetengah,
      hariKurangJam,
      hariEfektif: hariEfektifRounded,
      hariTidakHadir,
      totalJamKerja: Math.round(totalJamKerja * 10) / 10,
      totalJamLembur: Math.round(totalJamLembur * 10) / 10,
      totalMenitTelat,
      baseBilling,
      otBilling,
      customComponentsTotal,
      componentBreakdown,
      totalPersonelBilling,
    };
  });

  const headcount = lines.length;
  const totalHariHadir = lines.reduce((s, l) => s + l.hariHadir, 0);
  const totalHariPenuh = lines.reduce((s, l) => s + l.hariPenuh, 0);
  const totalHariSetengah = lines.reduce((s, l) => s + l.hariSetengah, 0);
  const totalHariEfektif = Math.round(lines.reduce((s, l) => s + l.hariEfektif, 0) * 100) / 100;
  const totalJamKerja = Math.round(lines.reduce((s, l) => s + l.totalJamKerja, 0) * 10) / 10;
  const totalJamLembur = Math.round(lines.reduce((s, l) => s + l.totalJamLembur, 0) * 10) / 10;
  const baseBillingTotal = lines.reduce((s, l) => s + l.baseBilling, 0);
  const otBillingTotal = lines.reduce((s, l) => s + l.otBilling, 0);

  const componentSummaries: UccComponentSummary[] = activeComponents.map((cmp) => ({
    id: cmp.id,
    nama: cmp.nama,
    calcType: cmp.calcType,
    value: cmp.value,
    catatan: cmp.catatan,
    nominal: lines.reduce(
      (s, line) => s + (line.componentBreakdown.find((b) => b.id === cmp.id)?.nominal || 0),
      0
    ),
  }));

  const customComponentsTotal = componentSummaries.reduce((s, c) => s + c.nominal, 0);
  const subtotalDirectCost = baseBillingTotal + otBillingTotal + customComponentsTotal;

  let managementFeeNominal = 0;
  if (cfg.managementFeeMode === "percent") {
    managementFeeNominal = Math.round(subtotalDirectCost * ((cfg.managementFeeValue || 0) / 100));
  } else if (cfg.managementFeeMode === "flat_per_head") {
    managementFeeNominal = Math.round(headcount * (cfg.managementFeeValue || 0));
  }

  const dppTotal = subtotalDirectCost + managementFeeNominal;
  const ppnBase =
    cfg.ppnMode === "fee_only" ? managementFeeNominal : cfg.ppnMode === "total" ? dppTotal : 0;
  const ppnNominal = Math.round(ppnBase * ((cfg.ppnPercent || 0) / 100));
  const grandTotal = dppTotal + ppnNominal;
  const pph23Nominal = cfg.pph23Enabled
    ? Math.round(managementFeeNominal * ((cfg.pph23Percent || 0) / 100))
    : 0;
  const netPayableAfterPph23 = Math.max(0, grandTotal - pph23Nominal);

  return {
    lokasiId: loc.id,
    lokasiNama: loc.nama,
    lokasiKode: loc.kode,
    periode,
    headcount,
    totalHariHadir,
    totalHariPenuh,
    totalHariSetengah,
    totalHariEfektif,
    totalJamKerja,
    totalJamLembur,
    baseBillingTotal,
    otBillingTotal,
    componentSummaries,
    customComponentsTotal,
    subtotalDirectCost,
    managementFeeMode: cfg.managementFeeMode,
    managementFeeValue: cfg.managementFeeValue,
    managementFeeNominal,
    dppTotal,
    ppnMode: cfg.ppnMode,
    ppnPercent: cfg.ppnPercent,
    ppnBase,
    ppnNominal,
    grandTotal,
    pph23Enabled: cfg.pph23Enabled,
    pph23Percent: cfg.pph23Percent,
    pph23Nominal,
    netPayableAfterPph23,
    lines,
  };
}

export function simulateUccConfigSample(
  cfg: UccConfig,
  sampleDays = 22,
  sampleHoursPerDay = 8,
  sampleOtHours = 4
) {
  const workHours = sampleDays * sampleHoursPerDay;
  const baseBilling = Math.round(sampleDays * (cfg.billingDailyRate || 0));
  const otBilling = Math.round(sampleOtHours * (cfg.billingOvertimeRate || 0));
  const components = cfg.components
    .filter((c) => c.active)
    .map((c) => ({
      id: c.id,
      nama: c.nama,
      nominal: evalComponentNominal(c.calcType, c.value, {
        effectiveDays: sampleDays,
        workHours,
        otHours: sampleOtHours,
        headcount: 1,
        baseBilling,
      }),
    }));
  const customTotal = components.reduce((s, c) => s + c.nominal, 0);
  const subtotal = baseBilling + otBilling + customTotal;
  const managementFee =
    cfg.managementFeeMode === "percent"
      ? Math.round(subtotal * ((cfg.managementFeeValue || 0) / 100))
      : cfg.managementFeeMode === "flat_per_head"
        ? Math.round(cfg.managementFeeValue || 0)
        : 0;
  const dpp = subtotal + managementFee;
  const ppnBase = cfg.ppnMode === "fee_only" ? managementFee : cfg.ppnMode === "total" ? dpp : 0;
  const ppn = Math.round(ppnBase * ((cfg.ppnPercent || 0) / 100));
  const grandTotal = dpp + ppn;
  const pph23 = cfg.pph23Enabled ? Math.round(managementFee * ((cfg.pph23Percent || 0) / 100)) : 0;
  return {
    baseBilling,
    otBilling,
    components,
    subtotal,
    managementFee,
    dpp,
    ppn,
    grandTotal,
    pph23,
    netPayable: Math.max(0, grandTotal - pph23),
  };
}

export function maskNikForMitra(nik: string): string {
  if (!nik || nik.length < 8) return nik || "-";
  return `${nik.slice(0, 4)}••••••••${nik.slice(-4)}`;
}

export function makeDefaultUccNumber(locKode: string, periode: string): string {
  const [y, m] = (periode || "2026-12").split("-");
  return `UCC/${y}/${m}/${(locKode || "MTR").toUpperCase()}`;
}

export function makeDefaultInvoiceNumber(locKode: string, periode: string): string {
  const [y, m] = (periode || "2026-12").split("-");
  return `INV/${y}/${m}/${(locKode || "MTR").toUpperCase()}`;
}

export function makeDefaultHandoverNumber(locKode: string, periode: string): string {
  const [y, m] = (periode || "2026-12").split("-");
  return `TTI/${y}/${m}/${(locKode || "MTR").toUpperCase()}`;
}
