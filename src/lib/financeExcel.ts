import type { AppDataState } from "./types";
import { fmtDateId, fmtMonthId, TODAY_DATE } from "./seed";
import {
  DEFAULT_HEADER_COLOR,
  loadExcelJS,
  sanitizeSheetName,
  thinBorder,
  toSafeText,
  triggerExcelDownload,
} from "./excel";
import {
  buildUnifiedLedger,
  computeAccountBalances,
  computeArItems,
  computeAssetDepreciation,
  computeFinancialStatements,
  resolveFinanceAccounts,
  shiftMonth,
} from "./finance";

const BRAND_ARGB = `FF${DEFAULT_HEADER_COLOR}`;
const HEADER_BORDER = thinBorder("0A213D");
const CELL_BORDER = thinBorder("E2E8F0");
const TOTAL_BORDER = {
  top: { style: "medium" as const, color: { argb: BRAND_ARGB } },
  bottom: { style: "double" as const, color: { argb: BRAND_ARGB } },
  left: { style: "thin" as const, color: { argb: "FFCBD5E1" } },
  right: { style: "thin" as const, color: { argb: "FFCBD5E1" } },
};
const FMT_CURRENCY = '#,##0;-#,##0;"-"';
const FMT_INT = "#,##0";
const FMT_PCT = "0.0%";
const FMT_TEXT = "@";

type WorksheetLike = import("exceljs").Worksheet;

function addBanner(sheet: WorksheetLike, colCount: number, title: string, subtitle: string): number {
  const r1 = sheet.getRow(1);
  r1.height = 24;
  r1.getCell(1).value = title;
  r1.getCell(1).font = { name: "Calibri", size: 13, bold: true, color: { argb: BRAND_ARGB } };
  r1.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
  if (colCount > 1) sheet.mergeCells(1, 1, 1, colCount);

  const r2 = sheet.getRow(2);
  r2.height = 17;
  r2.getCell(1).value = subtitle;
  r2.getCell(1).font = { name: "Calibri", size: 9.5, italic: true, color: { argb: "FF475569" } };
  r2.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
  if (colCount > 1) sheet.mergeCells(2, 1, 2, colCount);

  sheet.getRow(3).height = 8;
  return 4;
}

function addHeader(
  sheet: WorksheetLike,
  headerRowIdx: number,
  headers: { label: string; align?: "left" | "center" | "right"; numFmt?: string }[]
) {
  const row = sheet.getRow(headerRowIdx);
  row.height = 25;
  headers.forEach((h, i) => {
    const cell = row.getCell(i + 1);
    cell.value = h.label;
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_ARGB } };
    cell.alignment = { vertical: "middle", horizontal: h.align || "left", wrapText: true };
    cell.border = HEADER_BORDER;
    if (h.numFmt) sheet.getColumn(i + 1).numFmt = h.numFmt;
  });
  sheet.views = [{ state: "frozen", ySplit: headerRowIdx }];
}

function styleSummaryRow(row: import("exceljs").Row, colCount: number, isGrand: boolean) {
  row.height = isGrand ? 23 : 20;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: isGrand ? "FFE2E8F0" : "FFF1F5F9" },
    };
    cell.border = isGrand ? TOTAL_BORDER : CELL_BORDER;
    cell.font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: { argb: isGrand ? BRAND_ARGB : "FF0F172A" },
    };
  }
}

function autoWidth(sheet: WorksheetLike, mins: number[], max = 52) {
  mins.forEach((minW, idx) => {
    const c = idx + 1;
    let longest = minW;
    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber <= 2) return;
      const val = row.getCell(c).value;
      const text =
        val === null || val === undefined
          ? ""
          : typeof val === "number"
            ? Math.round(Math.abs(val)).toLocaleString("id-ID") + (val < 0 ? "-" : "")
            : String(val);
      if (text.length > longest) longest = text.length;
    });
    sheet.getColumn(c).width = Math.min(max, Math.max(minW, Math.ceil(longest * 1.1) + 4));
  });
}

/**
 * Ekspor Laporan Keuangan lengkap multi-sheet (.xlsx):
 * Laba_Rugi, Arus_Kas, Neraca_Ringkas, Mutasi_Kas_Bank, Piutang_AR, Pajak_BPJS, Aset_Tetap.
 */
export async function downloadFinanceExcel(
  data: AppDataState,
  month: string
): Promise<{ filename: string; sheetCount: number }> {
  const ExcelJS = await loadExcelJS();
  const wb = new ExcelJS.Workbook();
  const companyName = data.settings.companyName || "Perusahaan";
  wb.creator = companyName;
  wb.created = new Date();

  const prevMonth = shiftMonth(month, -1);
  const st = computeFinancialStatements(data, month);
  const prev = computeFinancialStatements(data, prevMonth);
  const periodLabel = fmtMonthId(month);
  const prevLabel = fmtMonthId(prevMonth);
  const accounts = resolveFinanceAccounts(data);
  const accMap = new Map(accounts.map((a) => [a.id, a]));
  const balances = computeAccountBalances(data);
  const arItems = computeArItems(data);
  const ledger = buildUnifiedLedger(data).filter((r) => r.periode === month);

  // 1. Laba Rugi (P&L + MoM)
  const shPl = wb.addWorksheet(sanitizeSheetName("Laba_Rugi"));
  const plHeaders = [
    { label: "Pos Laporan", align: "left" as const, numFmt: FMT_TEXT },
    { label: `${periodLabel} (Rp)`, align: "right" as const, numFmt: FMT_CURRENCY },
    { label: `${prevLabel} (Rp)`, align: "right" as const, numFmt: FMT_CURRENCY },
    { label: "Selisih MoM (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
  ];
  const plHr = addBanner(
    shPl,
    plHeaders.length,
    `Laporan Laba Rugi — ${companyName}`,
    `Periode ${periodLabel} • Perbandingan bulan sebelumnya (${prevLabel}) • Dicetak ${fmtDateId(TODAY_DATE)}`
  );
  addHeader(shPl, plHr, plHeaders);

  const plRows: { label: string; cur: number; prv: number; section?: boolean; subtotal?: boolean; grand?: boolean }[] = [
    { label: "PENDAPATAN", cur: 0, prv: 0, section: true },
    { label: "  Pendapatan Jasa / Invoice Mitra (DPP)", cur: st.revenueUccDpp, prv: prev.revenueUccDpp },
    { label: "  Pendapatan Usaha / Non-UCC", cur: st.revenueDirect, prv: prev.revenueDirect },
    { label: "  Pendapatan Admin Koperasi", cur: st.revenueLoanAdmin, prv: prev.revenueLoanAdmin },
    { label: "  Pendapatan Bunga / Jasa Koperasi", cur: st.revenueLoanInterest, prv: prev.revenueLoanInterest },
    { label: "  Pemulihan Biaya (Seragam / Admin Bank)", cur: st.revenueRecovery, prv: prev.revenueRecovery },
    { label: "  Pendapatan Lain-lain", cur: st.revenueOther, prv: prev.revenueOther },
    { label: "TOTAL PENDAPATAN", cur: st.totalRevenue, prv: prev.totalRevenue, subtotal: true },
    { label: "HPP / BIAYA LANGSUNG", cur: 0, prv: 0, section: true },
    { label: "  Gaji Karyawan Mitra / Lapangan", cur: st.cogsMitraSalary, prv: prev.cogsMitraSalary },
    { label: "  Biaya Operasional Lapangan / APD", cur: st.cogsSiteExpenses, prv: prev.cogsSiteExpenses },
    { label: "TOTAL HPP / BIAYA LANGSUNG", cur: st.totalCogs, prv: prev.totalCogs, subtotal: true },
    { label: "LABA KOTOR (GROSS PROFIT)", cur: st.grossProfit, prv: prev.grossProfit, grand: true },
    { label: "BEBAN OPERASIONAL (OPEX)", cur: 0, prv: 0, section: true },
    { label: "  Gaji Staff Internal", cur: st.opexInternalSalary, prv: prev.opexInternalSalary },
    { label: "  Beban Operasional Kantor & Sewa", cur: st.opexOffice, prv: prev.opexOffice },
    { label: "  Biaya Admin & Transfer Bank", cur: st.opexBankFee, prv: prev.opexBankFee },
    { label: "  Beban Bunga Pinjaman / Leasing", cur: st.opexInterest, prv: prev.opexInterest },
    { label: "  Beban Penyusutan Aset Tetap", cur: st.opexDepreciation, prv: prev.opexDepreciation },
    { label: "TOTAL BEBAN OPERASIONAL", cur: st.totalOpex, prv: prev.totalOpex, subtotal: true },
    { label: "LABA / RUGI BERSIH", cur: st.netProfit, prv: prev.netProfit, grand: true },
  ];

  plRows.forEach((item, idx) => {
    const r = shPl.getRow(plHr + 1 + idx);
    r.getCell(1).value = item.label;
    if (item.section) {
      r.height = 20;
      r.getCell(1).font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FF475569" } };
      shPl.mergeCells(plHr + 1 + idx, 1, plHr + 1 + idx, 4);
      for (let c = 1; c <= 4; c++) {
        r.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
        r.getCell(c).border = CELL_BORDER;
      }
      return;
    }
    r.getCell(2).value = item.cur;
    r.getCell(3).value = item.prv;
    r.getCell(4).value = item.cur - item.prv;
    [2, 3, 4].forEach((c) => {
      r.getCell(c).numFmt = FMT_CURRENCY;
      r.getCell(c).alignment = { vertical: "middle", horizontal: "right" };
    });
    if (item.grand || item.subtotal) {
      styleSummaryRow(r, 4, Boolean(item.grand));
    } else {
      r.height = 19;
      for (let c = 1; c <= 4; c++) {
        r.getCell(c).font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
        r.getCell(c).border = CELL_BORDER;
      }
    }
  });
  const marginRow = shPl.getRow(plHr + 1 + plRows.length);
  marginRow.getCell(1).value = "Margin Laba Bersih (%)";
  marginRow.getCell(2).value = st.totalRevenue > 0 ? st.netProfit / st.totalRevenue : 0;
  marginRow.getCell(3).value = prev.totalRevenue > 0 ? prev.netProfit / prev.totalRevenue : 0;
  marginRow.getCell(4).value =
    (st.totalRevenue > 0 ? st.netProfit / st.totalRevenue : 0) -
    (prev.totalRevenue > 0 ? prev.netProfit / prev.totalRevenue : 0);
  [2, 3, 4].forEach((c) => {
    marginRow.getCell(c).numFmt = FMT_PCT;
    marginRow.getCell(c).alignment = { vertical: "middle", horizontal: "right" };
  });
  styleSummaryRow(marginRow, 4, false);
  autoWidth(shPl, [40, 20, 20, 20]);

  // 2. Arus Kas
  const shCf = wb.addWorksheet(sanitizeSheetName("Arus_Kas"));
  const cfHr = addBanner(
    shCf,
    2,
    `Laporan Arus Kas — ${companyName}`,
    `Periode ${periodLabel} • Kas riil berdasarkan tanggal bayar / mutasi rekening`
  );
  addHeader(shCf, cfHr, [
    { label: "Aktivitas Arus Kas", align: "left", numFmt: FMT_TEXT },
    { label: "Nominal (Rp)", align: "right", numFmt: FMT_CURRENCY },
  ]);
  const cfRows: [string, number, boolean][] = [
    ["Kas Masuk Operasional (AR, Pendapatan Langsung, PPN)", st.cashInOperating, false],
    ["Kas Keluar Operasional (Payroll, OPEX, Kasbon, Pajak, BPJS, Bunga)", -st.cashOutOperating, false],
    ["Arus Kas Bersih Operasional", st.cashFlowOperating, true],
    ["Arus Kas Investasi (Pembelian Aset Tetap)", st.cashFlowInvesting, false],
    ["Arus Kas Pendanaan (Modal − Prive − Pokok Hutang)", st.cashFlowFinancing, false],
    ["PERUBAHAN KAS BERSIH PERIODE INI", st.netCashFlow, true],
  ];
  cfRows.forEach(([label, val, bold], idx) => {
    const r = shCf.getRow(cfHr + 1 + idx);
    r.getCell(1).value = label;
    r.getCell(2).value = val;
    r.getCell(2).numFmt = FMT_CURRENCY;
    r.getCell(2).alignment = { vertical: "middle", horizontal: "right" };
    if (bold) {
      styleSummaryRow(r, 2, idx === cfRows.length - 1);
    } else {
      r.height = 20;
      r.getCell(1).font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
      r.getCell(2).font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
      r.getCell(1).border = CELL_BORDER;
      r.getCell(2).border = CELL_BORDER;
    }
  });
  autoWidth(shCf, [52, 22]);

  // 3. Neraca Ringkas
  const shBs = wb.addWorksheet(sanitizeSheetName("Neraca_Ringkas"));
  const bsHr = addBanner(
    shBs,
    3,
    `Neraca Sederhana — ${companyName}`,
    `Posisi per akhir ${periodLabel} • Total Aset = Total Kewajiban + Ekuitas`
  );
  addHeader(shBs, bsHr, [
    { label: "Kelompok", align: "left", numFmt: FMT_TEXT },
    { label: "Akun / Pos", align: "left", numFmt: FMT_TEXT },
    { label: "Saldo (Rp)", align: "right", numFmt: FMT_CURRENCY },
  ]);
  const bsRows: [string, string, number, boolean][] = [
    ["Aset", "Kas & Saldo Bank", st.balanceCashTotal, false],
    ["Aset", "Piutang Usaha / Invoice Mitra (AR)", st.balanceArOutstanding, false],
    ["Aset", "Piutang Kasbon Karyawan", st.balanceKasbonReceivable, false],
    ["Aset", "PPh 23 Dibayar di Muka", st.balancePph23Asset, false],
    ["Aset", "Aset Tetap (Nilai Buku)", st.balanceFixedAssetBookValue, false],
    ["Aset", "TOTAL ASET", st.totalAssets, true],
    ["Kewajiban", "Hutang Gaji (Payroll Terkunci)", st.balancePayrollPayable, false],
    ["Kewajiban", "Hutang Usaha (Biaya Disetujui)", st.balanceAccountsPayable, false],
    ["Kewajiban", "Titipan / Hutang BPJS", st.balanceBpjsPayable, false],
    ["Kewajiban", "Hutang PPN Neto (Kumulatif)", st.balancePpnPayable, false],
    ["Kewajiban", "Hutang Usaha / Leasing / Pinjaman", st.balanceOtherLiabilities, false],
    ["Kewajiban", "TOTAL KEWAJIBAN", st.totalLiabilities, true],
    ["Ekuitas", "Modal & Saldo Awal", st.balanceEquityPaidIn, false],
    ["Ekuitas", "Prive / Penarikan Pemilik", -st.balanceEquityDrawings, false],
    ["Ekuitas", "Laba Ditahan & Periode Berjalan", st.balanceRetainedEarnings, false],
    ["Ekuitas", "TOTAL EKUITAS", st.balanceEquityNet, true],
  ];
  bsRows.forEach(([grp, label, val, bold], idx) => {
    const r = shBs.getRow(bsHr + 1 + idx);
    r.getCell(1).value = grp;
    r.getCell(2).value = label;
    r.getCell(3).value = val;
    r.getCell(3).numFmt = FMT_CURRENCY;
    r.getCell(3).alignment = { vertical: "middle", horizontal: "right" };
    if (bold) {
      styleSummaryRow(r, 3, label.startsWith("TOTAL ASET") || label.startsWith("TOTAL EKUITAS"));
    } else {
      r.height = 19;
      for (let c = 1; c <= 3; c++) {
        r.getCell(c).font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
        r.getCell(c).border = CELL_BORDER;
      }
    }
  });
  autoWidth(shBs, [14, 38, 22]);

  // 4. Mutasi Kas & Bank
  const shLed = wb.addWorksheet(sanitizeSheetName("Mutasi_Kas_Bank"));
  const ledHr = addBanner(
    shLed,
    9,
    `Buku Mutasi Kas & Bank — ${periodLabel}`,
    `${companyName} • Gabungan transaksi manual dan sinkronisasi otomatis`
  );
  addHeader(shLed, ledHr, [
    { label: "Tanggal", align: "center", numFmt: FMT_TEXT },
    { label: "Kode", align: "left", numFmt: FMT_TEXT },
    { label: "Rekening / Kas", align: "left", numFmt: FMT_TEXT },
    { label: "Arah", align: "center", numFmt: FMT_TEXT },
    { label: "Kategori", align: "left", numFmt: FMT_TEXT },
    { label: "Pihak Terkait", align: "left", numFmt: FMT_TEXT },
    { label: "Keterangan", align: "left", numFmt: FMT_TEXT },
    { label: "Nominal (Rp)", align: "right", numFmt: FMT_CURRENCY },
    { label: "Sumber / Status", align: "center", numFmt: FMT_TEXT },
  ]);
  ledger.forEach((row, idx) => {
    const r = shLed.getRow(ledHr + 1 + idx);
    r.height = 19;
    const accName = accMap.get(row.accountId)?.nama || row.accountId;
    const vals: (string | number)[] = [
      toSafeText(row.tanggal),
      toSafeText(row.kode),
      accName,
      row.direction === "in" ? "Masuk" : row.direction === "out" ? "Keluar" : "Transfer",
      row.categoryLabel,
      row.counterparty,
      row.description,
      row.direction === "out" ? -row.nominal : row.nominal,
      `${row.sourceLabel} • ${row.status}`,
    ];
    vals.forEach((v, cIdx) => {
      const cell = r.getCell(cIdx + 1);
      cell.value = v;
      cell.border = CELL_BORDER;
      cell.font = { name: "Calibri", size: 9.5, color: { argb: "FF0F172A" } };
      if (cIdx === 7) {
        cell.numFmt = FMT_CURRENCY;
        cell.alignment = { vertical: "middle", horizontal: "right" };
      } else if (cIdx === 0 || cIdx === 3 || cIdx === 8) {
        cell.alignment = { vertical: "middle", horizontal: "center" };
      } else {
        cell.alignment = { vertical: "middle", horizontal: "left" };
      }
      if (idx % 2 === 1) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
    });
  });
  const accSummaryStart = ledHr + 2 + ledger.length;
  const shAccHeader = shLed.getRow(accSummaryStart);
  shAccHeader.getCell(1).value = "RINGKASAN SALDO REKENING SAAT INI";
  shAccHeader.getCell(1).font = { name: "Calibri", size: 10, bold: true, color: { argb: BRAND_ARGB } };
  balances.forEach((b, i) => {
    const r = shLed.getRow(accSummaryStart + 1 + i);
    r.getCell(1).value = b.account.kode;
    r.getCell(3).value = b.account.nama;
    r.getCell(8).value = b.currentBalance;
    r.getCell(8).numFmt = FMT_CURRENCY;
    r.getCell(8).alignment = { vertical: "middle", horizontal: "right" };
    styleSummaryRow(r, 9, false);
  });
  autoWidth(shLed, [12, 16, 24, 10, 26, 22, 34, 18, 22]);

  // 5. Piutang AR (jika bukan direct)
  if ((data.settings.businessMode || "hybrid") !== "direct") {
    const shAr = wb.addWorksheet(sanitizeSheetName("Piutang_AR"));
    const arHr = addBanner(
      shAr,
      9,
      `Daftar Piutang Invoice Mitra (AR) — ${companyName}`,
      `Status pelunasan & aging per ${fmtDateId(TODAY_DATE)}`
    );
    addHeader(shAr, arHr, [
      { label: "No. Invoice", align: "left", numFmt: FMT_TEXT },
      { label: "Mitra / Lokasi", align: "left", numFmt: FMT_TEXT },
      { label: "Periode", align: "center", numFmt: FMT_TEXT },
      { label: "Jatuh Tempo", align: "center", numFmt: FMT_TEXT },
      { label: "Total Tagihan (Rp)", align: "right", numFmt: FMT_CURRENCY },
      { label: "Diterima Kas (Rp)", align: "right", numFmt: FMT_CURRENCY },
      { label: "PPh 23 Dipotong (Rp)", align: "right", numFmt: FMT_CURRENCY },
      { label: "Sisa Piutang (Rp)", align: "right", numFmt: FMT_CURRENCY },
      { label: "Aging / Status", align: "center", numFmt: FMT_TEXT },
    ]);
    arItems.forEach((ar, idx) => {
      const r = shAr.getRow(arHr + 1 + idx);
      r.height = 19;
      const vals: (string | number)[] = [
        toSafeText(ar.invoiceNumber),
        ar.lokasiNama,
        toSafeText(ar.periode),
        toSafeText(ar.dueDate),
        ar.grandTotal,
        ar.paidKasTotal,
        ar.paidPph23Total,
        ar.remaining,
        ar.status === "Lunas" ? "Lunas" : `${ar.agingBucket} (${ar.status})`,
      ];
      vals.forEach((v, cIdx) => {
        const cell = r.getCell(cIdx + 1);
        cell.value = v;
        cell.border = CELL_BORDER;
        cell.font = { name: "Calibri", size: 9.5, color: { argb: "FF0F172A" } };
        if (cIdx >= 4 && cIdx <= 7) {
          cell.numFmt = FMT_CURRENCY;
          cell.alignment = { vertical: "middle", horizontal: "right" };
        } else if (cIdx === 2 || cIdx === 3 || cIdx === 8) {
          cell.alignment = { vertical: "middle", horizontal: "center" };
        }
      });
    });
    autoWidth(shAr, [22, 24, 11, 13, 18, 18, 18, 18, 22]);
  }

  // 6. Pajak & BPJS
  const shTax = wb.addWorksheet(sanitizeSheetName("Pajak_BPJS"));
  const taxHr = addBanner(
    shTax,
    3,
    `Rekap Pajak & Iuran BPJS — ${periodLabel}`,
    `${companyName} • Ringkasan kewajiban PPN, kredit PPh 23, dan titipan BPJS karyawan`
  );
  addHeader(shTax, taxHr, [
    { label: "Jenis Pajak / Titipan", align: "left", numFmt: FMT_TEXT },
    { label: "Nominal (Rp)", align: "right", numFmt: FMT_CURRENCY },
    { label: "Keterangan", align: "left", numFmt: FMT_TEXT },
  ]);
  const taxRows: [string, number, string, boolean][] = [
    ["PPN Keluaran (Invoice / Pendapatan)", st.ppnOutput, "Diterbitkan ke pelanggan/mitra", false],
    ["PPN Masukan (Pembelian / Aset)", st.ppnInput, "PPN dari transaksi pengeluaran", false],
    ["PPN Sudah Disetor", st.ppnPaid, "Setoran PPN periode berjalan tercatat", false],
    ["PPN Kurang Bayar Neto", st.ppnNetPayable, "PPN Keluaran dikurangi Masukan dan Setoran", true],
    ["PPh 23 Dibayar di Muka", st.pph23Prepaid, "Bukti potong dari pelunasan invoice mitra", false],
    ["BPJS Terpotong dari Payroll", st.bpjsWithheld, "Akumulasi JHT/JP/Kes/BPU periode ini", false],
    ["BPJS Sudah Disetor", st.bpjsPaid, "Pembayaran titipan BPJS tercatat", false],
    ["BPJS Belum Disetor", st.bpjsOutstanding, "Sisa kewajiban setor ke BPJS", true],
    ["Pajak Lain yang Dibayar", st.otherTaxPaid, "PPh 21 / Final / setoran pajak manual", false],
  ];
  taxRows.forEach(([label, val, note, bold], idx) => {
    const r = shTax.getRow(taxHr + 1 + idx);
    r.getCell(1).value = label;
    r.getCell(2).value = val;
    r.getCell(2).numFmt = FMT_CURRENCY;
    r.getCell(2).alignment = { vertical: "middle", horizontal: "right" };
    r.getCell(3).value = note;
    if (bold) {
      styleSummaryRow(r, 3, false);
    } else {
      r.height = 19;
      for (let c = 1; c <= 3; c++) {
        r.getCell(c).font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
        r.getCell(c).border = CELL_BORDER;
      }
    }
  });
  autoWidth(shTax, [34, 20, 42]);

  // 7. Aset Tetap
  const shAst = wb.addWorksheet(sanitizeSheetName("Aset_Tetap"));
  const astHr = addBanner(
    shAst,
    8,
    `Daftar Aset Tetap & Penyusutan — ${periodLabel}`,
    `${companyName} • Metode penyusutan garis lurus`
  );
  addHeader(shAst, astHr, [
    { label: "Kode", align: "left", numFmt: FMT_TEXT },
    { label: "Nama Aset", align: "left", numFmt: FMT_TEXT },
    { label: "Kategori", align: "left", numFmt: FMT_TEXT },
    { label: "Tgl Beli", align: "center", numFmt: FMT_TEXT },
    { label: "Harga Perolehan (Rp)", align: "right", numFmt: FMT_CURRENCY },
    { label: "Umur (Bln)", align: "center", numFmt: FMT_INT },
    { label: "Beban Susut/Bln (Rp)", align: "right", numFmt: FMT_CURRENCY },
    { label: "Nilai Buku (Rp)", align: "right", numFmt: FMT_CURRENCY },
  ]);
  (data.fixedAssets || []).forEach((ast, idx) => {
    const dep = computeAssetDepreciation(ast, month);
    const r = shAst.getRow(astHr + 1 + idx);
    r.height = 19;
    const vals: (string | number)[] = [
      toSafeText(ast.kode),
      ast.nama,
      ast.category,
      toSafeText(ast.purchaseDate),
      ast.purchaseCost,
      ast.usefulLifeMonths,
      dep.monthlyDep,
      dep.bookValue,
    ];
    vals.forEach((v, cIdx) => {
      const cell = r.getCell(cIdx + 1);
      cell.value = v;
      cell.border = CELL_BORDER;
      cell.font = { name: "Calibri", size: 9.5, color: { argb: "FF0F172A" } };
      if (cIdx === 4 || cIdx === 6 || cIdx === 7) {
        cell.numFmt = FMT_CURRENCY;
        cell.alignment = { vertical: "middle", horizontal: "right" };
      } else if (cIdx === 3 || cIdx === 5) {
        cell.alignment = { vertical: "middle", horizontal: "center" };
      }
    });
  });
  autoWidth(shAst, [12, 32, 18, 12, 20, 11, 20, 20]);

  const rawBuf = await wb.xlsx.writeBuffer();
  const buffer = rawBuf instanceof Uint8Array ? new Uint8Array(rawBuf) : new Uint8Array(rawBuf);
  const slug = companyName.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 24) || "hris";
  const filename = `Laporan_Keuangan_${slug}_${month}.xlsx`;
  triggerExcelDownload(buffer, filename);
  return { filename, sheetCount: wb.worksheets.length };
}
