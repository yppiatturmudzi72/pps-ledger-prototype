import type {
  AppDataState,
  FinanceAccount,
  FinanceCategory,
  FinanceCategoryGroup,
  FinanceLiability,
  FinanceSettings,
  FinanceTransaction,
  FixedAsset,
  InvoicePayment,
  RecurringExpense,
} from "./types";
import { addDaysIso, CURRENT_PERIOD, getPayrollSummary, TODAY_DATE } from "./seed";
import { isBpjsDeductionName } from "./payrollConfig";

export const FINANCE_CATEGORY_GROUP_LABELS: Record<FinanceCategoryGroup, string> = {
  income: "Pendapatan",
  cogs: "HPP / Biaya Langsung",
  opex: "Operasional Kantor",
  tax: "Pajak & BPJS",
  asset: "Aset & Persediaan",
  liability: "Hutang & Cicilan",
  equity: "Modal & Prive",
};

export const DEFAULT_FINANCE_CATEGORIES: FinanceCategory[] = [
  // Pendapatan
  { id: "cat-inc-jasa", kode: "4-101", nama: "Pendapatan Jasa / Invoice Mitra", group: "income", isSystem: true, active: true, description: "Pendapatan DPP dari Invoice UCC atau jasa outsourcing." },
  { id: "cat-inc-direct", kode: "4-102", nama: "Penjualan / Pendapatan Usaha", group: "income", isSystem: true, active: true, description: "Pendapatan langsung non-UCC (mode Direct / Hybrid)." },
  { id: "cat-inc-admin-koperasi", kode: "4-201", nama: "Pendapatan Admin Koperasi", group: "income", isSystem: true, active: true, description: "Biaya admin otomatis dari pencairan kasbon." },
  { id: "cat-inc-recovery", kode: "4-202", nama: "Pemulihan Biaya (Seragam / Admin Bank)", group: "income", isSystem: true, active: true, description: "Penggantian biaya seragam, APD, atau transfer bank dari potongan gaji." },
  { id: "cat-inc-bunga-koperasi", kode: "4-203", nama: "Pendapatan Bunga / Jasa Koperasi", group: "income", isSystem: true, active: true, description: "Pendapatan jasa/bunga otomatis dari pencairan kasbon karyawan." },
  { id: "cat-inc-other", kode: "4-209", nama: "Pendapatan Lain-lain / Bunga Bank", group: "income", active: true },

  // HPP / Biaya Langsung Proyek
  { id: "cat-cogs-gaji", kode: "5-101", nama: "Beban Gaji Karyawan Mitra / Lapangan", group: "cogs", isSystem: true, active: true, description: "Upah kotor dikurangi denda/alpa personel lapangan." },
  { id: "cat-cogs-ops", kode: "5-102", nama: "Biaya Operasional Lapangan / Site", group: "cogs", active: true, description: "BBM korlap, ATK site, konsumsi lembur lokasi mitra." },
  { id: "cat-cogs-apd", kode: "5-103", nama: "Pengadaan Seragam & APD", group: "cogs", active: true, description: "Seragam kerja, rompi, sepatu safety, ID card." },
  { id: "cat-cogs-rek", kode: "5-104", nama: "Rekrutmen & Pelatihan Site", group: "cogs", active: true },

  // Beban Operasional Kantor (OPEX)
  { id: "cat-opex-gaji", kode: "6-101", nama: "Beban Gaji Staff Internal", group: "opex", isSystem: true, active: true, description: "Gaji pokok, tunjangan & lembur staff kantor pusat." },
  { id: "cat-opex-sewa", kode: "6-102", nama: "Sewa Kantor & Gudang", group: "opex", active: true },
  { id: "cat-opex-util", kode: "6-103", nama: "Listrik, Air & Internet", group: "opex", active: true },
  { id: "cat-opex-atk", kode: "6-104", nama: "ATK & Perlengkapan Kantor", group: "opex", active: true },
  { id: "cat-opex-trans", kode: "6-105", nama: "Transport, BBM & Perjalanan Dinas", group: "opex", active: true },
  { id: "cat-opex-kons", kode: "6-106", nama: "Konsumsi & Rapat Kantor", group: "opex", active: true },
  { id: "cat-opex-it", kode: "6-107", nama: "Software, Hosting & Komunikasi", group: "opex", active: true },
  { id: "cat-opex-mkt", kode: "6-108", nama: "Marketing & Jamuan Klien", group: "opex", active: true },
  { id: "cat-opex-bank", kode: "6-201", nama: "Biaya Admin & Transfer Bank", group: "opex", isSystem: true, active: true },
  { id: "cat-opex-bunga", kode: "6-202", nama: "Beban Bunga Pinjaman / Leasing", group: "opex", isSystem: true, active: true },
  { id: "cat-opex-dep", kode: "6-203", nama: "Beban Penyusutan Aset", group: "opex", isSystem: true, active: true },
  { id: "cat-opex-other", kode: "6-209", nama: "Beban Operasional Lainnya", group: "opex", active: true },

  // Pajak & Titipan BPJS
  { id: "cat-tax-ppn", kode: "2-201", nama: "Setor / Penyelesaian PPN", group: "tax", isSystem: true, active: true },
  { id: "cat-tax-pph", kode: "2-202", nama: "Pajak Penghasilan (PPh 21 / Final)", group: "tax", isSystem: true, active: true },
  { id: "cat-tax-bpjs", kode: "2-203", nama: "Setoran Iuran BPJS (JHT/JP/Kes/BPU)", group: "tax", isSystem: true, active: true },

  // Aset & Persediaan
  { id: "cat-ast-fixed", kode: "1-201", nama: "Pembelian Aset Tetap", group: "asset", isSystem: true, active: true },
  { id: "cat-ast-transfer", kode: "1-199", nama: "Transfer Antar Kas / Bank", group: "asset", isSystem: true, active: true },

  // Hutang & Cicilan
  { id: "cat-lib-pay", kode: "2-101", nama: "Pembayaran Hutang / Cicilan Pokok", group: "liability", isSystem: true, active: true },
  { id: "cat-lib-gaji", kode: "2-102", nama: "Pembayaran Hutang Gaji", group: "liability", isSystem: true, active: true },

  // Modal & Prive
  { id: "cat-eq-modal", kode: "3-101", nama: "Setoran Modal Pemilik", group: "equity", isSystem: true, active: true },
  { id: "cat-eq-prive", kode: "3-102", nama: "Prive / Penarikan Pemilik", group: "equity", isSystem: true, active: true },
];

export function createDefaultFinanceAccounts(
  bankName = "Bank Mandiri (KCP Bandung Kopo)",
  bankAccount = "130-00-2481920-5",
  holder = "PT ADHI GUNA LESTARI PERKASA"
): FinanceAccount[] {
  const startOfMonth = `${CURRENT_PERIOD}-01`;
  return [
    {
      id: "acc-mandiri",
      kode: "BNK-MDR",
      nama: "Rekening Utama (Mandiri)",
      type: "bank",
      bankName,
      accountNumber: bankAccount,
      accountHolder: holder,
      openingBalance: 120000000,
      openingDate: startOfMonth,
      active: true,
      notes: "Rekening utama penerima Invoice Mitra & transfer payroll.",
    },
    {
      id: "acc-bca",
      kode: "BNK-BCA",
      nama: "Rekening Operasional (BCA)",
      type: "bank",
      bankName: "Bank Central Asia (BCA)",
      accountNumber: "282-041-8890",
      accountHolder: holder,
      openingBalance: 25000000,
      openingDate: startOfMonth,
      active: true,
      notes: "Rekening cadangan operasional kantor & koperasi kasbon.",
    },
    {
      id: "acc-kas",
      kode: "KAS-01",
      nama: "Kas Kecil (Petty Cash)",
      type: "cash",
      openingBalance: 5000000,
      openingDate: startOfMonth,
      active: true,
      notes: "Uang tunai operasional harian kantor pusat.",
    },
  ];
}

export const DEFAULT_FINANCE_SETTINGS: FinanceSettings = {
  autoApproveLimit: 500000,
  defaultInvoiceAccountId: "acc-mandiri",
  defaultPayrollAccountId: "acc-mandiri",
  defaultLoanAccountId: "acc-bca",
  defaultOperatingAccountId: "acc-kas",
};

export function createDefaultFixedAssets(): FixedAsset[] {
  const y = Number(CURRENT_PERIOD.slice(0, 4)) || 2026;
  return [
    {
      id: "ast-laptop-1",
      kode: "AST-001",
      nama: "Laptop Operasional Admin & Finance (2 Unit)",
      category: "Elektronik & IT",
      purchaseDate: `${y}-01-15`,
      purchaseCost: 18000000,
      residualValue: 1200000,
      usefulLifeMonths: 48,
      lokasiId: "loc-hq",
      recordPurchaseCashOut: false,
      active: true,
      notes: "Aset awal sebelum migrasi pembukuan (tidak memotong kas bulan berjalan).",
    },
    {
      id: "ast-motor-1",
      kode: "AST-002",
      nama: "Sepeda Motor Operasional Korlap",
      category: "Kendaraan",
      purchaseDate: `${y - 1}-07-01`,
      purchaseCost: 22000000,
      residualValue: 4000000,
      usefulLifeMonths: 60,
      lokasiId: "loc-1",
      recordPurchaseCashOut: false,
      active: true,
      notes: "Digunakan untuk inspeksi site & pengantaran dokumen mitra.",
    },
  ];
}

export function createDefaultRecurringExpenses(): RecurringExpense[] {
  return [
    {
      id: "rec-sewa",
      nama: "Sewa Kantor Pusat",
      categoryId: "cat-opex-sewa",
      accountId: "acc-mandiri",
      lokasiId: "loc-hq",
      nominal: 3500000,
      dueDay: 5,
      counterparty: "Pemilik Ruko Kopo",
      notes: "Tagihan sewa bulanan kantor pusat.",
      active: true,
    },
    {
      id: "rec-internet",
      nama: "Internet Fiber & Telepon Kantor",
      categoryId: "cat-opex-util",
      accountId: "acc-bca",
      lokasiId: "loc-hq",
      nominal: 450000,
      dueDay: 15,
      counterparty: "Biznet / Telkom",
      notes: "Langganan internet operasional bulanan.",
      active: true,
    },
    {
      id: "rec-software",
      nama: "Hosting & Layanan Cloud",
      categoryId: "cat-opex-it",
      accountId: "acc-bca",
      lokasiId: "loc-hq",
      nominal: 250000,
      dueDay: 20,
      counterparty: "Provider Cloud",
      active: true,
    },
  ];
}

export function createDefaultFinanceLiabilities(): FinanceLiability[] {
  const y = Number(CURRENT_PERIOD.slice(0, 4)) || 2026;
  return [
    {
      id: "lib-leasing-1",
      kode: "HTG-001",
      nama: "Cicilan Leasing Motor Operasional",
      creditor: "FIF / Adira Finance",
      kind: "Leasing Kendaraan",
      startDate: `${y - 1}-07-01`,
      dueDate: `${y + 1}-07-01`,
      principalTotal: 15000000,
      monthlyInstallment: 750000,
      lokasiId: "loc-1",
      payments: [
        {
          id: "lbp-init-1",
          tanggal: `${y - 1}-12-10`,
          periode: `${y - 1}-12`,
          accountId: "acc-mandiri",
          principalNominal: 6000000,
          interestNominal: 900000,
          notes: "Akumulasi angsuran sebelum periode berjalan.",
          createdBy: "Rina Marlina",
          createdAt: `${y}-01-01 09:00 WIB`,
        },
      ],
      notes: "Pemisahan pokok (kurangi hutang) & bunga (masuk biaya keuangan).",
      active: true,
    },
  ];
}

export function createSeedFinanceTransactions(): FinanceTransaction[] {
  const todayDay = Math.max(1, Number(TODAY_DATE.slice(8, 10)) || 16);
  const d = (day: number) => `${CURRENT_PERIOD}-${String(Math.min(todayDay, Math.max(1, day))).padStart(2, "0")}`;
  return [
    {
      id: "ftx-seed-1",
      kode: `OPX-${CURRENT_PERIOD.replace("-", "").slice(2)}-001`,
      tanggal: d(4),
      periode: CURRENT_PERIOD,
      kind: "out",
      status: "Dibayar",
      accountId: "acc-mandiri",
      categoryId: "cat-opex-sewa",
      lokasiId: "loc-hq",
      nominal: 3500000,
      description: "Pembayaran sewa kantor pusat bulan berjalan",
      counterparty: "Pemilik Ruko Kopo",
      sourceType: "recurring",
      sourceId: `rec-sewa:${CURRENT_PERIOD}`,
      createdBy: "Rina Marlina",
      createdAt: `${d(4)} 09:30 WIB`,
      approvedBy: "Yudi Pratama",
      approvedAt: `${d(4)} 10:00 WIB`,
      paidAt: `${d(4)} 10:15 WIB`,
    },
    {
      id: "ftx-seed-2",
      kode: `OPX-${CURRENT_PERIOD.replace("-", "").slice(2)}-002`,
      tanggal: d(6),
      periode: CURRENT_PERIOD,
      kind: "out",
      status: "Dibayar",
      accountId: "acc-kas",
      categoryId: "cat-opex-atk",
      lokasiId: "loc-hq",
      nominal: 325000,
      description: "Pembelian kertas A4, tinta printer, dan map arsip",
      counterparty: "Toko ATK Kopo",
      sourceType: "manual",
      createdBy: "Rina Marlina",
      createdAt: `${d(6)} 11:20 WIB`,
      approvedBy: "Rina Marlina",
      approvedAt: `${d(6)} 11:20 WIB`,
      paidAt: `${d(6)} 11:25 WIB`,
    },
    {
      id: "ftx-seed-3",
      kode: `OPX-${CURRENT_PERIOD.replace("-", "").slice(2)}-003`,
      tanggal: d(9),
      periode: CURRENT_PERIOD,
      kind: "out",
      status: "Dibayar",
      accountId: "acc-kas",
      categoryId: "cat-cogs-ops",
      lokasiId: "loc-1",
      nominal: 450000,
      description: "BBM & konsumsi koordinasi lembur DC JNT Katapang",
      counterparty: "Asep Supriatna",
      sourceType: "reimbursement",
      createdBy: "Asep Supriatna",
      createdAt: `${d(9)} 16:40 WIB`,
      approvedBy: "Rina Marlina",
      approvedAt: `${d(9)} 17:00 WIB`,
      paidAt: `${d(9)} 17:10 WIB`,
    },
    {
      id: "ftx-seed-4",
      kode: `OPX-${CURRENT_PERIOD.replace("-", "").slice(2)}-004`,
      tanggal: d(12),
      periode: CURRENT_PERIOD,
      kind: "out",
      status: "Dibayar",
      accountId: "acc-bca",
      categoryId: "cat-cogs-apd",
      lokasiId: "loc-5",
      nominal: 1200000,
      ppnNominal: 132000,
      description: "Pengadaan seragam & rompi safety tambahan Combiphar",
      counterparty: "CV Konveksi Mandiri",
      sourceType: "manual",
      createdBy: "Rina Marlina",
      createdAt: `${d(12)} 13:10 WIB`,
      approvedBy: "Yudi Pratama",
      approvedAt: `${d(12)} 14:00 WIB`,
      paidAt: `${d(12)} 14:30 WIB`,
    },
    {
      id: "ftx-seed-5",
      kode: `RMB-${CURRENT_PERIOD.replace("-", "").slice(2)}-001`,
      tanggal: TODAY_DATE,
      periode: CURRENT_PERIOD,
      kind: "out",
      status: "Menunggu Approval",
      accountId: "acc-kas",
      categoryId: "cat-opex-trans",
      lokasiId: "loc-1",
      nominal: 680000,
      description: "Servis berkala motor operasional & ganti ban",
      counterparty: "Asep Supriatna",
      sourceType: "reimbursement",
      createdBy: "Asep Supriatna",
      createdAt: `${TODAY_DATE} 09:15 WIB`,
    },
  ];
}

export function resolveFinanceAccounts(data: AppDataState): FinanceAccount[] {
  return data.financeAccounts && data.financeAccounts.length > 0
    ? data.financeAccounts
    : createDefaultFinanceAccounts(
        data.settings.invoiceBankName,
        data.settings.invoiceBankAccount,
        data.settings.invoiceBankHolder
      );
}

export function resolveFinanceCategories(data: AppDataState): FinanceCategory[] {
  return data.financeCategories && data.financeCategories.length > 0
    ? data.financeCategories
    : DEFAULT_FINANCE_CATEGORIES;
}

export function resolveFinanceSettings(data: AppDataState): FinanceSettings {
  return {
    ...DEFAULT_FINANCE_SETTINGS,
    ...(data.financeSettings || {}),
  };
}

export function isFinanceMonthLocked(data: AppDataState, periode: string): boolean {
  return Boolean((data.financePeriodLocks || []).some((l) => l.periode === periode && l.locked));
}

export function diffDaysBetween(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso.slice(0, 10)}T00:00:00`).getTime();
  const b = new Date(`${toIso.slice(0, 10)}T00:00:00`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86400000);
}

export function shiftMonth(ym: string, delta: number): string {
  const [yStr, mStr] = ym.split("-");
  const y = Number(yStr) || 2026;
  const m = Number(mStr) || 1;
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function monthDiffInclusive(fromYm: string, toYm: string): number {
  const [fy, fm] = fromYm.split("-").map(Number);
  const [ty, tm] = toYm.split("-").map(Number);
  if (!fy || !fm || !ty || !tm) return 0;
  return (ty - fy) * 12 + (tm - fm) + 1;
}

export function endOfMonthIso(ym: string): string {
  const [yStr, mStr] = ym.split("-");
  const y = Number(yStr) || 2026;
  const m = Number(mStr) || 1;
  const lastDay = new Date(y, m, 0).getDate();
  return `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
}

/** Hitung penyusutan garis lurus aset untuk satu bulan tertentu & akumulasi hingga bulan tersebut. */
export function computeAssetDepreciation(
  asset: FixedAsset,
  targetMonth: string
): {
  monthlyDep: number;
  accumulatedDep: number;
  bookValue: number;
  monthsElapsed: number;
  isFullyDepreciated: boolean;
} {
  if (!asset.active || asset.usefulLifeMonths <= 0 || asset.purchaseCost <= 0) {
    return {
      monthlyDep: 0,
      accumulatedDep: 0,
      bookValue: Math.max(0, asset.purchaseCost || 0),
      monthsElapsed: 0,
      isFullyDepreciated: false,
    };
  }
  const purchaseYm = asset.purchaseDate.slice(0, 7);
  if (targetMonth < purchaseYm) {
    return {
      monthlyDep: 0,
      accumulatedDep: 0,
      bookValue: Math.round(asset.purchaseCost),
      monthsElapsed: 0,
      isFullyDepreciated: false,
    };
  }
  const depreciableBase = Math.max(0, asset.purchaseCost - (asset.residualValue || 0));
  const rawMonthly = Math.round(depreciableBase / asset.usefulLifeMonths);
  const elapsedRaw = Math.max(0, monthDiffInclusive(purchaseYm, targetMonth));
  const monthsElapsed = Math.min(asset.usefulLifeMonths, elapsedRaw);
  const accumulatedDep = Math.min(depreciableBase, rawMonthly * monthsElapsed);
  const isFullyDepreciated = elapsedRaw > asset.usefulLifeMonths;
  const monthlyDep =
    elapsedRaw >= 1 && elapsedRaw <= asset.usefulLifeMonths
      ? Math.min(rawMonthly, depreciableBase - rawMonthly * (elapsedRaw - 1))
      : 0;
  const bookValue = Math.max(asset.residualValue || 0, asset.purchaseCost - accumulatedDep);
  return {
    monthlyDep: Math.max(0, Math.round(monthlyDep)),
    accumulatedDep: Math.max(0, Math.round(accumulatedDep)),
    bookValue: Math.max(0, Math.round(bookValue)),
    monthsElapsed,
    isFullyDepreciated,
  };
}

export function getLiabilityRemaining(lib: FinanceLiability): {
  paidPrincipal: number;
  paidInterest: number;
  remainingPrincipal: number;
} {
  const paidPrincipal = (lib.payments || []).reduce((s, p) => s + (p.principalNominal || 0), 0);
  const paidInterest = (lib.payments || []).reduce((s, p) => s + (p.interestNominal || 0), 0);
  return {
    paidPrincipal: Math.round(paidPrincipal),
    paidInterest: Math.round(paidInterest),
    remainingPrincipal: Math.max(0, Math.round((lib.principalTotal || 0) - paidPrincipal)),
  };
}

export interface ArInvoiceItem {
  uccRecordId: string;
  invoiceNumber: string;
  lokasiId: string;
  lokasiNama: string;
  periode: string;
  issuedDate: string;
  dueDate: string;
  topDays: number;
  dppTotal: number;
  ppnNominal: number;
  grandTotal: number;
  expectedPph23: number;
  expectedNetPayable: number;
  paidKasTotal: number;
  paidPph23Total: number;
  paidFeeAdjTotal: number;
  totalSettled: number;
  remaining: number;
  status: "Belum Lunas" | "Sebagian" | "Lunas";
  overdueDays: number;
  agingBucket: "Lunas" | "Belum Jatuh Tempo" | "1-30 Hari" | "31-60 Hari" | ">60 Hari";
  payments: InvoicePayment[];
}

export function computeArItems(
  data: AppDataState,
  asOfDate = TODAY_DATE,
  upToPeriod?: string
): ArInvoiceItem[] {
  const businessMode = data.settings.businessMode || "hybrid";
  if (businessMode === "direct") return [];
  const allPayments = data.invoicePayments || [];
  const locMap = new Map(data.locations.map((l) => [l.id, l]));

  return (data.uccRecords || [])
    .filter((rec) => Boolean(rec.invoiceNumber && rec.snapshot) && (!upToPeriod || rec.periode <= upToPeriod))
    .map((rec) => {
      const snap = rec.snapshot!;
      const loc = locMap.get(rec.lokasiId);
      const topDays = Math.max(0, Number(loc?.uccConfig?.topDays) || 30);
      const issuedDate = (rec.invoiceIssuedAt || `${rec.periode}-28`).slice(0, 10);
      const dueDate = addDaysIso(issuedDate, topDays);
      const payments = allPayments.filter(
        (p) => p.uccRecordId === rec.id && (!upToPeriod || p.periodeBayar <= upToPeriod)
      );
      const paidKasTotal = payments.reduce((s, p) => s + (p.nominalKas || 0), 0);
      const paidPph23Total = payments.reduce((s, p) => s + (p.pph23Nominal || 0), 0);
      const paidFeeAdjTotal = payments.reduce((s, p) => s + (p.bankFeeOrAdjustment || 0), 0);
      const totalSettled = paidKasTotal + paidPph23Total + paidFeeAdjTotal;
      const grandTotal = Math.round(snap.grandTotal || 0);
      const remaining = Math.max(0, grandTotal - totalSettled);
      const status: ArInvoiceItem["status"] =
        remaining <= 0 ? "Lunas" : totalSettled > 0 ? "Sebagian" : "Belum Lunas";
      const overdueDays = status === "Lunas" ? 0 : Math.max(0, diffDaysBetween(dueDate, asOfDate));
      const agingBucket: ArInvoiceItem["agingBucket"] =
        status === "Lunas"
          ? "Lunas"
          : overdueDays === 0
            ? "Belum Jatuh Tempo"
            : overdueDays <= 30
              ? "1-30 Hari"
              : overdueDays <= 60
                ? "31-60 Hari"
                : ">60 Hari";

      return {
        uccRecordId: rec.id,
        invoiceNumber: rec.invoiceNumber!,
        lokasiId: rec.lokasiId,
        lokasiNama: loc?.nama || snap.lokasiNama,
        periode: rec.periode,
        issuedDate,
        dueDate,
        topDays,
        dppTotal: Math.round(snap.dppTotal || 0),
        ppnNominal: Math.round(snap.ppnNominal || 0),
        grandTotal,
        expectedPph23: Math.round(snap.pph23Nominal || 0),
        expectedNetPayable: Math.round(snap.netPayableAfterPph23 || grandTotal),
        paidKasTotal: Math.round(paidKasTotal),
        paidPph23Total: Math.round(paidPph23Total),
        paidFeeAdjTotal: Math.round(paidFeeAdjTotal),
        totalSettled: Math.round(totalSettled),
        remaining: Math.round(remaining),
        status,
        overdueDays,
        agingBucket,
        payments,
      };
    })
    .sort((a, b) => b.issuedDate.localeCompare(a.issuedDate));
}

export interface PayrollFinanceBreakdown {
  periode: string;
  mitraSalaryExpense: number; // HPP: Gaji Kotor - Denda Telat - Alpa (Mitra/Lapangan)
  internalSalaryExpense: number; // OPEX: Gaji Kotor - Denda Telat - Alpa (Staff Internal)
  bpjsLiabilityTotal: number; // Total potongan BPJS (Struktur + Staff Policy + Manual BPU/BPJS)
  recoveryIncomeTotal: number; // Potongan Seragam, APD, Admin Bank, Claim
  kasbonOffsetTotal: number; // Potongan kasbon (pelunasan piutang karyawan)
  netPayableTotal: number; // Total gaji bersih yang harus ditransfer
  lockedPeriodCount: number;
  paidPeriodCount: number;
  unpaidLockedAmount: number;
  unpaidLockedPeriodIds: string[];
  bpjsSettled: boolean;
  byLocation: Map<string, { salaryExpense: number; netPayable: number; headcount: number }>;
}

export function computePayrollFinanceBreakdown(
  data: AppDataState,
  periode: string
): PayrollFinanceBreakdown {
  const activeEmps = data.employees.filter((e) => e.status !== "Resign");
  const periods = (data.payrollPeriods || []).filter((p) => p.periodeBulan === periode);
  // Prioritaskan periode reguler (semua lokasi) jika ada, supaya tidak terhitung ganda
  const regularPeriod = periods.find((p) => !p.lokasiId);
  const relevantPeriods = regularPeriod ? [regularPeriod] : periods;
  const lockedPeriods = relevantPeriods.filter((p) => p.status === "Terkunci");
  const paidPeriods = relevantPeriods.filter((p) => p.status === "Dibayar");

  let mitraSalaryExpense = 0;
  let internalSalaryExpense = 0;
  let bpjsLiabilityTotal = 0;
  let recoveryIncomeTotal = 0;
  let kasbonOffsetTotal = 0;
  let netPayableTotal = 0;
  const byLocation = new Map<string, { salaryExpense: number; netPayable: number; headcount: number }>();

  activeEmps.forEach((emp) => {
    const sum = getPayrollSummary(data, emp.id, periode, regularPeriod?.id);
    // Beban gaji akrual: gajiKotor sudah mengurangi potonganAlpa untuk monthly_fixed, kurangi dendaTelat.
    const salaryExpense = Math.max(0, Math.round(sum.gajiKotor - sum.dendaTelat));
    if (emp.isInternalStaff) {
      internalSalaryExpense += salaryExpense;
    } else {
      mitraSalaryExpense += salaryExpense;
    }

    // Pisah BPJS (kewajiban setor) vs recovery (Seragam/Admin Bank/Claim)
    sum.deductionLines.forEach((line) => {
      if (isBpjsDeductionName(line.nama) || isBpjsDeductionName(line.kode)) {
        bpjsLiabilityTotal += line.nominal;
      } else {
        recoveryIncomeTotal += line.nominal;
      }
    });
    sum.pots.forEach((pot) => {
      if (pot.isSystemKasbon) return;
      if (isBpjsDeductionName(pot.jenis)) {
        bpjsLiabilityTotal += pot.nominal;
      } else {
        recoveryIncomeTotal += pot.nominal;
      }
    });

    kasbonOffsetTotal += sum.potKasbon;
    netPayableTotal += sum.gajiBersih;

    const prev = byLocation.get(emp.lokasiId) || { salaryExpense: 0, netPayable: 0, headcount: 0 };
    byLocation.set(emp.lokasiId, {
      salaryExpense: prev.salaryExpense + salaryExpense,
      netPayable: prev.netPayable + sum.gajiBersih,
      headcount: prev.headcount + 1,
    });
  });

  // Cek masing-masing periode/batch terkunci secara terpisah agar multi-batch (misal susulan per lokasi) akurat
  const txs = data.financeTransactions || [];
  const isPeriodSettledByTx = (periodId: string) =>
    txs.some(
      (t) =>
        t.sourceType === "payroll_settlement" &&
        t.status === "Dibayar" &&
        (t.sourceId === periodId || (!t.sourceId && t.periode === periode))
    );

  const unpaidLockedPeriods = lockedPeriods.filter((p) => !isPeriodSettledByTx(p.id));
  let unpaidLockedAmount = 0;
  if (unpaidLockedPeriods.length > 0) {
    if (unpaidLockedPeriods.some((p) => !p.lokasiId)) {
      unpaidLockedAmount = netPayableTotal;
    } else {
      const lockedLocIds = new Set(unpaidLockedPeriods.map((p) => p.lokasiId).filter(Boolean));
      lockedLocIds.forEach((lid) => {
        unpaidLockedAmount += byLocation.get(lid!)?.netPayable || 0;
      });
    }
  }

  const bpjsSettled = txs.some(
    (t) =>
      t.sourceType === "bpjs_settlement" &&
      t.status === "Dibayar" &&
      t.periode === periode
  );

  return {
    periode,
    mitraSalaryExpense: Math.round(mitraSalaryExpense),
    internalSalaryExpense: Math.round(internalSalaryExpense),
    bpjsLiabilityTotal: Math.round(bpjsLiabilityTotal),
    recoveryIncomeTotal: Math.round(recoveryIncomeTotal),
    kasbonOffsetTotal: Math.round(kasbonOffsetTotal),
    netPayableTotal: Math.round(netPayableTotal),
    lockedPeriodCount: unpaidLockedPeriods.length,
    paidPeriodCount: paidPeriods.length,
    unpaidLockedAmount: Math.round(unpaidLockedAmount),
    unpaidLockedPeriodIds: unpaidLockedPeriods.map((p) => p.id),
    bpjsSettled,
    byLocation,
  };
}

export interface UnifiedLedgerRow {
  id: string;
  tanggal: string;
  periode: string;
  kode: string;
  direction: "in" | "out" | "transfer";
  accountId: string;
  toAccountId?: string;
  categoryLabel: string;
  categoryId?: string;
  lokasiId?: string;
  counterparty: string;
  description: string;
  nominal: number; // Uang kas riil yang bergerak di akun
  status: string;
  sourceLabel: string;
  isAutoSynced: boolean;
  rawTx?: FinanceTransaction;
}

/**
 * Menggabungkan seluruh mutasi kas riil (manual + auto-sync dari Invoice AR, Kasbon Koperasi,
 * dan Cicilan Hutang) dalam satu buku mutasi tunggal yang dijamin anti-dobel.
 */
export function buildUnifiedLedger(data: AppDataState): UnifiedLedgerRow[] {
  const cats = resolveFinanceCategories(data);
  const catMap = new Map(cats.map((c) => [c.id, c]));
  const empMap = new Map(data.employees.map((e) => [e.id, e]));
  const finSettings = resolveFinanceSettings(data);
  const rows: UnifiedLedgerRow[] = [];

  // 1. Transaksi manual / approval / settlement / transfer / modal / prive / aset
  (data.financeTransactions || []).forEach((tx) => {
    const cat = catMap.get(tx.categoryId);
    const cashNominal =
      Math.round(tx.nominal || 0) +
      Math.round(tx.ppnNominal || 0) -
      Math.round(tx.pphNominal || 0);
    rows.push({
      id: tx.id,
      tanggal: tx.tanggal,
      periode: tx.periode,
      kode: tx.kode,
      direction: tx.kind === "transfer" ? "transfer" : tx.kind === "in" || tx.kind === "equity_in" ? "in" : "out",
      accountId: tx.accountId,
      toAccountId: tx.toAccountId,
      categoryLabel: cat?.nama || "Lainnya",
      categoryId: tx.categoryId,
      lokasiId: tx.lokasiId,
      counterparty: tx.counterparty || "-",
      description: tx.description,
      nominal: Math.max(0, cashNominal),
      status: tx.status,
      sourceLabel:
        tx.sourceType === "manual"
          ? "Manual"
          : tx.sourceType === "reimbursement"
            ? "Reimbursement"
            : tx.sourceType === "recurring"
              ? "Rutin"
              : tx.sourceType === "transfer"
                ? "Transfer"
                : tx.sourceType === "equity"
                  ? "Modal/Prive"
                  : tx.sourceType === "payroll_settlement"
                    ? "Bayar Payroll"
                    : tx.sourceType === "bpjs_settlement"
                      ? "Setor BPJS"
                      : tx.sourceType === "tax_settlement"
                        ? "Setor Pajak"
                        : tx.sourceType === "asset_purchase"
                          ? "Beli Aset"
                          : tx.sourceType === "reconciliation"
                            ? "Rekonsiliasi"
                            : "Sistem",
      isAutoSynced:
        tx.sourceType === "payroll_settlement" ||
        tx.sourceType === "bpjs_settlement" ||
        tx.sourceType === "tax_settlement" ||
        tx.sourceType === "asset_purchase" ||
        tx.sourceType === "reconciliation",
      rawTx: tx,
    });
  });

  // 2. Auto-sync Pelunasan Invoice Mitra (AR Payments)
  (data.invoicePayments || []).forEach((p) => {
    const loc = data.locations.find((l) => l.id === p.lokasiId);
    rows.push({
      id: `auto-invpay-${p.id}`,
      tanggal: p.tanggalBayar,
      periode: p.periodeBayar,
      kode: p.invoiceNumber,
      direction: "in",
      accountId: p.accountId,
      categoryLabel: "Pelunasan Invoice Mitra (AR)",
      categoryId: "cat-inc-jasa",
      lokasiId: p.lokasiId,
      counterparty: loc?.nama || "-",
      description: `Terima bayar ${p.invoiceNumber}${p.pph23Nominal > 0 ? ` (PPh 23 dipotong Rp ${p.pph23Nominal.toLocaleString("id-ID")})` : ""}${p.notes ? ` — ${p.notes}` : ""}`,
      nominal: Math.round(p.nominalKas || 0),
      status: "Dibayar",
      sourceLabel: "Auto Invoice AR",
      isAutoSynced: true,
    });
  });

  // 3. Auto-sync Pencairan Kasbon Koperasi
  (data.loans || [])
    .filter((l) => l.status === "Dicairkan")
    .forEach((l) => {
      const emp = empMap.get(l.karyawanId);
      const tgl = (l.dicairkanAt || l.tanggal || TODAY_DATE).slice(0, 10);
      rows.push({
        id: `auto-loan-${l.id}`,
        tanggal: tgl,
        periode: tgl.slice(0, 7),
        kode: l.kode,
        direction: "out",
        accountId: finSettings.defaultLoanAccountId,
        categoryLabel: "Piutang Kasbon Karyawan",
        lokasiId: emp?.lokasiId,
        counterparty: emp?.nama || l.karyawanId,
        description: `Pencairan kasbon ${l.kode}${l.biayaAdmin > 0 ? ` (admin Rp ${l.biayaAdmin.toLocaleString("id-ID")})` : ""}`,
        nominal: Math.round(l.diterima || l.nominal || 0),
        status: "Dibayar",
        sourceLabel: "Auto Koperasi",
        isAutoSynced: true,
      });
    });

  // 4. Auto-sync Pembayaran Hutang / Cicilan (yang dicatat di modul Hutang, hanya yang dalam periode aktif / >= openingDate)
  const accounts = resolveFinanceAccounts(data);
  const earliestOpening = accounts.reduce(
    (min, a) => (a.openingDate && a.openingDate < min ? a.openingDate : min),
    `${CURRENT_PERIOD}-01`
  );
  (data.financeLiabilities || []).forEach((lib) => {
    (lib.payments || []).forEach((p) => {
      if (p.tanggal < earliestOpening) return; // Historis sebelum saldo awal tidak mengurangi kas saat ini
      rows.push({
        id: `auto-libpay-${p.id}`,
        tanggal: p.tanggal,
        periode: p.periode,
        kode: lib.kode,
        direction: "out",
        accountId: p.accountId,
        categoryLabel: "Pembayaran Hutang / Cicilan",
        categoryId: "cat-lib-pay",
        lokasiId: lib.lokasiId,
        counterparty: lib.creditor,
        description: `${lib.nama} — Pokok Rp ${p.principalNominal.toLocaleString("id-ID")}${p.interestNominal > 0 ? ` + Bunga Rp ${p.interestNominal.toLocaleString("id-ID")}` : ""}`,
        nominal: Math.round((p.principalNominal || 0) + (p.interestNominal || 0)),
        status: "Dibayar",
        sourceLabel: "Auto Hutang",
        isAutoSynced: true,
      });
    });
  });

  return rows.sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.id.localeCompare(a.id));
}

export interface AccountBalanceSummary {
  account: FinanceAccount;
  inflow: number;
  outflow: number;
  currentBalance: number;
}

export function computeAccountBalances(
  data: AppDataState,
  asOfDate?: string
): AccountBalanceSummary[] {
  const accounts = resolveFinanceAccounts(data);
  const ledger = buildUnifiedLedger(data).filter(
    (r) => r.status === "Dibayar" && (!asOfDate || r.tanggal <= asOfDate)
  );

  return accounts.map((acc) => {
    let inflow = 0;
    let outflow = 0;
    ledger.forEach((row) => {
      if (row.tanggal < acc.openingDate) return;
      if (row.direction === "transfer") {
        if (row.accountId === acc.id) outflow += row.nominal;
        if (row.toAccountId === acc.id) inflow += row.nominal;
      } else if (row.direction === "in" && row.accountId === acc.id) {
        inflow += row.nominal;
      } else if (row.direction === "out" && row.accountId === acc.id) {
        outflow += row.nominal;
      }
    });
    return {
      account: acc,
      inflow: Math.round(inflow),
      outflow: Math.round(outflow),
      currentBalance: Math.round((acc.openingBalance || 0) + inflow - outflow),
    };
  });
}

export interface FinancialStatements {
  periode: string;
  // Laba Rugi (Akrual)
  revenueUccDpp: number;
  revenueDirect: number;
  revenueLoanAdmin: number;
  revenueLoanInterest: number;
  revenueRecovery: number;
  revenueOther: number;
  totalRevenue: number;
  cogsMitraSalary: number;
  cogsSiteExpenses: number;
  totalCogs: number;
  grossProfit: number;
  grossMarginPct: number;
  opexInternalSalary: number;
  opexOffice: number;
  opexBankFee: number;
  opexInterest: number;
  opexDepreciation: number;
  totalOpex: number;
  netProfit: number;
  netMarginPct: number;
  // Arus Kas (Cash Flow Riil)
  cashInOperating: number;
  cashOutOperating: number;
  cashFlowOperating: number;
  cashFlowInvesting: number; // Pembelian aset
  cashFlowFinancing: number; // Modal masuk - prive - bayar pokok hutang
  netCashFlow: number;
  // Pajak & BPJS (Periode berjalan & posisi akumulasi)
  ppnOutput: number;
  ppnInput: number;
  ppnPaid: number;
  ppnNetPayable: number;
  pph23Prepaid: number;
  bpjsWithheld: number;
  bpjsPaid: number;
  bpjsOutstanding: number;
  otherTaxPaid: number;
  // Neraca Sederhana (Cut-off konsisten akhir bulan `periode`)
  balanceCashTotal: number;
  balanceArOutstanding: number;
  balanceKasbonReceivable: number;
  balancePph23Asset: number;
  balanceFixedAssetBookValue: number;
  totalAssets: number;
  balancePayrollPayable: number;
  balanceBpjsPayable: number;
  balancePpnPayable: number;
  balanceAccountsPayable: number; // Pengeluaran Disetujui yang belum dibayar
  balanceOtherLiabilities: number;
  totalLiabilities: number;
  balanceEquityPaidIn: number; // Saldo Awal + Setoran Modal s.d. akhir periode
  balanceEquityDrawings: number; // Prive / Penarikan s.d. akhir periode
  balanceRetainedEarnings: number; // Laba Ditahan & Berjalan s.d. akhir periode
  balanceEquityNet: number; // Total Ekuitas (PaidIn - Drawings + RetainedEarnings = Total Assets - Total Liabilities)
  // Breakdown Margin per Lokasi / Mitra
  siteMargins: {
    lokasiId: string;
    lokasiNama: string;
    unitType: string;
    revenueDpp: number;
    salaryExpense: number;
    directExpense: number;
    grossMargin: number;
    marginPct: number;
    headcount: number;
  }[];
  payrollBreakdown: PayrollFinanceBreakdown;
}

export function computeFinancialStatements(
  data: AppDataState,
  periode: string
): FinancialStatements {
  const businessMode = data.settings.businessMode || "hybrid";
  const cats = resolveFinanceCategories(data);
  const catMap = new Map(cats.map((c) => [c.id, c]));
  const payroll = computePayrollFinanceBreakdown(data, periode);
  const cutoffDate = endOfMonthIso(periode);

  // 1. Pendapatan Invoice UCC (Akrual dari DPP invoice terbit pada bulan periode)
  let revenueUccDpp = 0;
  let ppnOutput = 0;
  const arItemsAsOf = computeArItems(data, cutoffDate, periode);
  const siteRevenueMap = new Map<string, number>();

  if (businessMode !== "direct") {
    arItemsAsOf.forEach((ar) => {
      if (ar.periode === periode) {
        revenueUccDpp += ar.dppTotal;
        ppnOutput += ar.ppnNominal;
        siteRevenueMap.set(ar.lokasiId, (siteRevenueMap.get(ar.lokasiId) || 0) + ar.dppTotal);
      }
    });
  }

  // 2. Pendapatan Admin & Bunga Koperasi (dari kasbon dicairkan bulan periode)
  const disbursedMonthLoans = (data.loans || []).filter(
    (l) => l.status === "Dicairkan" && l.periode === periode
  );
  const revenueLoanAdmin = disbursedMonthLoans.reduce((s, l) => s + (l.biayaAdmin || 0), 0);
  const revenueLoanInterest = disbursedMonthLoans.reduce((s, l) => s + (l.bungaNominal || 0), 0);

  // 3. Pemulihan Biaya dari potongan gaji (Seragam/APD/Admin Bank)
  const revenueRecovery = payroll.recoveryIncomeTotal;

  // 4. Transaksi manual / approved / paid dalam periode
  let revenueDirect = 0;
  let revenueOther = 0;
  let cogsSiteExpenses = 0;
  let opexOffice = 0;
  let opexBankFee = 0;
  let opexInterest = 0;
  let ppnInput = 0;
  let ppnPaid = 0;
  let bpjsPaid = 0;
  let otherTaxPaid = 0;
  let cashInOperating = 0;
  let cashOutOperating = 0;
  let cashFlowInvesting = 0;
  let cashFlowFinancing = 0;
  const siteExpenseMap = new Map<string, number>();

  (data.financeTransactions || []).forEach((tx) => {
    if (tx.periode !== periode) return;
    const isPaid = tx.status === "Dibayar";
    const isApprovedUnpaid = tx.status === "Disetujui";
    if (!isPaid && !isApprovedUnpaid) return;

    const cat = catMap.get(tx.categoryId);
    const nom = Math.round(tx.nominal || 0);
    const ppn = Math.round(tx.ppnNominal || 0);

    if (tx.kind === "equity_in") {
      if (isPaid) cashFlowFinancing += nom;
      return;
    }
    if (tx.kind === "equity_out") {
      if (isPaid) cashFlowFinancing -= nom;
      return;
    }
    if (tx.kind === "transfer") return;

    if (tx.kind === "in") {
      if (!isPaid) return;
      if (tx.categoryId === "cat-inc-direct" || tx.categoryId === "cat-inc-jasa") {
        revenueDirect += nom;
      } else {
        revenueOther += nom;
      }
      ppnOutput += ppn;
      cashInOperating += nom + ppn;
      if (tx.lokasiId) {
        siteRevenueMap.set(tx.lokasiId, (siteRevenueMap.get(tx.lokasiId) || 0) + nom);
      }
      return;
    }

    // kind === "out"
    if (tx.sourceType === "asset_purchase" || tx.categoryId === "cat-ast-fixed") {
      if (isPaid) {
        cashFlowInvesting -= nom + ppn;
        ppnInput += ppn;
      }
      return;
    }
    if (tx.sourceType === "bpjs_settlement" || tx.categoryId === "cat-tax-bpjs") {
      if (isPaid) {
        bpjsPaid += nom;
        cashOutOperating += nom;
      }
      return;
    }
    if (tx.categoryId === "cat-tax-ppn") {
      if (isPaid) {
        ppnPaid += nom;
        cashOutOperating += nom;
      }
      return;
    }
    if (tx.sourceType === "tax_settlement" || cat?.group === "tax") {
      if (isPaid) {
        otherTaxPaid += nom;
        cashOutOperating += nom;
      }
      return;
    }
    if (tx.sourceType === "payroll_settlement" || tx.categoryId === "cat-lib-gaji") {
      if (isPaid) cashOutOperating += nom;
      return;
    }

    // Pengeluaran operasional / HPP: masuk akrual Laba Rugi saat Disetujui/Dibayar, masuk Arus Kas hanya saat Dibayar
    if (isPaid) {
      cashOutOperating += nom + ppn;
    }
    ppnInput += ppn;
    if (cat?.group === "cogs") {
      cogsSiteExpenses += nom;
      if (tx.lokasiId) {
        siteExpenseMap.set(tx.lokasiId, (siteExpenseMap.get(tx.lokasiId) || 0) + nom);
      }
    } else if (tx.categoryId === "cat-opex-bank") {
      opexBankFee += nom;
    } else if (tx.categoryId === "cat-opex-bunga") {
      opexInterest += nom;
    } else {
      opexOffice += nom;
    }
  });

  // 5. Pembayaran Invoice AR bulan ini (Kas Masuk + PPh 23 + Biaya Bank)
  let pph23Prepaid = 0;
  (data.invoicePayments || []).forEach((p) => {
    if (p.periodeBayar !== periode) return;
    cashInOperating += Math.round(p.nominalKas || 0);
    pph23Prepaid += Math.round(p.pph23Nominal || 0);
    opexBankFee += Math.round(p.bankFeeOrAdjustment || 0);
  });

  // 6. Pencairan kasbon bulan ini (Arus Kas Operasional keluar sebesar uang riil ditransfer)
  (data.loans || []).forEach((l) => {
    if (l.status !== "Dicairkan") return;
    const tglYm = (l.dicairkanAt || l.tanggal || "").slice(0, 7);
    if (tglYm === periode) {
      cashOutOperating += Math.round(l.diterima || l.nominal || 0);
    }
  });

  // 7. Pembayaran hutang & bunga cicilan dalam periode
  const accounts = resolveFinanceAccounts(data);
  const earliestOpening = accounts.reduce(
    (min, a) => (a.openingDate && a.openingDate < min ? a.openingDate : min),
    `${CURRENT_PERIOD}-01`
  );
  (data.financeLiabilities || []).forEach((lib) => {
    (lib.payments || []).forEach((p) => {
      if (p.periode !== periode) return;
      opexInterest += Math.round(p.interestNominal || 0);
      if (p.tanggal >= earliestOpening) {
        cashFlowFinancing -= Math.round(p.principalNominal || 0);
        cashOutOperating += Math.round(p.interestNominal || 0);
      }
    });
  });

  // 8. Penyusutan Aset Tetap (non-cash OPEX)
  const opexDepreciation = (data.fixedAssets || []).reduce(
    (s, a) => s + computeAssetDepreciation(a, periode).monthlyDep,
    0
  );

  // Hitung Laba Rugi
  const totalRevenue =
    revenueUccDpp +
    revenueDirect +
    revenueLoanAdmin +
    revenueLoanInterest +
    revenueRecovery +
    revenueOther;
  const cogsMitraSalary = payroll.mitraSalaryExpense;
  const totalCogs = cogsMitraSalary + cogsSiteExpenses;
  const grossProfit = totalRevenue - totalCogs;
  const grossMarginPct = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;

  const opexInternalSalary = payroll.internalSalaryExpense;
  const totalOpex =
    opexInternalSalary + opexOffice + opexBankFee + opexInterest + opexDepreciation;
  const netProfit = grossProfit - totalOpex;
  const netMarginPct = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

  // PPN & BPJS bulan berjalan
  const ppnNetPayable = Math.max(0, ppnOutput - ppnInput - ppnPaid);
  const bpjsWithheld = payroll.bpjsLiabilityTotal;
  const bpjsOutstanding = Math.max(0, bpjsWithheld - bpjsPaid);

  // =========================================================================
  // NERACA SEDERHANA (Cut-Off konsisten akhir bulan `periode`)
  // =========================================================================
  const balanceCashTotal = computeAccountBalances(data, cutoffDate).reduce(
    (s, a) => s + a.currentBalance,
    0
  );
  const balanceArOutstanding = arItemsAsOf.reduce((s, a) => s + a.remaining, 0);

  // Piutang Kasbon: HANYA POKOK (`l.nominal`) yang dicairkan s.d. akhir `periode`,
  // dikurangi pokok kasbon dari bulan yang payroll-nya sudah berstatus `Dibayar` s.d. `periode`.
  const paidRegularMonths = new Set(
    (data.payrollPeriods || [])
      .filter((p) => p.status === "Dibayar" && !p.lokasiId && p.periodeBulan <= periode)
      .map((p) => p.periodeBulan)
  );
  const balanceKasbonReceivable = (data.loans || [])
    .filter((l) => l.status === "Dicairkan" && l.periode <= periode)
    .reduce((s, l) => {
      if (paidRegularMonths.has(l.periode)) return s;
      return s + Math.round(l.nominal || 0);
    }, 0);

  const balancePph23Asset = (data.invoicePayments || [])
    .filter((p) => p.periodeBayar <= periode)
    .reduce((s, p) => s + Math.round(p.pph23Nominal || 0), 0);

  const balanceFixedAssetBookValue = (data.fixedAssets || []).reduce(
    (s, a) => s + computeAssetDepreciation(a, periode).bookValue,
    0
  );

  const totalAssets =
    balanceCashTotal +
    balanceArOutstanding +
    balanceKasbonReceivable +
    balancePph23Asset +
    balanceFixedAssetBookValue;

  // Kewajiban PPN Akumulasi s.d. `periode`
  let cumPpnOut = 0;
  let cumPpnIn = 0;
  let cumPpnPaid = 0;
  if (businessMode !== "direct") {
    arItemsAsOf.forEach((ar) => {
      cumPpnOut += ar.ppnNominal;
    });
  }
  (data.financeTransactions || []).forEach((tx) => {
    if (tx.periode > periode) return;
    if (tx.status !== "Dibayar" && tx.status !== "Disetujui") return;
    const ppn = Math.round(tx.ppnNominal || 0);
    if (tx.kind === "in" && tx.status === "Dibayar") cumPpnOut += ppn;
    if (tx.kind === "out") {
      if (tx.categoryId === "cat-tax-ppn" && tx.status === "Dibayar") {
        cumPpnPaid += Math.round(tx.nominal || 0);
      } else if (tx.status === "Dibayar" || tx.status === "Disetujui") {
        cumPpnIn += ppn;
      }
    }
  });
  const balancePpnPayable = Math.max(0, cumPpnOut - cumPpnIn - cumPpnPaid);

  // Hutang Usaha (transaksi `out` berstatus `Disetujui` yang belum dibayar s.d. `periode`)
  const balanceAccountsPayable = (data.financeTransactions || [])
    .filter((t) => t.kind === "out" && t.status === "Disetujui" && t.periode <= periode)
    .reduce((s, t) => s + Math.round((t.nominal || 0) + (t.ppnNominal || 0)), 0);

  const balancePayrollPayable = payroll.unpaidLockedAmount;
  const balanceBpjsPayable = bpjsOutstanding;
  const balanceOtherLiabilities = (data.financeLiabilities || [])
    .filter((l) => l.active && l.startDate.slice(0, 7) <= periode)
    .reduce((s, l) => {
      const paidPrincipalAsOf = (l.payments || [])
        .filter((p) => p.periode <= periode)
        .reduce((acc, p) => acc + (p.principalNominal || 0), 0);
      return s + Math.max(0, Math.round((l.principalTotal || 0) - paidPrincipalAsOf));
    }, 0);

  const totalLiabilities =
    balancePayrollPayable +
    balanceBpjsPayable +
    balancePpnPayable +
    balanceAccountsPayable +
    balanceOtherLiabilities;

  // Rincian Ekuitas (Modal & Saldo Awal − Prive + Laba Ditahan & Berjalan)
  const openingEquityBase = accounts
    .filter((a) => a.openingDate.slice(0, 7) <= periode)
    .reduce((s, a) => s + Math.round(a.openingBalance || 0), 0);
  const equityInCum = (data.financeTransactions || [])
    .filter((t) => t.kind === "equity_in" && t.status === "Dibayar" && t.periode <= periode)
    .reduce((s, t) => s + Math.round(t.nominal || 0), 0);
  const balanceEquityDrawings = (data.financeTransactions || [])
    .filter((t) => t.kind === "equity_out" && t.status === "Dibayar" && t.periode <= periode)
    .reduce((s, t) => s + Math.round(t.nominal || 0), 0);
  const balanceEquityPaidIn = openingEquityBase + equityInCum;
  const balanceEquityNet = totalAssets - totalLiabilities;
  const balanceRetainedEarnings = balanceEquityNet - balanceEquityPaidIn + balanceEquityDrawings;

  // Margin per Lokasi / Mitra
  const siteMargins = data.locations
    .filter((loc) => loc.active && (businessMode === "outsourcing" || (loc.unitType || "mitra") === "mitra"))
    .map((loc) => {
      const rev = siteRevenueMap.get(loc.id) || 0;
      const payInfo = payroll.byLocation.get(loc.id) || { salaryExpense: 0, netPayable: 0, headcount: 0 };
      const dirExp = siteExpenseMap.get(loc.id) || 0;
      const grossMargin = rev - payInfo.salaryExpense - dirExp;
      const marginPct = rev > 0 ? (grossMargin / rev) * 100 : 0;
      return {
        lokasiId: loc.id,
        lokasiNama: loc.nama,
        unitType: loc.unitType || "mitra",
        revenueDpp: Math.round(rev),
        salaryExpense: Math.round(payInfo.salaryExpense),
        directExpense: Math.round(dirExp),
        grossMargin: Math.round(grossMargin),
        marginPct,
        headcount: payInfo.headcount,
      };
    })
    .filter((s) => s.revenueDpp > 0 || s.salaryExpense > 0 || s.directExpense > 0);

  return {
    periode,
    revenueUccDpp: Math.round(revenueUccDpp),
    revenueDirect: Math.round(revenueDirect),
    revenueLoanAdmin: Math.round(revenueLoanAdmin),
    revenueLoanInterest: Math.round(revenueLoanInterest),
    revenueRecovery: Math.round(revenueRecovery),
    revenueOther: Math.round(revenueOther),
    totalRevenue: Math.round(totalRevenue),
    cogsMitraSalary: Math.round(cogsMitraSalary),
    cogsSiteExpenses: Math.round(cogsSiteExpenses),
    totalCogs: Math.round(totalCogs),
    grossProfit: Math.round(grossProfit),
    grossMarginPct,
    opexInternalSalary: Math.round(opexInternalSalary),
    opexOffice: Math.round(opexOffice),
    opexBankFee: Math.round(opexBankFee),
    opexInterest: Math.round(opexInterest),
    opexDepreciation: Math.round(opexDepreciation),
    totalOpex: Math.round(totalOpex),
    netProfit: Math.round(netProfit),
    netMarginPct,
    cashInOperating: Math.round(cashInOperating),
    cashOutOperating: Math.round(cashOutOperating),
    cashFlowOperating: Math.round(cashInOperating - cashOutOperating),
    cashFlowInvesting: Math.round(cashFlowInvesting),
    cashFlowFinancing: Math.round(cashFlowFinancing),
    netCashFlow: Math.round(cashInOperating - cashOutOperating + cashFlowInvesting + cashFlowFinancing),
    ppnOutput: Math.round(ppnOutput),
    ppnInput: Math.round(ppnInput),
    ppnPaid: Math.round(ppnPaid),
    ppnNetPayable: Math.round(ppnNetPayable),
    pph23Prepaid: Math.round(pph23Prepaid),
    bpjsWithheld: Math.round(bpjsWithheld),
    bpjsPaid: Math.round(bpjsPaid),
    bpjsOutstanding: Math.round(bpjsOutstanding),
    otherTaxPaid: Math.round(otherTaxPaid),
    balanceCashTotal: Math.round(balanceCashTotal),
    balanceArOutstanding: Math.round(balanceArOutstanding),
    balanceKasbonReceivable: Math.round(balanceKasbonReceivable),
    balancePph23Asset: Math.round(balancePph23Asset),
    balanceFixedAssetBookValue: Math.round(balanceFixedAssetBookValue),
    totalAssets: Math.round(totalAssets),
    balancePayrollPayable: Math.round(balancePayrollPayable),
    balanceBpjsPayable: Math.round(balanceBpjsPayable),
    balancePpnPayable: Math.round(balancePpnPayable),
    balanceAccountsPayable: Math.round(balanceAccountsPayable),
    balanceOtherLiabilities: Math.round(balanceOtherLiabilities),
    totalLiabilities: Math.round(totalLiabilities),
    balanceEquityPaidIn: Math.round(balanceEquityPaidIn),
    balanceEquityDrawings: Math.round(balanceEquityDrawings),
    balanceRetainedEarnings: Math.round(balanceRetainedEarnings),
    balanceEquityNet: Math.round(balanceEquityNet),
    siteMargins,
    payrollBreakdown: payroll,
  };
}

export function computeMonthlyTrend(
  data: AppDataState,
  endMonth = CURRENT_PERIOD,
  count = 6
): { periode: string; revenue: number; expenses: number; netProfit: number }[] {
  const out: { periode: string; revenue: number; expenses: number; netProfit: number }[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const ym = shiftMonth(endMonth, -i);
    const st = computeFinancialStatements(data, ym);
    out.push({
      periode: ym,
      revenue: st.totalRevenue,
      expenses: st.totalCogs + st.totalOpex,
      netProfit: st.netProfit,
    });
  }
  return out;
}
