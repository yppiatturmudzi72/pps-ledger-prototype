import type { AppDataState } from "./types";
import {
  CURRENT_PERIOD,
  TODAY_DATE,
  fmtDateId,
  fmtMonthId,
  getPayrollSummary,
} from "./seed";
import {
  DEFAULT_HEADER_COLOR,
  loadExcelJS,
  sanitizeSheetName,
  thinBorder,
  toSafeText,
  triggerExcelDownload,
} from "./excel";
import {
  calculateLocationUcc,
  makeDefaultUccNumber,
  resolveLocationUccConfig,
} from "./ucc";
import {
  resolveActivePayrollPeriod,
  resolveEmployeeSalaryStructure,
} from "./payrollConfig";
import {
  buildUnifiedLedger,
  computeFinancialStatements,
  resolveFinanceAccounts,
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
const FMT_DEC = "0.0#";
const FMT_TEXT = "@";

type WorksheetLike = import("exceljs").Worksheet;
type CellLike = import("exceljs").Cell;

function colLetter(colIdx1Based: number): string {
  let n = colIdx1Based;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function setFormulaCell(
  cell: CellLike,
  formula: string,
  result: number | string,
  numFmt: string,
  align: "left" | "center" | "right" = "right",
  bold = false
) {
  cell.value = { formula, result };
  cell.numFmt = numFmt;
  cell.alignment = { vertical: "middle", horizontal: align };
  cell.font = {
    name: "Calibri",
    size: 10,
    bold,
    color: { argb: bold ? BRAND_ARGB : "FF0F172A" },
  };
}

function styleBanner(sheet: WorksheetLike, colCount: number, title: string, subtitle: string): number {
  const r1 = sheet.getRow(1);
  r1.height = 25;
  r1.getCell(1).value = title;
  r1.getCell(1).font = { name: "Calibri", size: 13.5, bold: true, color: { argb: BRAND_ARGB } };
  r1.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
  if (colCount > 1) sheet.mergeCells(1, 1, 1, colCount);

  const r2 = sheet.getRow(2);
  r2.height = 18;
  r2.getCell(1).value = subtitle;
  r2.getCell(1).font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF475569" } };
  r2.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
  if (colCount > 1) sheet.mergeCells(2, 1, 2, colCount);

  sheet.getRow(3).height = 8;
  return 4; // header row index
}

function styleHeaderRow(
  sheet: WorksheetLike,
  headerRowIdx: number,
  headers: { label: string; align?: "left" | "center" | "right"; numFmt?: string }[]
) {
  const row = sheet.getRow(headerRowIdx);
  row.height = 26;
  headers.forEach((h, i) => {
    const cell = row.getCell(i + 1);
    cell.value = h.label;
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_ARGB } };
    cell.alignment = { vertical: "middle", horizontal: h.align || "left", wrapText: true };
    cell.border = HEADER_BORDER;
    if (h.numFmt) {
      sheet.getColumn(i + 1).numFmt = h.numFmt;
    }
  });
  sheet.views = [{ state: "frozen", ySplit: headerRowIdx }];
}

function applyAutoWidths(sheet: WorksheetLike, minWidths: number[], maxWidth = 48) {
  const colCount = minWidths.length;
  for (let c = 1; c <= colCount; c++) {
    let maxLen = minWidths[c - 1] || 10;
    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber <= 2) return; // lewati banner merge
      const cell = row.getCell(c);
      const val = cell.value;
      let text = "";
      if (val === null || val === undefined) {
        text = "";
      } else if (typeof val === "object" && "result" in val) {
        const res = (val as { result?: unknown }).result;
        if (typeof res === "number") {
          text = Math.round(Math.abs(res)).toLocaleString("id-ID") + (res < 0 ? "-" : "");
        } else {
          text = String(res ?? "");
        }
      } else if (typeof val === "number") {
        text = Math.round(Math.abs(val)).toLocaleString("id-ID") + (val < 0 ? "-" : "");
      } else {
        text = String(val);
      }
      const longestLine = text.split(/\r?\n/).reduce((m, s) => Math.max(m, s.length), 0);
      if (longestLine > maxLen) maxLen = longestLine;
    });
    sheet.getColumn(c).width = Math.min(maxWidth, Math.max(minWidths[c - 1] || 10, Math.ceil(maxLen * 1.1) + 4));
  }
}

function styleTotalRow(row: import("exceljs").Row, colCount: number) {
  row.height = 24;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
    cell.border = TOTAL_BORDER;
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: BRAND_ARGB } };
  }
}

function makeUniqueSheetName(base: string, used: Set<string>): string {
  const clean = sanitizeSheetName(base);
  if (!used.has(clean)) {
    used.add(clean);
    return clean;
  }
  for (let i = 2; i <= 99; i++) {
    const suffix = `_${i}`;
    const candidate = `${clean.slice(0, 31 - suffix.length)}${suffix}`;
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
  return clean;
}

export interface FullExcelReportOptions {
  periode?: string;
  periodId?: string;
  filename?: string;
}

/**
 * Membangun satu workbook Excel (.xlsx) multi-sheet lengkap dengan rumus lintas-sheet aktif
 * (Ringkasan, Master_Karyawan, Absensi_Harian, Kasbon_Koperasi, Potongan_Lain, Payroll,
 * Rekap_UCC_Mitra, dan sheet Invoice per mitra aktif).
 */
export async function buildFullReportWorkbookBuffer(
  data: AppDataState,
  options: FullExcelReportOptions = {}
): Promise<{ buffer: Uint8Array; filename: string; sheetNames: string[] }> {
  const ExcelJS = await loadExcelJS();
  const wb = new ExcelJS.Workbook();
  wb.creator = data.settings.companyName || "HRIS";
  wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  const matchedPeriodObj = options.periodId
    ? (data.payrollPeriods || []).find((p) => p.id === options.periodId)
    : undefined;
  const activePeriodObj = matchedPeriodObj || resolveActivePayrollPeriod(data);
  const periode = options.periode || activePeriodObj?.periodeBulan || CURRENT_PERIOD;
  const periodLabel = fmtMonthId(periode);
  const companyName = data.settings.companyName || "Perusahaan";
  const businessMode = data.settings.businessMode || "hybrid";
  const outsourcingEnabled = businessMode !== "direct";
  const mitraLocs = outsourcingEnabled
    ? data.locations.filter((l) => businessMode === "outsourcing" || (l.unitType || "mitra") === "mitra")
    : [];

  const usedSheets = new Set<string>();
  const locMap = new Map(data.locations.map((l) => [l.id, l]));
  const empMap = new Map(data.employees.map((e) => [e.id, e]));

  // Buat sheet Ringkasan paling pertama; isinya dilengkapi setelah tahu indeks baris tiap sheet
  const shSummary = wb.addWorksheet(makeUniqueSheetName("Ringkasan", usedSheets));

  // =========================================================================
  // 2. SHEET MASTER KARYAWAN
  // =========================================================================
  const shEmp = wb.addWorksheet(makeUniqueSheetName("Master_Karyawan", usedSheets));
  const empHeaders = [
    { label: "NIK", align: "left" as const, numFmt: FMT_TEXT },
    { label: "No KK", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Nama Lengkap", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Lokasi Penempatan", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Tipe Unit", align: "center" as const, numFmt: FMT_TEXT },
    { label: "Status", align: "center" as const, numFmt: FMT_TEXT },
    { label: "Tanggal Join", align: "center" as const, numFmt: FMT_TEXT },
    { label: "Bank", align: "left" as const, numFmt: FMT_TEXT },
    { label: "No Rekening", align: "left" as const, numFmt: FMT_TEXT },
    { label: "No HP", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Struktur Gaji", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Tarif Harian (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
  ];
  const empHeaderRow = styleBanner(
    shEmp,
    empHeaders.length,
    `Master Data Karyawan — ${companyName}`,
    `Periode ${periodLabel} • Diekspor ${fmtDateId(TODAY_DATE)}`
  );
  styleHeaderRow(shEmp, empHeaderRow, empHeaders);

  const empStartRow = empHeaderRow + 1;
  data.employees.forEach((emp, idx) => {
    const rIdx = empStartRow + idx;
    const row = shEmp.getRow(rIdx);
    row.height = 20;
    const loc = locMap.get(emp.lokasiId);
    const struct = resolveEmployeeSalaryStructure(data, emp);
    const vals: (string | number)[] = [
      toSafeText(emp.nik),
      toSafeText(emp.noKk),
      emp.nama,
      loc?.nama || "-",
      (loc?.unitType || "mitra") === "internal" ? "Internal" : "Mitra",
      emp.status,
      toSafeText(emp.tglJoin),
      emp.bank,
      toSafeText(emp.noRek),
      toSafeText(emp.noHp),
      struct?.nama || "-",
      struct?.dailyRate ?? loc?.rate12h ?? 100000,
    ];
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.numFmt = empHeaders[cIdx].numFmt;
      cell.alignment = { vertical: "middle", horizontal: empHeaders[cIdx].align };
      cell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
      cell.border = CELL_BORDER;
      if (idx % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      }
    });
  });
  const empEndRow = Math.max(empStartRow, empStartRow + data.employees.length - 1);
  if (data.employees.length > 0) {
    shEmp.autoFilter = {
      from: { row: empHeaderRow, column: 1 },
      to: { row: empEndRow, column: empHeaders.length },
    };
  }
  applyAutoWidths(shEmp, [19, 19, 22, 22, 11, 10, 13, 12, 18, 15, 24, 16]);

  // =========================================================================
  // 3. SHEET ABSENSI HARIAN (Periode aktif)
  // =========================================================================
  const shAtt = wb.addWorksheet(makeUniqueSheetName("Absensi_Harian", usedSheets));
  const attHeaders = [
    { label: "Tanggal", align: "center" as const, numFmt: FMT_TEXT },
    { label: "NIK", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Nama", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Lokasi", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Shift", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Status", align: "center" as const, numFmt: FMT_TEXT },
    { label: "Jam Kerja", align: "center" as const, numFmt: FMT_DEC },
    { label: "Lembur Disetujui (Jam)", align: "center" as const, numFmt: FMT_DEC },
    { label: "Upah Pokok (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
    { label: "Upah Lembur (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
    { label: "Telat/Pulang Awal (Mnt)", align: "center" as const, numFmt: FMT_INT },
    { label: "Denda Telat (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
    { label: "Upah Harian Bersih (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
    { label: "Hadir (1/0)", align: "center" as const, numFmt: FMT_INT },
    { label: "Catatan", align: "left" as const, numFmt: FMT_TEXT },
  ];
  const attHeaderRow = styleBanner(
    shAtt,
    attHeaders.length,
    `Log Absensi Harian — ${periodLabel}`,
    `${companyName} • Sumber perhitungan otomatis untuk sheet Payroll`
  );
  styleHeaderRow(shAtt, attHeaderRow, attHeaders);

  const periodAtt = data.attendance
    .filter((a) => a.tanggal.startsWith(periode))
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.karyawanId.localeCompare(b.karyawanId));

  const attStartRow = attHeaderRow + 1;
  let attTotJam = 0;
  let attTotLemburJam = 0;
  let attTotPokok = 0;
  let attTotLemburRp = 0;
  let attTotTelatMnt = 0;
  let attTotDenda = 0;
  let attTotBersih = 0;
  let attTotHadir = 0;

  periodAtt.forEach((a, idx) => {
    const rIdx = attStartRow + idx;
    const row = shAtt.getRow(rIdx);
    row.height = 20;
    const emp = empMap.get(a.karyawanId);
    const loc = locMap.get(a.lokasiId);
    const jamKerja = a.durasiJam > 0 || a.status === "Kurang Jam" ? a.durasiJam : 0;
    const otHrs = a.overtimeApproved ? a.overtimeHours || 0 : 0;
    const pokok =
      a.durasiJam > 0 || a.status === "Kurang Jam"
        ? a.nominalPokok !== undefined
          ? a.nominalPokok
          : a.nominalUpah
        : 0;
    const lemburRp = a.nominalLembur || 0;
    const telatMnt = (a.lateMinutes || 0) + (a.earlyOutMinutes || 0);
    const denda = a.nominalDendaTelat || 0;
    const bersih = Math.max(0, pokok + lemburRp - denda);
    const hadirFlag = a.durasiJam > 0 && a.status !== "Kurang Jam" ? 1 : 0;

    attTotJam += jamKerja;
    attTotLemburJam += otHrs;
    attTotPokok += pokok;
    attTotLemburRp += lemburRp;
    attTotTelatMnt += telatMnt;
    attTotDenda += denda;
    attTotBersih += bersih;
    attTotHadir += hadirFlag;

    const fixedVals: { col: number; val: string | number }[] = [
      { col: 1, val: toSafeText(a.tanggal) },
      { col: 2, val: toSafeText(emp?.nik || "") },
      { col: 3, val: emp?.nama || "-" },
      { col: 4, val: loc?.nama || "-" },
      { col: 5, val: a.shiftName || "-" },
      { col: 6, val: a.status },
      { col: 7, val: jamKerja },
      { col: 8, val: otHrs },
      { col: 9, val: pokok },
      { col: 10, val: lemburRp },
      { col: 11, val: telatMnt },
      { col: 12, val: denda },
      { col: 15, val: a.catatan || "" },
    ];
    fixedVals.forEach(({ col, val }) => {
      const cell = row.getCell(col);
      cell.value = val;
      cell.numFmt = attHeaders[col - 1].numFmt;
      cell.alignment = { vertical: "middle", horizontal: attHeaders[col - 1].align };
      cell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
    });

    // Rumus Upah Harian Bersih & Flag Hadir
    setFormulaCell(row.getCell(13), `MAX(0,I${rIdx}+J${rIdx}-L${rIdx})`, bersih, FMT_CURRENCY, "right");
    setFormulaCell(row.getCell(14), `IF(AND(G${rIdx}>0,F${rIdx}<>"Kurang Jam"),1,0)`, hadirFlag, FMT_INT, "center");

    for (let c = 1; c <= attHeaders.length; c++) {
      const cell = row.getCell(c);
      cell.border = CELL_BORDER;
      if (idx % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      }
    }
  });

  const attEndRow = periodAtt.length > 0 ? attStartRow + periodAtt.length - 1 : attStartRow;
  const attTotalRowIdx = periodAtt.length > 0 ? attEndRow + 1 : attStartRow;
  const attTotalRow = shAtt.getRow(attTotalRowIdx);
  attTotalRow.getCell(1).value = "TOTAL ABSENSI";
  attTotalRow.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
  if (periodAtt.length > 0) {
    setFormulaCell(attTotalRow.getCell(7), `SUM(G${attStartRow}:G${attEndRow})`, attTotJam, FMT_DEC, "center", true);
    setFormulaCell(attTotalRow.getCell(8), `SUM(H${attStartRow}:H${attEndRow})`, attTotLemburJam, FMT_DEC, "center", true);
    setFormulaCell(attTotalRow.getCell(9), `SUM(I${attStartRow}:I${attEndRow})`, attTotPokok, FMT_CURRENCY, "right", true);
    setFormulaCell(attTotalRow.getCell(10), `SUM(J${attStartRow}:J${attEndRow})`, attTotLemburRp, FMT_CURRENCY, "right", true);
    setFormulaCell(attTotalRow.getCell(11), `SUM(K${attStartRow}:K${attEndRow})`, attTotTelatMnt, FMT_INT, "center", true);
    setFormulaCell(attTotalRow.getCell(12), `SUM(L${attStartRow}:L${attEndRow})`, attTotDenda, FMT_CURRENCY, "right", true);
    setFormulaCell(attTotalRow.getCell(13), `SUM(M${attStartRow}:M${attEndRow})`, attTotBersih, FMT_CURRENCY, "right", true);
    setFormulaCell(attTotalRow.getCell(14), `SUM(N${attStartRow}:N${attEndRow})`, attTotHadir, FMT_INT, "center", true);
  }
  styleTotalRow(attTotalRow, attHeaders.length);
  applyAutoWidths(shAtt, [12, 19, 20, 20, 16, 13, 10, 14, 15, 15, 14, 14, 17, 10, 26]);

  // =========================================================================
  // 4. SHEET KASBON KOPERASI
  // =========================================================================
  const shLoan = wb.addWorksheet(makeUniqueSheetName("Kasbon_Koperasi", usedSheets));
  const loanHeaders = [
    { label: "Kode", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Tanggal", align: "center" as const, numFmt: FMT_TEXT },
    { label: "NIK", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Nama", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Lokasi", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Bank", align: "left" as const, numFmt: FMT_TEXT },
    { label: "No Rekening", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Nominal (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
    { label: "Biaya Admin (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
    { label: "Diterima (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
    { label: "Status", align: "center" as const, numFmt: FMT_TEXT },
    { label: "Catatan", align: "left" as const, numFmt: FMT_TEXT },
  ];
  const loanHeaderRow = styleBanner(
    shLoan,
    loanHeaders.length,
    `Rekap Kasbon Koperasi — ${periodLabel}`,
    `${companyName} • Daftar pengajuan, proses, dan pencairan kasbon`
  );
  styleHeaderRow(shLoan, loanHeaderRow, loanHeaders);

  const periodLoans = data.loans.filter((l) => l.periode === periode || !l.periode);
  const loanStartRow = loanHeaderRow + 1;
  let loanTotNominal = 0;
  let loanTotAdmin = 0;
  let loanTotDiterima = 0;

  periodLoans.forEach((l, idx) => {
    const rIdx = loanStartRow + idx;
    const row = shLoan.getRow(rIdx);
    row.height = 20;
    const emp = empMap.get(l.karyawanId);
    const loc = emp ? locMap.get(emp.lokasiId) : undefined;
    const diterima = Math.max(0, l.nominal - l.biayaAdmin);
    loanTotNominal += l.nominal;
    loanTotAdmin += l.biayaAdmin;
    loanTotDiterima += diterima;

    const fixedVals: { col: number; val: string | number }[] = [
      { col: 1, val: toSafeText(l.kode) },
      { col: 2, val: toSafeText(l.tanggal) },
      { col: 3, val: toSafeText(emp?.nik || "") },
      { col: 4, val: emp?.nama || "-" },
      { col: 5, val: loc?.nama || "-" },
      { col: 6, val: l.bank },
      { col: 7, val: toSafeText(l.noRek) },
      { col: 8, val: l.nominal },
      { col: 9, val: l.biayaAdmin },
      { col: 11, val: l.status },
      { col: 12, val: l.catatan || "" },
    ];
    fixedVals.forEach(({ col, val }) => {
      const cell = row.getCell(col);
      cell.value = val;
      cell.numFmt = loanHeaders[col - 1].numFmt;
      cell.alignment = { vertical: "middle", horizontal: loanHeaders[col - 1].align };
      cell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
    });
    setFormulaCell(row.getCell(10), `MAX(0,H${rIdx}-I${rIdx})`, diterima, FMT_CURRENCY, "right");

    for (let c = 1; c <= loanHeaders.length; c++) {
      const cell = row.getCell(c);
      cell.border = CELL_BORDER;
      if (idx % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      }
    }
  });

  const loanEndRow = periodLoans.length > 0 ? loanStartRow + periodLoans.length - 1 : loanStartRow;
  const loanTotalRowIdx = periodLoans.length > 0 ? loanEndRow + 1 : loanStartRow;
  const loanTotalRow = shLoan.getRow(loanTotalRowIdx);
  loanTotalRow.getCell(1).value = "TOTAL KASBON";
  loanTotalRow.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
  if (periodLoans.length > 0) {
    setFormulaCell(loanTotalRow.getCell(8), `SUM(H${loanStartRow}:H${loanEndRow})`, loanTotNominal, FMT_CURRENCY, "right", true);
    setFormulaCell(loanTotalRow.getCell(9), `SUM(I${loanStartRow}:I${loanEndRow})`, loanTotAdmin, FMT_CURRENCY, "right", true);
    setFormulaCell(loanTotalRow.getCell(10), `SUM(J${loanStartRow}:J${loanEndRow})`, loanTotDiterima, FMT_CURRENCY, "right", true);
  }
  styleTotalRow(loanTotalRow, loanHeaders.length);
  applyAutoWidths(shLoan, [16, 12, 19, 20, 20, 12, 18, 15, 14, 15, 12, 26]);

  // =========================================================================
  // 5. SHEET POTONGAN LAIN & KASBON SISTEM (Periode aktif)
  // =========================================================================
  const shPot = wb.addWorksheet(makeUniqueSheetName("Potongan_Lain", usedSheets));
  const potHeaders = [
    { label: "Periode", align: "center" as const, numFmt: FMT_TEXT },
    { label: "NIK", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Nama", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Lokasi", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Jenis Potongan", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Kategori", align: "center" as const, numFmt: FMT_TEXT },
    { label: "Nominal (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
    { label: "Keterangan", align: "left" as const, numFmt: FMT_TEXT },
  ];
  const potHeaderRow = styleBanner(
    shPot,
    potHeaders.length,
    `Rincian Potongan & Sinkronisasi Kasbon — ${periodLabel}`,
    `${companyName} • Dirujuk otomatis oleh rumus SUMIFS di sheet Payroll`
  );
  styleHeaderRow(shPot, potHeaderRow, potHeaders);

  const periodPots = data.deductions.filter((d) => d.periode === periode);
  const potStartRow = potHeaderRow + 1;
  let potTotalNominal = 0;

  periodPots.forEach((p, idx) => {
    const rIdx = potStartRow + idx;
    const row = shPot.getRow(rIdx);
    row.height = 20;
    const emp = empMap.get(p.karyawanId);
    const loc = emp ? locMap.get(emp.lokasiId) : undefined;
    potTotalNominal += p.nominal;

    const vals: (string | number)[] = [
      toSafeText(p.periode),
      toSafeText(emp?.nik || ""),
      emp?.nama || "-",
      loc?.nama || "-",
      p.jenis,
      p.isSystemKasbon ? "Kasbon Sistem" : "Potongan Rutin",
      p.nominal,
      p.keterangan || "",
    ];
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.numFmt = potHeaders[cIdx].numFmt;
      cell.alignment = { vertical: "middle", horizontal: potHeaders[cIdx].align };
      cell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
      cell.border = CELL_BORDER;
      if (idx % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      }
    });
  });

  const potEndRow = periodPots.length > 0 ? potStartRow + periodPots.length - 1 : potStartRow;
  const potTotalRowIdx = periodPots.length > 0 ? potEndRow + 1 : potStartRow;
  const potTotalRow = shPot.getRow(potTotalRowIdx);
  potTotalRow.getCell(1).value = "TOTAL POTONGAN";
  potTotalRow.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
  if (periodPots.length > 0) {
    setFormulaCell(potTotalRow.getCell(7), `SUM(G${potStartRow}:G${potEndRow})`, potTotalNominal, FMT_CURRENCY, "right", true);
  }
  styleTotalRow(potTotalRow, potHeaders.length);
  applyAutoWidths(shPot, [11, 19, 20, 20, 18, 16, 16, 30]);

  // =========================================================================
  // 6. SHEET PAYROLL (Dengan Rumus Lintas-Sheet Aktif)
  // =========================================================================
  const shPay = wb.addWorksheet(makeUniqueSheetName("Payroll", usedSheets));
  const payHeaders = [
    { label: "NIK", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Nama", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Lokasi", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Bank", align: "left" as const, numFmt: FMT_TEXT },
    { label: "No Rekening", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Struktur Gaji", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Hadir", align: "center" as const, numFmt: FMT_INT },
    { label: "Total Jam", align: "center" as const, numFmt: FMT_DEC },
    { label: "Jam Lembur", align: "center" as const, numFmt: FMT_DEC },
    { label: "Upah Pokok (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
    { label: "Upah Lembur (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
    { label: "Tunjangan Struktur (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
    { label: "Gaji Kotor (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
    { label: "Denda Telat (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
    { label: "Pot. Struktur (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
    { label: "Pot. Lain (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
    { label: "Kasbon (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
    { label: "Total Potongan (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
    { label: "Gaji Bersih (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
  ];
  const payHeaderRow = styleBanner(
    shPay,
    payHeaders.length,
    `Rekap Payroll & Transfer Bank — ${periodLabel}`,
    `${companyName} • Seluruh angka kehadiran, lembur, denda, dan potongan terhubung rumus aktif`
  );
  styleHeaderRow(shPay, payHeaderRow, payHeaders);

  const payEmployees = data.employees
    .filter((e) => e.status !== "Resign")
    .sort((a, b) => a.bank.localeCompare(b.bank) || a.nama.localeCompare(b.nama));
  const payStartRow = payHeaderRow + 1;

  const payTotals = {
    hadir: 0,
    jam: 0,
    lemburJam: 0,
    pokok: 0,
    lemburRp: 0,
    tunjangan: 0,
    kotor: 0,
    denda: 0,
    potStruktur: 0,
    potLain: 0,
    kasbon: 0,
    totPot: 0,
    bersih: 0,
  };

  payEmployees.forEach((emp, idx) => {
    const rIdx = payStartRow + idx;
    const row = shPay.getRow(rIdx);
    row.height = 20;
    const loc = locMap.get(emp.lokasiId);
    const sum = getPayrollSummary(data, emp.id, periode);

    payTotals.hadir += sum.hadir;
    payTotals.jam += sum.totalJam;
    payTotals.lemburJam += sum.totalJamLembur;
    payTotals.pokok += sum.upahPokok;
    payTotals.lemburRp += sum.upahLembur;
    payTotals.tunjangan += sum.tunjanganTotal;
    payTotals.kotor += sum.gajiKotor;
    payTotals.denda += sum.dendaTelat;
    payTotals.potStruktur += sum.potonganStrukturTotal;
    payTotals.potLain += sum.potNonKasbon;
    payTotals.kasbon += sum.potKasbon;
    payTotals.totPot += sum.totalPotongan;
    payTotals.bersih += sum.gajiBersih;

    const textCols: { col: number; val: string }[] = [
      { col: 1, val: toSafeText(emp.nik) },
      { col: 2, val: emp.nama },
      { col: 3, val: loc?.nama || "-" },
      { col: 4, val: emp.bank },
      { col: 5, val: toSafeText(emp.noRek) },
      { col: 6, val: sum.structureName || "-" },
    ];
    textCols.forEach(({ col, val }) => {
      const cell = row.getCell(col);
      cell.value = val;
      cell.numFmt = FMT_TEXT;
      cell.alignment = { vertical: "middle", horizontal: "left" };
      cell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
    });

    if (periodAtt.length > 0) {
      setFormulaCell(row.getCell(7), `SUMIFS(Absensi_Harian!$N$${attStartRow}:$N$${attEndRow},Absensi_Harian!$B$${attStartRow}:$B$${attEndRow},A${rIdx})`, sum.hadir, FMT_INT, "center");
      setFormulaCell(row.getCell(8), `SUMIFS(Absensi_Harian!$G$${attStartRow}:$G$${attEndRow},Absensi_Harian!$B$${attStartRow}:$B$${attEndRow},A${rIdx})`, sum.totalJam, FMT_DEC, "center");
      setFormulaCell(row.getCell(9), `SUMIFS(Absensi_Harian!$H$${attStartRow}:$H$${attEndRow},Absensi_Harian!$B$${attStartRow}:$B$${attEndRow},A${rIdx})`, sum.totalJamLembur, FMT_DEC, "center");
      setFormulaCell(row.getCell(10), `SUMIFS(Absensi_Harian!$I$${attStartRow}:$I$${attEndRow},Absensi_Harian!$B$${attStartRow}:$B$${attEndRow},A${rIdx})`, sum.upahPokok, FMT_CURRENCY, "right");
      setFormulaCell(row.getCell(11), `SUMIFS(Absensi_Harian!$J$${attStartRow}:$J$${attEndRow},Absensi_Harian!$B$${attStartRow}:$B$${attEndRow},A${rIdx})`, sum.upahLembur, FMT_CURRENCY, "right");
      setFormulaCell(row.getCell(14), `SUMIFS(Absensi_Harian!$L$${attStartRow}:$L$${attEndRow},Absensi_Harian!$B$${attStartRow}:$B$${attEndRow},A${rIdx})`, sum.dendaTelat, FMT_CURRENCY, "right");
    } else {
      row.getCell(7).value = sum.hadir;
      row.getCell(8).value = sum.totalJam;
      row.getCell(9).value = sum.totalJamLembur;
      row.getCell(10).value = sum.upahPokok;
      row.getCell(11).value = sum.upahLembur;
      row.getCell(14).value = sum.dendaTelat;
    }

    // Tunjangan Struktur & Potongan Struktur (nilai komponen struktur gaji)
    const cTunj = row.getCell(12);
    cTunj.value = sum.tunjanganTotal;
    cTunj.numFmt = FMT_CURRENCY;
    cTunj.alignment = { vertical: "middle", horizontal: "right" };
    cTunj.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };

    const cPotStr = row.getCell(15);
    cPotStr.value = sum.potonganStrukturTotal;
    cPotStr.numFmt = FMT_CURRENCY;
    cPotStr.alignment = { vertical: "middle", horizontal: "right" };
    cPotStr.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };

    // Gaji Kotor = Upah Pokok + Upah Lembur + Tunjangan Struktur
    setFormulaCell(row.getCell(13), `J${rIdx}+K${rIdx}+L${rIdx}`, sum.gajiKotor, FMT_CURRENCY, "right", true);

    if (periodPots.length > 0) {
      setFormulaCell(
        row.getCell(16),
        `SUMIFS(Potongan_Lain!$G$${potStartRow}:$G$${potEndRow},Potongan_Lain!$B$${potStartRow}:$B$${potEndRow},A${rIdx},Potongan_Lain!$F$${potStartRow}:$F$${potEndRow},"Potongan Rutin")`,
        sum.potNonKasbon,
        FMT_CURRENCY,
        "right"
      );
      setFormulaCell(
        row.getCell(17),
        `SUMIFS(Potongan_Lain!$G$${potStartRow}:$G$${potEndRow},Potongan_Lain!$B$${potStartRow}:$B$${potEndRow},A${rIdx},Potongan_Lain!$F$${potStartRow}:$F$${potEndRow},"Kasbon Sistem")`,
        sum.potKasbon,
        FMT_CURRENCY,
        "right"
      );
    } else {
      row.getCell(16).value = sum.potNonKasbon;
      row.getCell(17).value = sum.potKasbon;
    }

    // Total Potongan & Gaji Bersih
    setFormulaCell(row.getCell(18), `N${rIdx}+O${rIdx}+P${rIdx}+Q${rIdx}`, sum.totalPotongan, FMT_CURRENCY, "right");
    setFormulaCell(row.getCell(19), `MAX(0,M${rIdx}-R${rIdx})`, sum.gajiBersih, FMT_CURRENCY, "right", true);

    for (let c = 1; c <= payHeaders.length; c++) {
      const cell = row.getCell(c);
      cell.border = CELL_BORDER;
      if (idx % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      }
    }
  });

  const payEndRow = payEmployees.length > 0 ? payStartRow + payEmployees.length - 1 : payStartRow;
  const payTotalRowIdx = payEmployees.length > 0 ? payEndRow + 1 : payStartRow;
  const payTotalRow = shPay.getRow(payTotalRowIdx);
  payTotalRow.getCell(1).value = "GRAND TOTAL PAYROLL";
  payTotalRow.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
  if (payEmployees.length > 0) {
    const sumCols: [number, number, string, "center" | "right"][] = [
      [7, payTotals.hadir, FMT_INT, "center"],
      [8, payTotals.jam, FMT_DEC, "center"],
      [9, payTotals.lemburJam, FMT_DEC, "center"],
      [10, payTotals.pokok, FMT_CURRENCY, "right"],
      [11, payTotals.lemburRp, FMT_CURRENCY, "right"],
      [12, payTotals.tunjangan, FMT_CURRENCY, "right"],
      [13, payTotals.kotor, FMT_CURRENCY, "right"],
      [14, payTotals.denda, FMT_CURRENCY, "right"],
      [15, payTotals.potStruktur, FMT_CURRENCY, "right"],
      [16, payTotals.potLain, FMT_CURRENCY, "right"],
      [17, payTotals.kasbon, FMT_CURRENCY, "right"],
      [18, payTotals.totPot, FMT_CURRENCY, "right"],
      [19, payTotals.bersih, FMT_CURRENCY, "right"],
    ];
    sumCols.forEach(([col, res, fmt, align]) => {
      const L = colLetter(col);
      setFormulaCell(payTotalRow.getCell(col), `SUM(${L}${payStartRow}:${L}${payEndRow})`, res, fmt, align, true);
    });
  }
  styleTotalRow(payTotalRow, payHeaders.length);
  applyAutoWidths(shPay, [19, 20, 20, 12, 18, 22, 8, 10, 11, 15, 15, 17, 16, 14, 15, 14, 14, 16, 17]);

  // =========================================================================
  // 7 & 8. SHEET REKAP UCC MITRA & INVOICE PER MITRA (jika ada mitra aktif)
  // =========================================================================
  let uccTotalRowIdx = 0;
  let uccGrandTotalAll = 0;
  let uccSubtotalAll = 0;
  let uccFeeAll = 0;
  let uccPpnAll = 0;
  let uccPph23All = 0;

  if (mitraLocs.length > 0) {
    const shUcc = wb.addWorksheet(makeUniqueSheetName("Rekap_UCC_Mitra", usedSheets));
    const uccHeaders = [
      { label: "Kode Mitra", align: "left" as const, numFmt: FMT_TEXT },
      { label: "Nama Perusahaan Mitra", align: "left" as const, numFmt: FMT_TEXT },
      { label: "Nomor UCC", align: "left" as const, numFmt: FMT_TEXT },
      { label: "Status UCC", align: "center" as const, numFmt: FMT_TEXT },
      { label: "No. Invoice", align: "left" as const, numFmt: FMT_TEXT },
      { label: "Personel", align: "center" as const, numFmt: FMT_INT },
      { label: "Hari Efektif", align: "center" as const, numFmt: FMT_DEC },
      { label: "Jam Lembur", align: "center" as const, numFmt: FMT_DEC },
      { label: "Subtotal Biaya Langsung (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
      { label: "Management Fee (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
      { label: "DPP (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
      { label: "PPN (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
      { label: "Potongan PPh 23 (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
      { label: "Grand Total Tagihan (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
    ];
    const uccHeaderRow = styleBanner(
      shUcc,
      uccHeaders.length,
      `Rekap Tagihan UCC & Invoice Mitra — ${periodLabel}`,
      `${companyName} • Urutan DPP → PPN → Potongan PPh Pasal 23 → Grand Total Tagihan (terhubung ke sheet Invoice masing-masing mitra)`
    );
    styleHeaderRow(shUcc, uccHeaderRow, uccHeaders);

    const uccStartRow = uccHeaderRow + 1;
    let totHead = 0;
    let totEff = 0;
    let totOt = 0;
    let totDpp = 0;

    mitraLocs.forEach((loc, idx) => {
      const rIdx = uccStartRow + idx;
      const uccRec = (data.uccRecords || []).find((u) => u.lokasiId === loc.id && u.periode === periode);
      const calc = uccRec?.snapshot || calculateLocationUcc(data, loc, periode);
      const cfg = resolveLocationUccConfig(loc);
      const nomorUcc = uccRec?.nomorUcc || makeDefaultUccNumber(loc.kode, periode);
      const nomorInv = uccRec?.invoiceNumber || "(Draft Proforma)";
      const statusUcc = uccRec?.status || "Draft";
      const pph23Signed = calc.pph23Enabled && calc.pph23Nominal > 0 ? -calc.pph23Nominal : 0;
      const finalTagihan =
        calc.pph23Enabled && calc.pph23Nominal > 0 ? calc.netPayableAfterPph23 : calc.grandTotal;

      // Buat sheet Invoice khusus mitra ini terlebih dahulu supaya Rekap_UCC_Mitra bisa langsung merujuk sel totalnya!
      const invSheetName = makeUniqueSheetName(`Inv_${loc.kode}`, usedSheets);
      const shInv = wb.addWorksheet(invSheetName);
      const invRef = `'${invSheetName.replace(/'/g, "''")}'`;

      const invHeaders = [
        { label: "No", align: "center" as const, numFmt: FMT_INT },
        { label: "Nama Personel", align: "left" as const, numFmt: FMT_TEXT },
        { label: "NIK", align: "left" as const, numFmt: FMT_TEXT },
        { label: "Hari Hadir", align: "center" as const, numFmt: FMT_INT },
        { label: "Hari Penuh", align: "center" as const, numFmt: FMT_INT },
        { label: "Setengah Hari", align: "center" as const, numFmt: FMT_INT },
        { label: "Hari Efektif", align: "center" as const, numFmt: FMT_DEC },
        { label: "Jam Kerja", align: "center" as const, numFmt: FMT_DEC },
        { label: "Jam Lembur", align: "center" as const, numFmt: FMT_DEC },
        { label: "Tarif / Hari (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
        { label: "Upah Dasar Billing (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
        { label: "Billing Lembur (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
        { label: "Komponen Kustom (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
        { label: "Total Biaya Langsung (Rp)", align: "right" as const, numFmt: FMT_CURRENCY },
      ];

      // Kop & Metadata Invoice Formal
      const invR1 = shInv.getRow(1);
      invR1.height = 24;
      invR1.getCell(1).value = cfg.invoiceTitle || "PROFORMA INVOICE PENAGIHAN JASA TENAGA KERJA";
      invR1.getCell(1).font = { name: "Calibri", size: 13, bold: true, color: { argb: BRAND_ARGB } };
      shInv.mergeCells(1, 1, 1, invHeaders.length);

      const invR2 = shInv.getRow(2);
      invR2.height = 18;
      invR2.getCell(1).value = `${companyName}${data.settings.companyAddress ? ` • ${data.settings.companyAddress}` : ""}`;
      invR2.getCell(1).font = { name: "Calibri", size: 10, color: { argb: "FF475569" } };
      shInv.mergeCells(2, 1, 2, invHeaders.length);

      const metaPairs: [string, string, string, string][] = [
        ["Kepada Yth.", loc.nama, "Nomor Invoice", nomorInv],
        ["Alamat Mitra", loc.alamat || "-", "Nomor UCC", nomorUcc],
        ["Periode", periodLabel, "Status UCC", statusUcc],
        [
          "Kontrak / PKS",
          cfg.contractNumber || "-",
          "Rekening Pembayaran",
          data.settings.invoiceBankAccount
            ? `${data.settings.invoiceBankName || ""} ${data.settings.invoiceBankAccount} a.n. ${data.settings.invoiceBankHolder || companyName}`.trim()
            : "-",
        ],
      ];
      metaPairs.forEach(([l1, v1, l2, v2], mIdx) => {
        const mr = shInv.getRow(4 + mIdx);
        mr.height = 19;
        mr.getCell(1).value = l1;
        mr.getCell(1).font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FF475569" } };
        mr.getCell(2).value = v1;
        mr.getCell(2).font = { name: "Calibri", size: 10, bold: mIdx === 0, color: { argb: "FF0F172A" } };
        shInv.mergeCells(4 + mIdx, 2, 4 + mIdx, 7);

        mr.getCell(8).value = l2;
        mr.getCell(8).font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FF475569" } };
        shInv.mergeCells(4 + mIdx, 8, 4 + mIdx, 9);
        mr.getCell(10).value = toSafeText(v2);
        mr.getCell(10).numFmt = FMT_TEXT;
        mr.getCell(10).font = { name: "Calibri", size: 10, bold: mIdx === 0, color: { argb: "FF0F172A" } };
        shInv.mergeCells(4 + mIdx, 10, 4 + mIdx, 14);
      });

      shInv.getRow(8).height = 8;
      const invHeaderRow = 9;
      styleHeaderRow(shInv, invHeaderRow, invHeaders);

      const invLineStart = invHeaderRow + 1;
      calc.lines.forEach((line, lIdx) => {
        const lr = invLineStart + lIdx;
        const row = shInv.getRow(lr);
        row.height = 20;
        const rawCols: { col: number; val: string | number }[] = [
          { col: 1, val: lIdx + 1 },
          { col: 2, val: line.nama },
          { col: 3, val: toSafeText(line.nik) },
          { col: 4, val: line.hariHadir },
          { col: 5, val: line.hariPenuh },
          { col: 6, val: line.hariSetengah },
          { col: 7, val: line.hariEfektif },
          { col: 8, val: line.totalJamKerja },
          { col: 9, val: line.totalJamLembur },
          { col: 10, val: cfg.billingDailyRate || 0 },
          { col: 11, val: line.baseBilling },
          { col: 12, val: line.otBilling },
          { col: 13, val: line.customComponentsTotal },
        ];
        rawCols.forEach(({ col, val }) => {
          const cell = row.getCell(col);
          cell.value = val;
          cell.numFmt = invHeaders[col - 1].numFmt;
          cell.alignment = { vertical: "middle", horizontal: invHeaders[col - 1].align };
          cell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
        });
        setFormulaCell(
          row.getCell(14),
          `K${lr}+L${lr}+M${lr}`,
          line.totalPersonelBilling,
          FMT_CURRENCY,
          "right",
          true
        );
        for (let c = 1; c <= invHeaders.length; c++) {
          const cell = row.getCell(c);
          cell.border = CELL_BORDER;
          if (lIdx % 2 === 1) {
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
          }
        }
      });

      const invLineEnd = calc.lines.length > 0 ? invLineStart + calc.lines.length - 1 : invLineStart;
      // Ringkasan Tagihan Invoice di bawah tabel personel (berumus aktif)
      const invSubRowIdx = (calc.lines.length > 0 ? invLineEnd : invLineStart) + 2;
      const invFeeRowIdx = invSubRowIdx + 1;
      const invDppRowIdx = invSubRowIdx + 2;
      const invPpnRowIdx = invSubRowIdx + 3;
      const invPphRowIdx = invSubRowIdx + 4;
      const invGrandRowIdx = invSubRowIdx + 5;

      const writeInvSummaryLine = (
        rowNum: number,
        label: string,
        formula: string,
        result: number,
        isGrand = false
      ) => {
        const r = shInv.getRow(rowNum);
        r.height = isGrand ? 24 : 20;
        r.getCell(11).value = label;
        r.getCell(11).alignment = { vertical: "middle", horizontal: "right" };
        r.getCell(11).font = {
          name: "Calibri",
          size: 10,
          bold: true,
          color: { argb: isGrand ? BRAND_ARGB : "FF334155" },
        };
        shInv.mergeCells(rowNum, 11, rowNum, 13);
        setFormulaCell(r.getCell(14), formula, result, FMT_CURRENCY, "right", true);
        for (let c = 11; c <= 14; c++) {
          r.getCell(c).fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: isGrand ? "FFE2E8F0" : "FFF1F5F9" },
          };
          r.getCell(c).border = isGrand ? TOTAL_BORDER : CELL_BORDER;
        }
      };

      const subtotalFormula = calc.lines.length > 0 ? `SUM(N${invLineStart}:N${invLineEnd})` : "0";
      writeInvSummaryLine(invSubRowIdx, "Subtotal Biaya Langsung", subtotalFormula, calc.subtotalDirectCost);

      const feeFormula =
        cfg.managementFeeMode === "percent"
          ? `ROUND(N${invSubRowIdx}*${(cfg.managementFeeValue || 0) / 100},0)`
          : cfg.managementFeeMode === "flat_per_head"
            ? `ROUND(${calc.headcount}*${cfg.managementFeeValue || 0},0)`
            : "0";
      const feeLabel =
        cfg.managementFeeMode === "percent"
          ? `Management Fee (${cfg.managementFeeValue}%)`
          : cfg.managementFeeMode === "flat_per_head"
            ? `Management Fee (${calc.headcount} org)`
            : "Management Fee";
      writeInvSummaryLine(invFeeRowIdx, feeLabel, feeFormula, calc.managementFeeNominal);

      writeInvSummaryLine(invDppRowIdx, "Dasar Pengenaan Pajak (DPP)", `N${invSubRowIdx}+N${invFeeRowIdx}`, calc.dppTotal);

      const ppnFormula =
        cfg.ppnMode === "fee_only"
          ? `ROUND(N${invFeeRowIdx}*${(cfg.ppnPercent || 0) / 100},0)`
          : cfg.ppnMode === "total"
            ? `ROUND(N${invDppRowIdx}*${(cfg.ppnPercent || 0) / 100},0)`
            : "0";
      writeInvSummaryLine(
        invPpnRowIdx,
        `PPN (${cfg.ppnMode === "none" ? 0 : cfg.ppnPercent}%)`,
        ppnFormula,
        calc.ppnNominal
      );

      const pphFormula =
        cfg.pph23Enabled && (cfg.pph23Percent || 0) > 0
          ? `-ROUND(N${invFeeRowIdx}*${(cfg.pph23Percent || 0) / 100},0)`
          : "0";
      writeInvSummaryLine(
        invPphRowIdx,
        cfg.pph23Enabled ? `Potongan PPh Pasal 23 (${cfg.pph23Percent}%)` : "Potongan PPh Pasal 23 (Tidak Berlaku)",
        pphFormula,
        pph23Signed
      );

      writeInvSummaryLine(
        invGrandRowIdx,
        "GRAND TOTAL TAGIHAN",
        `MAX(0,N${invDppRowIdx}+N${invPpnRowIdx}+N${invPphRowIdx})`,
        finalTagihan,
        true
      );

      shInv.pageSetup = {
        paperSize: 9, // A4
        orientation: "landscape",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      };
      applyAutoWidths(shInv, [6, 22, 19, 10, 10, 12, 11, 10, 11, 15, 17, 16, 17, 20]);

      // Tulis baris pada sheet Rekap_UCC_Mitra yang langsung merujuk ke sheet Invoice mitra
      const uRow = shUcc.getRow(rIdx);
      uRow.height = 20;
      const uFixed: { col: number; val: string | number }[] = [
        { col: 1, val: toSafeText(loc.kode) },
        { col: 2, val: loc.nama },
        { col: 3, val: toSafeText(nomorUcc) },
        { col: 4, val: statusUcc },
        { col: 5, val: toSafeText(nomorInv) },
        { col: 6, val: calc.headcount },
      ];
      uFixed.forEach(({ col, val }) => {
        const cell = uRow.getCell(col);
        cell.value = val;
        cell.numFmt = uccHeaders[col - 1].numFmt;
        cell.alignment = { vertical: "middle", horizontal: uccHeaders[col - 1].align };
        cell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
      });

      const effFormula = calc.lines.length > 0 ? `SUM(${invRef}!G${invLineStart}:G${invLineEnd})` : "0";
      const otFormula = calc.lines.length > 0 ? `SUM(${invRef}!I${invLineStart}:I${invLineEnd})` : "0";
      setFormulaCell(uRow.getCell(7), effFormula, calc.totalHariEfektif, FMT_DEC, "center");
      setFormulaCell(uRow.getCell(8), otFormula, calc.totalJamLembur, FMT_DEC, "center");
      setFormulaCell(uRow.getCell(9), `${invRef}!N${invSubRowIdx}`, calc.subtotalDirectCost, FMT_CURRENCY, "right");
      setFormulaCell(uRow.getCell(10), `${invRef}!N${invFeeRowIdx}`, calc.managementFeeNominal, FMT_CURRENCY, "right");
      setFormulaCell(uRow.getCell(11), `${invRef}!N${invDppRowIdx}`, calc.dppTotal, FMT_CURRENCY, "right");
      setFormulaCell(uRow.getCell(12), `${invRef}!N${invPpnRowIdx}`, calc.ppnNominal, FMT_CURRENCY, "right");
      setFormulaCell(uRow.getCell(13), `${invRef}!N${invPphRowIdx}`, pph23Signed, FMT_CURRENCY, "right");
      setFormulaCell(uRow.getCell(14), `${invRef}!N${invGrandRowIdx}`, finalTagihan, FMT_CURRENCY, "right", true);

      for (let c = 1; c <= uccHeaders.length; c++) {
        const cell = uRow.getCell(c);
        cell.border = CELL_BORDER;
        if (idx % 2 === 1) {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
        }
      }

      totHead += calc.headcount;
      totEff += calc.totalHariEfektif;
      totOt += calc.totalJamLembur;
      uccSubtotalAll += calc.subtotalDirectCost;
      uccFeeAll += calc.managementFeeNominal;
      totDpp += calc.dppTotal;
      uccPpnAll += calc.ppnNominal;
      uccPph23All += pph23Signed;
      uccGrandTotalAll += finalTagihan;
    });

    const uccEndRow = uccStartRow + mitraLocs.length - 1;
    uccTotalRowIdx = uccEndRow + 1;
    const uTotRow = shUcc.getRow(uccTotalRowIdx);
    uTotRow.getCell(1).value = "TOTAL TAGIHAN MITRA";
    uTotRow.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
    const uSumCols: [number, number, string, "center" | "right"][] = [
      [6, totHead, FMT_INT, "center"],
      [7, totEff, FMT_DEC, "center"],
      [8, totOt, FMT_DEC, "center"],
      [9, uccSubtotalAll, FMT_CURRENCY, "right"],
      [10, uccFeeAll, FMT_CURRENCY, "right"],
      [11, totDpp, FMT_CURRENCY, "right"],
      [12, uccPpnAll, FMT_CURRENCY, "right"],
      [13, uccPph23All, FMT_CURRENCY, "right"],
      [14, uccGrandTotalAll, FMT_CURRENCY, "right"],
    ];
    uSumCols.forEach(([col, res, fmt, align]) => {
      const L = colLetter(col);
      setFormulaCell(uTotRow.getCell(col), `SUM(${L}${uccStartRow}:${L}${uccEndRow})`, res, fmt, align, true);
    });
    styleTotalRow(uTotRow, uccHeaders.length);
    applyAutoWidths(shUcc, [12, 22, 22, 14, 20, 10, 12, 11, 20, 17, 17, 15, 17, 20]);
  }

  // =========================================================================
  // 1. LENGKAPI SHEET RINGKASAN (EKSEKUTIF) DENGAN RUMUS LINTAS-SHEET
  // =========================================================================
  const sumHeaders = [
    { label: "Kategori", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Indikator / Metrik", align: "left" as const, numFmt: FMT_TEXT },
    { label: "Nilai", align: "right" as const, numFmt: FMT_CURRENCY },
    { label: "Keterangan / Sumber Sheet", align: "left" as const, numFmt: FMT_TEXT },
  ];
  const sumHeaderRow = styleBanner(
    shSummary,
    sumHeaders.length,
    `Laporan Lengkap HRIS — ${companyName}`,
    `Periode ${periodLabel} • Seluruh angka terhubung otomatis dengan rumus lintas-sheet`
  );
  styleHeaderRow(shSummary, sumHeaderRow, sumHeaders);

  const aktifCnt = data.employees.filter((e) => e.status === "Aktif").length;
  const cutiCnt = data.employees.filter((e) => e.status === "Cuti").length;
  const resignCnt = data.employees.filter((e) => e.status === "Resign").length;
  const loanCair = periodLoans.filter((l) => l.status === "Dicairkan").reduce((s, l) => s + l.nominal, 0);
  const loanPending = periodLoans
    .filter((l) => l.status === "Menunggu" || l.status === "Diproses")
    .reduce((s, l) => s + l.nominal, 0);

  interface SummaryRowSpec {
    cat: string;
    label: string;
    formula: string;
    result: number;
    fmt: string;
    note: string;
    highlight?: boolean;
  }

  const summaryRows: SummaryRowSpec[] = [
    {
      cat: "SDM",
      label: "Total Data Karyawan",
      formula: data.employees.length > 0 ? `COUNTA(Master_Karyawan!A${empStartRow}:A${empEndRow})` : "0",
      result: data.employees.length,
      fmt: FMT_INT,
      note: "Sheet Master_Karyawan",
    },
    {
      cat: "SDM",
      label: "Karyawan Status Aktif",
      formula: data.employees.length > 0 ? `COUNTIF(Master_Karyawan!F${empStartRow}:F${empEndRow},"Aktif")` : "0",
      result: aktifCnt,
      fmt: FMT_INT,
      note: "Aktif bekerja pada periode ini",
    },
    {
      cat: "SDM",
      label: "Karyawan Status Cuti / Resign",
      formula:
        data.employees.length > 0
          ? `COUNTIF(Master_Karyawan!F${empStartRow}:F${empEndRow},"Cuti")+COUNTIF(Master_Karyawan!F${empStartRow}:F${empEndRow},"Resign")`
          : "0",
      result: cutiCnt + resignCnt,
      fmt: FMT_INT,
      note: "Histori tetap dipertahankan",
    },
    {
      cat: "Absensi",
      label: "Total Hari Hadir Tercatat",
      formula: periodAtt.length > 0 ? `Absensi_Harian!N${attTotalRowIdx}` : "0",
      result: attTotHadir,
      fmt: FMT_INT,
      note: "Sheet Absensi_Harian",
    },
    {
      cat: "Absensi",
      label: "Total Jam Kerja",
      formula: periodAtt.length > 0 ? `Absensi_Harian!G${attTotalRowIdx}` : "0",
      result: attTotJam,
      fmt: FMT_DEC,
      note: "Akumulasi jam kerja periode berjalan",
    },
    {
      cat: "Absensi",
      label: "Total Jam Lembur Disetujui",
      formula: periodAtt.length > 0 ? `Absensi_Harian!H${attTotalRowIdx}` : "0",
      result: attTotLemburJam,
      fmt: FMT_DEC,
      note: "Lembur yang disetujui Korlap/Admin",
    },
    {
      cat: "Payroll",
      label: "Total Upah Pokok (Rp)",
      formula: payEmployees.length > 0 ? `Payroll!J${payTotalRowIdx}` : "0",
      result: payTotals.pokok,
      fmt: FMT_CURRENCY,
      note: "Sheet Payroll",
    },
    {
      cat: "Payroll",
      label: "Total Upah Lembur (Rp)",
      formula: payEmployees.length > 0 ? `Payroll!K${payTotalRowIdx}` : "0",
      result: payTotals.lemburRp,
      fmt: FMT_CURRENCY,
      note: "Sheet Payroll",
    },
    {
      cat: "Payroll",
      label: "Total Tunjangan Struktur (Rp)",
      formula: payEmployees.length > 0 ? `Payroll!L${payTotalRowIdx}` : "0",
      result: payTotals.tunjangan,
      fmt: FMT_CURRENCY,
      note: "Komponen tunjangan dari Struktur Gaji",
    },
    {
      cat: "Payroll",
      label: "Total Gaji Kotor (Rp)",
      formula: payEmployees.length > 0 ? `Payroll!M${payTotalRowIdx}` : "0",
      result: payTotals.kotor,
      fmt: FMT_CURRENCY,
      note: "Upah Pokok + Lembur + Tunjangan",
      highlight: true,
    },
    {
      cat: "Payroll",
      label: "Total Seluruh Potongan & Kasbon (Rp)",
      formula: payEmployees.length > 0 ? `Payroll!R${payTotalRowIdx}` : "0",
      result: payTotals.totPot,
      fmt: FMT_CURRENCY,
      note: "Denda + Pot. Struktur + Pot. Lain + Kasbon",
    },
    {
      cat: "Payroll",
      label: "TOTAL GAJI BERSIH TRANSFER BANK (Rp)",
      formula: payEmployees.length > 0 ? `Payroll!S${payTotalRowIdx}` : "0",
      result: payTotals.bersih,
      fmt: FMT_CURRENCY,
      note: "Total dana gaji bersih siap transfer",
      highlight: true,
    },
    {
      cat: "Koperasi",
      label: "Kasbon Dicairkan (Rp)",
      formula: periodLoans.length > 0 ? `SUMIFS(Kasbon_Koperasi!H${loanStartRow}:H${loanEndRow},Kasbon_Koperasi!K${loanStartRow}:K${loanEndRow},"Dicairkan")` : "0",
      result: loanCair,
      fmt: FMT_CURRENCY,
      note: "Sheet Kasbon_Koperasi (auto-sync Payroll)",
    },
    {
      cat: "Koperasi",
      label: "Kasbon Menunggu / Diproses (Rp)",
      formula:
        periodLoans.length > 0
          ? `SUMIFS(Kasbon_Koperasi!H${loanStartRow}:H${loanEndRow},Kasbon_Koperasi!K${loanStartRow}:K${loanEndRow},"Menunggu")+SUMIFS(Kasbon_Koperasi!H${loanStartRow}:H${loanEndRow},Kasbon_Koperasi!K${loanStartRow}:K${loanEndRow},"Diproses")`
          : "0",
      result: loanPending,
      fmt: FMT_CURRENCY,
      note: "Antrean pencairan aktif",
    },
  ];

  if (mitraLocs.length > 0 && uccTotalRowIdx > 0) {
    const grossSummaryRowNum = sumHeaderRow + 1 + 9; // "Total Gaji Kotor" index 9 (0-based)
    const grandMitraRowNum = sumHeaderRow + 1 + summaryRows.length + 4;
    summaryRows.push(
      {
        cat: "Penagihan Mitra",
        label: "Subtotal Biaya Langsung Mitra (Rp)",
        formula: `Rekap_UCC_Mitra!I${uccTotalRowIdx}`,
        result: uccSubtotalAll,
        fmt: FMT_CURRENCY,
        note: `Akumulasi ${mitraLocs.length} lokasi mitra`,
      },
      {
        cat: "Penagihan Mitra",
        label: "Total Management Fee (Rp)",
        formula: `Rekap_UCC_Mitra!J${uccTotalRowIdx}`,
        result: uccFeeAll,
        fmt: FMT_CURRENCY,
        note: "Sheet Rekap_UCC_Mitra",
      },
      {
        cat: "Penagihan Mitra",
        label: "Total PPN (Rp)",
        formula: `Rekap_UCC_Mitra!L${uccTotalRowIdx}`,
        result: uccPpnAll,
        fmt: FMT_CURRENCY,
        note: "PPN sesuai konfigurasi masing-masing mitra",
      },
      {
        cat: "Penagihan Mitra",
        label: "Total Potongan PPh Pasal 23 (Rp)",
        formula: `Rekap_UCC_Mitra!M${uccTotalRowIdx}`,
        result: uccPph23All,
        fmt: FMT_CURRENCY,
        note: "Potongan PPh 23 di bawah PPN",
      },
      {
        cat: "Penagihan Mitra",
        label: "GRAND TOTAL TAGIHAN MITRA (Rp)",
        formula: `Rekap_UCC_Mitra!N${uccTotalRowIdx}`,
        result: uccGrandTotalAll,
        fmt: FMT_CURRENCY,
        note: "Total tagihan bersih setelah PPh 23",
        highlight: true,
      },
      {
        cat: "Analisis",
        label: "Selisih Tagihan Mitra vs Total Gaji Kotor (Rp)",
        formula: `C${grandMitraRowNum}-C${grossSummaryRowNum}`,
        result: uccGrandTotalAll - payTotals.kotor,
        fmt: FMT_CURRENCY,
        note: "Estimasi margin operasional kotor",
        highlight: true,
      }
    );
  }

  summaryRows.forEach((item, idx) => {
    const rIdx = sumHeaderRow + 1 + idx;
    const row = shSummary.getRow(rIdx);
    row.height = item.highlight ? 23 : 20;
    row.getCell(1).value = item.cat;
    row.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
    row.getCell(1).font = { name: "Calibri", size: 10, bold: Boolean(item.highlight), color: { argb: "FF475569" } };

    row.getCell(2).value = item.label;
    row.getCell(2).alignment = { vertical: "middle", horizontal: "left" };
    row.getCell(2).font = {
      name: "Calibri",
      size: 10,
      bold: Boolean(item.highlight),
      color: { argb: item.highlight ? BRAND_ARGB : "FF0F172A" },
    };

    setFormulaCell(row.getCell(3), item.formula, item.result, item.fmt, "right", Boolean(item.highlight));

    row.getCell(4).value = item.note;
    row.getCell(4).alignment = { vertical: "middle", horizontal: "left" };
    row.getCell(4).font = { name: "Calibri", size: 9.5, italic: !item.highlight, color: { argb: "FF64748B" } };

    for (let c = 1; c <= 4; c++) {
      row.getCell(c).border = item.highlight ? TOTAL_BORDER : CELL_BORDER;
      if (item.highlight) {
        row.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
      } else if (idx % 2 === 1) {
        row.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      }
    }
  });

  shSummary.pageSetup = {
    paperSize: 9,
    orientation: "portrait",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 1,
  };
  applyAutoWidths(shSummary, [18, 38, 22, 38], 56);

  // =========================================================================
  // 9. SHEET KEUANGAN LABA RUGI & MUTASI KEUANGAN
  // =========================================================================
  const finSt = computeFinancialStatements(data, periode);
  const shFinPl = wb.addWorksheet(makeUniqueSheetName("Keuangan_Laba_Rugi", usedSheets));
  const finPlHr = styleBanner(
    shFinPl,
    3,
    `Keuangan & Laba Rugi — ${companyName}`,
    `Periode ${periodLabel} • Terintegrasi otomatis dengan Invoice, Payroll, BPJS & Kasbon`
  );
  styleHeaderRow(shFinPl, finPlHr, [
    { label: "Kelompok", align: "left", numFmt: FMT_TEXT },
    { label: "Pos Laporan Keuangan", align: "left", numFmt: FMT_TEXT },
    { label: "Nominal (Rp)", align: "right", numFmt: FMT_CURRENCY },
  ]);
  const finPlItems: [string, string, number, boolean][] = [
    ["Pendapatan", "Invoice Mitra / Jasa (DPP)", finSt.revenueUccDpp, false],
    ["Pendapatan", "Pendapatan Usaha / Non-UCC", finSt.revenueDirect, false],
    ["Pendapatan", "Pendapatan Admin Koperasi", finSt.revenueLoanAdmin, false],
    ["Pendapatan", "Pendapatan Bunga / Jasa Koperasi", finSt.revenueLoanInterest, false],
    ["Pendapatan", "Pemulihan Biaya (Seragam / Admin Bank)", finSt.revenueRecovery, false],
    ["Pendapatan", "Pendapatan Lain-lain", finSt.revenueOther, false],
    ["Pendapatan", "TOTAL PENDAPATAN", finSt.totalRevenue, true],
    ["HPP", "Beban Gaji Karyawan Mitra / Lapangan", finSt.cogsMitraSalary, false],
    ["HPP", "Biaya Operasional Lapangan / APD", finSt.cogsSiteExpenses, false],
    ["HPP", "TOTAL HPP", finSt.totalCogs, true],
    ["Laba Kotor", "LABA KOTOR (GROSS PROFIT)", finSt.grossProfit, true],
    ["OPEX", "Beban Gaji Staff Internal", finSt.opexInternalSalary, false],
    ["OPEX", "Operasional Kantor & Sewa", finSt.opexOffice, false],
    ["OPEX", "Biaya Admin & Transfer Bank", finSt.opexBankFee, false],
    ["OPEX", "Beban Bunga Pinjaman / Leasing", finSt.opexInterest, false],
    ["OPEX", "Penyusutan Aset Tetap (Non-Kas)", finSt.opexDepreciation, false],
    ["OPEX", "TOTAL OPEX", finSt.totalOpex, true],
    ["Laba Bersih", "LABA / RUGI BERSIH", finSt.netProfit, true],
    ["Posisi Kas", "Saldo Kas & Bank Saat Ini", finSt.balanceCashTotal, false],
    ["Piutang", "Piutang Invoice Mitra (AR)", finSt.balanceArOutstanding, false],
    ["Kewajiban", "PPN Kurang Bayar Neto", finSt.ppnNetPayable, false],
    ["Kewajiban", "Titipan BPJS Belum Disetor", finSt.bpjsOutstanding, false],
  ];
  finPlItems.forEach(([grp, label, val, isTotal], idx) => {
    const r = shFinPl.getRow(finPlHr + 1 + idx);
    r.getCell(1).value = grp;
    r.getCell(2).value = label;
    r.getCell(3).value = val;
    r.getCell(3).numFmt = FMT_CURRENCY;
    r.getCell(3).alignment = { vertical: "middle", horizontal: "right" };
    if (isTotal) {
      styleTotalRow(r, 3);
    } else {
      r.height = 20;
      for (let c = 1; c <= 3; c++) {
        r.getCell(c).font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
        r.getCell(c).border = CELL_BORDER;
      }
    }
  });
  applyAutoWidths(shFinPl, [16, 40, 22]);

  const shFinMut = wb.addWorksheet(makeUniqueSheetName("Mutasi_Keuangan", usedSheets));
  const finAccounts = new Map(resolveFinanceAccounts(data).map((a) => [a.id, a.nama]));
  const finLedger = buildUnifiedLedger(data).filter((r) => r.periode === periode);
  const finMutHr = styleBanner(
    shFinMut,
    8,
    `Mutasi Kas & Bank — ${periodLabel}`,
    `${companyName} • Gabungan transaksi manual dan sinkronisasi otomatis`
  );
  styleHeaderRow(shFinMut, finMutHr, [
    { label: "Tanggal", align: "center", numFmt: FMT_TEXT },
    { label: "Kode", align: "left", numFmt: FMT_TEXT },
    { label: "Rekening", align: "left", numFmt: FMT_TEXT },
    { label: "Arah", align: "center", numFmt: FMT_TEXT },
    { label: "Kategori", align: "left", numFmt: FMT_TEXT },
    { label: "Uraian", align: "left", numFmt: FMT_TEXT },
    { label: "Nominal (Rp)", align: "right", numFmt: FMT_CURRENCY },
    { label: "Sumber / Status", align: "center", numFmt: FMT_TEXT },
  ]);
  finLedger.forEach((row, idx) => {
    const r = shFinMut.getRow(finMutHr + 1 + idx);
    r.height = 20;
    const vals: (string | number)[] = [
      toSafeText(row.tanggal),
      toSafeText(row.kode),
      finAccounts.get(row.accountId) || row.accountId,
      row.direction === "in" ? "Masuk" : row.direction === "out" ? "Keluar" : "Transfer",
      row.categoryLabel,
      row.description,
      row.direction === "out" ? -row.nominal : row.nominal,
      `${row.sourceLabel} • ${row.status}`,
    ];
    vals.forEach((v, cIdx) => {
      const cell = r.getCell(cIdx + 1);
      cell.value = v;
      cell.border = CELL_BORDER;
      cell.font = { name: "Calibri", size: 9.5, color: { argb: "FF0F172A" } };
      if (cIdx === 6) {
        cell.numFmt = FMT_CURRENCY;
        cell.alignment = { vertical: "middle", horizontal: "right" };
      } else if (cIdx === 0 || cIdx === 3 || cIdx === 7) {
        cell.alignment = { vertical: "middle", horizontal: "center" };
      }
      if (idx % 2 === 1) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
    });
  });
  applyAutoWidths(shFinMut, [12, 16, 22, 10, 26, 34, 18, 22]);

  const rawBuf = await wb.xlsx.writeBuffer();
  const buffer = rawBuf instanceof Uint8Array ? new Uint8Array(rawBuf) : new Uint8Array(rawBuf);
  const slugCompany = companyName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 28) || "hris";
  const filename = options.filename || `Laporan_Lengkap_${slugCompany}_${periode}.xlsx`;
  const sheetNames = wb.worksheets.map((ws) => ws.name);

  return { buffer, filename, sheetNames };
}

/** Bangun & langsung unduh file Excel Laporan Lengkap Multi-Sheet (.xlsx). */
export async function downloadFullExcelReport(
  data: AppDataState,
  options: FullExcelReportOptions = {}
): Promise<{ filename: string; sheetNames: string[]; sheetCount: number }> {
  const { buffer, filename, sheetNames } = await buildFullReportWorkbookBuffer(data, options);
  triggerExcelDownload(buffer, filename);
  return { filename, sheetNames, sheetCount: sheetNames.length };
}
